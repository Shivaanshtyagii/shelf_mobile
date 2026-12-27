#!/bin/zsh
# Local preview on this Mac. Run with --test for an isolated mock and Metro.
set -eu
cd "${0:A:h}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export PATH="$HOME/.nvm/versions/node/v22.24.0/bin:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
export EXPO_NO_DOTENV=1 EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1
export EXPO_PUBLIC_PROXY_BEARER=false EXPO_PUBLIC_GOOGLE_AUTH=false
api=8796
port=8097
if [[ "${1:-}" == --test ]]; then
  api=8797
  export CI=1
  port=8098
fi
export EXPO_PUBLIC_API_URL=http://localhost:$api/api EXPO_PUBLIC_AUTH_URL=http://localhost:$api/auth EXPO_PUBLIC_WEB_URL=http://localhost:$api
echo 'ShelfHub local demo • riya@example.com / shelfhub'
fail() { echo "$1" >&2; exit 1; }
if ! adb devices | grep -q '^emulator-'; then
  emulator -avd Pixel_8 -no-boot-anim -no-audio > /dev/null 2>&1 &!
fi
for i in {1..150}; do
  [[ "$(adb -e shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]] && break
  sleep 1
done
[[ "$(adb -e shell getprop sys.boot_completed | tr -d '\r')" == 1 ]] || fail 'Start a single Android emulator and retry.'
if ! adb -e shell pm path host.exp.exponent | grep -q package; then
  adb -e install "$HOME/.expo/android-apk-cache/Expo-Go-58.0.7.apk"
fi
typeset -a children=()
cleanup() {
  for child in "${children[@]}"; do kill "$child" 2>/dev/null || true; done
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP
# Reject unrelated processes instead of sending the emulator to another project.
owns_port() {
  local pid=$(lsof -nP -tiTCP:$1 -sTCP:LISTEN | head -1)
  [[ -n "$pid" ]] || return 1
  [[ "$(lsof -a -p "$pid" -d cwd -Fn | grep '^n')" == "n$PWD" ]] || fail "Port $1 belongs to another project."
  [[ "$(ps -p "$pid" -o command=)" == *"$2"* ]] || fail "Unexpected process on port $1."
}
wait_for_service() {
  for i in {1..90}; do
    if curl --max-time 2 -fsS "$1" 2>/dev/null | grep -q "$2"; then return; fi
    sleep 1
  done
  fail 'The local demo did not start. Check the Terminal output.'
}
if ! owns_port "$api" scripts/mock-api.mjs; then
  PORT=$api node scripts/mock-api.mjs &
  children+=($!)
fi
wait_for_service "http://127.0.0.1:$api/api/explore" 'Rotational motion'
if ! owns_port "$port" "expo start --go --localhost --port $port"; then
  ./node_modules/.bin/expo start --go --localhost --port "$port" &
  children+=($!)
fi
wait_for_service "http://127.0.0.1:$port/status" 'packager-status:running'
adb -e reverse tcp:$api tcp:$api
adb -e reverse tcp:$port tcp:$port
adb -e shell input keyevent KEYCODE_WAKEUP
adb -e shell wm dismiss-keyguard
adb -e shell am start -a android.intent.action.VIEW -d exp://127.0.0.1:$port -p host.exp.exponent
wait
