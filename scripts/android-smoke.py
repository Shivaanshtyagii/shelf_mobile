"""Android UI smoke test. Start "./Open ShelfHub Demo.command" --test first.
Run python3 scripts/android-smoke.py with a single dedicated emulator.
Only synthetic credentials are used. No UI dumps or screenshots are saved.
"""
import os
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

SDK = Path(os.getenv("ANDROID_HOME", Path.home() / "Library/Android/sdk"))
ADB = SDK / "platform-tools/adb"
TITLE = "Rotational motion, solved from first principles"
EMAIL = "mobile-smoke@example.com"


def adb(*args):
    return subprocess.check_output(
        [str(ADB), "-e", *map(str, args)], text=True, timeout=30
    )


def screen():
    xml = adb("exec-out", "uiautomator", "dump", "/dev/tty")
    if "</hierarchy>" not in xml:
        return []
    tree = ET.fromstring(xml[:xml.index("</hierarchy>") + len("</hierarchy>")])
    return [n for n in tree.iter("node") if n.get("package") == "host.exp.exponent"]


def find(label, field=False, timeout=35):
    until = time.monotonic() + timeout
    while time.monotonic() < until:
        for n in screen():
            if field and n.get("class") != "android.widget.EditText":
                continue
            if label in (n.get("content-desc"), n.get("text")):
                return n
        time.sleep(0.5)
    raise RuntimeError(f"Expected {label!r} in ShelfHub")


def tap(label, field=False):
    node = find(label, field)
    x, y, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    adb("shell", "input", "tap", (x + x2) // 2, (y + y2) // 2)
    time.sleep(0.65)


def main():
    reverse = adb("reverse", "--list")
    for port in (8797, 8098):
        if f"tcp:{port} tcp:{port}" not in reverse:
            raise RuntimeError("Launch the demo with --test first")
    find(TITLE, timeout=150)
    print("PASS  Mock feed", flush=True)
    tap("You")
    if any(n.get("text") == "Sign out" for n in screen()):
        find(EMAIL)
        tap("Sign out")
    tap("Sign in")
    tap("Email", field=True)
    adb("shell", "input", "text", EMAIL)
    time.sleep(1)
    tap("Password", field=True)
    for key in "SHELFHUB":
        adb("shell", "input", "keyevent", "KEYCODE_" + key)
        time.sleep(0.2)
    time.sleep(1)
    adb("shell", "input", "keyevent", "KEYCODE_ENTER")
    find("Sign out")
    find(EMAIL)
    print("PASS  Mock email sign-in and member profile", flush=True)
    tap("Discover")
    tap(TITLE)
    find("Read note")
    if any(n.get("content-desc") == "Remove from saved" for n in screen()):
        tap("Remove from saved")
    tap("Save note")
    find("Remove from saved")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    tap("You")
    tap("Saved")
    find(TITLE)
    print("PASS  Note detail and saved library", flush=True)
    tap(TITLE)
    tap("Remove from saved")
    find("Save note")
    # Back leaves the note, then Saved, and never the app.
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    tap("Sign out")
    find("Sign in")
    print("PASS  Remove bookmark, back and logout", flush=True)
    tap("Discover")


if __name__ == "__main__":
    main()

