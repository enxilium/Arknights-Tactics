// Builds the game as plain files in out/, ready for Cloudflare Pages.
import { spawnSync } from "node:child_process";
import { copyFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const OUT = "out";
/** Cloudflare's limits on the free plan. */
const MOST_FILES = 20_000;
const LARGEST = 25 * 2 ** 20;
/** What the asset workshop needs and the game does not. */
const WORKSHOP = ["operators", "viewer.html", "viewer.css", "viewer.js", "spine-player.js", "skill-sequences.js"];
/** Folders of files only. A missing one there is an error, and not the front page. */
const FILES = ["set", "icons", "vendor", "_next"];

const exists = (file: string) => stat(file).then(() => true, () => false);

if (!(await exists("public/set/manifest.json"))) throw new Error("The artwork is not downloaded. Run `npm run assets` first.");
const { status } = spawnSync("next", ["build"], { stdio: "inherit", env: { ...process.env, BUILD: "site" } });
if (status !== 0) process.exit(status ?? 1);

for (const name of WORKSHOP) await rm(path.join(OUT, name), { recursive: true, force: true });
// Without this page, every address that has no file opens the front page. Invitations need that.
await rm(path.join(OUT, "404.html"), { force: true });
await rm(path.join(OUT, "_not-found.html"), { force: true });
for (const folder of FILES) await writeFile(path.join(OUT, folder, "404.html"), "Not found\n");
for (const name of ["_headers", "_routes.json"]) await copyFile(path.join("server/site", name), path.join(OUT, name));

const files = (await readdir(OUT, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
const sizes = await Promise.all(files.map(async ({ parentPath, name }) => ({ file: path.join(parentPath, name), size: (await stat(path.join(parentPath, name))).size })));
const heavy = sizes.filter(({ size }) => size > LARGEST);
if (files.length > MOST_FILES || heavy.length) throw new Error(`Too much for Cloudflare: ${files.length} files, too large: ${heavy.map(({ file }) => file).join(", ") || "none"}`);
console.log(`${OUT}/ holds ${files.length} files, ${Math.round(sizes.reduce((sum, { size }) => sum + size, 0) / 2 ** 20)} MB.`);
