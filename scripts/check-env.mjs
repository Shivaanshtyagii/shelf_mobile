// Checks the public settings the way Expo would load them for a build. Prints names and problems, never values.
//
//   npm run check-env                 development
//   npm run check-env -- production   release
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import { readEnvironment } from "../src/lib/environment.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Expo's order: the shell first, then these files, earlier ones winning. */
export function loadPublicEnv(mode, folder = root, shell = process.env) {
  const merged = {}, sources = {}, warnings = [];
  const take = (values, source) => {
    for (const [name, value] of Object.entries(values)) {
      if (name.startsWith("EXPO_PUBLIC_") && value !== undefined && !(name in merged)) { merged[name] = value; sources[name] = source; }
    }
  };
  take(shell, "shell");
  for (const file of [`.env.${mode}.local`, ".env.local", `.env.${mode}`, ".env"]) {
    const path = join(folder, file);
    if (!existsSync(path)) continue;
    if (file === ".env.local") warnings.push(".env.local applies to development and release builds. Move its values to .env.development.local or .env.production.local.");
    take(parseEnv(readFileSync(path, "utf8")), file);
  }
  for (const name of Object.keys(merged)) {
    if (/SECRET|PASSWORD|PRIVATE|DB_URL|DATABASE|COOKIE|R2_/i.test(name)) warnings.push(`${name} looks like a server secret. EXPO_PUBLIC_ values can be read by anyone with the app.`);
  }
  return { env: merged, sources, warnings };
}

export function checkEnv(mode, folder, shell) {
  const { env, sources, warnings } = loadPublicEnv(mode, folder, shell);
  const { environment, problems } = readEnvironment(env, mode === "development");
  // A secret in a public name is always an error, whatever the build.
  return { environment, sources, warnings, problems: [...problems, ...warnings.filter(text => text.includes("server secret"))] };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const mode = process.argv[2] ?? "development";
  if (mode !== "development" && mode !== "production") {
    console.error("Use development or production.");
    process.exit(2);
  }
  const { environment, sources, warnings, problems } = checkEnv(mode);
  console.log(`ShelfHub ${mode} settings`);
  for (const name of ["API_URL", "AUTH_URL", "WEB_URL", "PROXY_BEARER", "GOOGLE_AUTH", "GOOGLE_PLACES", "GOOGLE_MAPS_KEY"].map(part => "EXPO_PUBLIC_" + part)) {
    console.log(`  ${name.padEnd(26)} ${sources[name] ? "set in " + sources[name] : "not set, using the default"}`);
  }
  for (const warning of warnings) console.warn("Warning: " + warning);
  for (const problem of problems) console.error("Problem: " + problem);
  if (!problems.length) {
    console.log(environment.memberGap === "auth-url" ? "Accounts: off, EXPO_PUBLIC_AUTH_URL is not set. Guests can browse and read."
      : environment.memberGap === "proxy-bearer" ? "Accounts: off, the website proxy has to accept bearer tokens first (EXPO_PUBLIC_PROXY_BEARER)."
      : "Accounts: on. Google: " + (environment.googleAuth ? "on" : "off"));
  }
  process.exitCode = problems.length ? 1 : 0;
}
