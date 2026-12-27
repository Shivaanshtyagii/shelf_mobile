// Redraws the app icons from the mark inside assets/shelfhub-logo.svg. Needs Google Chrome.
// CHROME=/path/to/chrome node scripts/make-icons.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const logo = readFileSync("assets/shelfhub-logo.svg", "utf8");
const books = logo.slice(logo.indexOf("<rect x=\"96.6\""), logo.lastIndexOf("</svg>"));
const cream = "#FFFDF6";
const work = mkdtempSync(join(tmpdir(), "shelfhub-icons-"));

/** `view` is the square of logo space to show, centred on the books. A larger one leaves more margin. */
function draw(name, size, view, { background = "none", art = books } = {}) {
  const box = `${149.8 - view / 2} ${154.5 - view / 2} ${view} ${view}`;
  const page = join(work, name + ".html");
  writeFileSync(page, `<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="${size}" height="${size}" viewBox="${box}">
    <rect x="-500" y="-500" width="2000" height="2000" fill="${background}"/>${art}</svg></body>`);
  execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000",
    `--user-data-dir=${join(work, "profile")}`, `--window-size=${size},${size}`, `--screenshot=${resolve("assets", name + ".png")}`, "file://" + page],
  { stdio: "ignore" });
}

draw("icon", 1024, 190, { background: cream });
draw("splash-icon", 720, 150);
// Android masks the outer third of an adaptive icon.
draw("android-icon-foreground", 1024, 262);
draw("android-icon-monochrome", 1024, 262, { art: books.replace(/<path[^>]*>/, "").replace(/fill="#[0-9A-F]{6}"/g, 'fill="white"') });
