// Lets `node --test` run the app's own modules: it resolves "@/", adds missing extensions, and swaps native modules
// for the small stand-ins in test-native.mjs. The code under test is the code that ships.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

globalThis.__DEV__ = process.env.TEST_RELEASE !== "1";
// Build machines set the live addresses. Tests supply their own and must never use those.
for (const name of Object.keys(process.env)) if (name.startsWith("EXPO_PUBLIC_")) delete process.env[name];

const source = new URL("../src/", import.meta.url);
const native = new URL("./test-native.mjs", import.meta.url).href;
const stubs = new Set(["expo-secure-store", "expo-file-system", "expo-web-browser", "expo-network", "expo-haptics", "react-native", "expo-router", "expo", "expo-image-manipulator", "expo-clipboard", "expo-print", "@/ui/feedback"]);

registerHooks({
  resolve(specifier, context, next) {
    if (stubs.has(specifier)) return { url: native, shortCircuit: true };
    const mapped = specifier.startsWith("@/") ? new URL(specifier.slice(2), source).href
      : specifier.startsWith(".") && context.parentURL?.startsWith(source.href) ? new URL(specifier, context.parentURL).href : undefined;
    if (mapped && !/\.\w+$/.test(mapped.split("/").at(-1))) {
      for (const extension of [".ts", ".tsx"]) {
        if (existsSync(fileURLToPath(mapped + extension))) return next(pathToFileURL(fileURLToPath(mapped + extension)).href, context);
      }
    }
    // Metro reads JSON without being told. Node wants it said.
    if (mapped?.endsWith(".json")) return { ...next(mapped, context), importAttributes: { type: "json" } };
    return next(mapped ?? specifier, context);
  },
});
