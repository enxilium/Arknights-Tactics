// The public repositories the official art and texts come from, each pinned to a commit.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export const RAW = "https://raw.githubusercontent.com";
const OWNER = { aceship: "Aceship/Arknight-Images", fexli: "fexli/ArknightsResource" };
export type Repository = keyof typeof OWNER;
const COMMIT: Record<Repository, string> = {
  aceship: "0b28f9562fcadbd644c6225f8f8aefbb500b4d22",
  fexli: "d414c94f2fa2de1506901760ff9ccd823b864050",
};
export const REPOSITORY: Record<Repository, string> = {
  aceship: `${RAW}/${OWNER.aceship}/${COMMIT.aceship}`,
  fexli: `${RAW}/${OWNER.fexli}/${COMMIT.fexli}`,
};
/** Sprites of enemies. */
export const MODELS = `${RAW}/isHarryh/Ark-Models/6b73b6549b8bfbd12418ab0ce1813d71dec21a8f`;
/** The global game's texts. */
export const ENGLISH = `${RAW}/Kengxxiao/ArknightsGameData_YoStar/57010cb5b2afea112cae57daa756b58676ba6850/en_US/gamedata/excel`;

const CACHE = path.join(process.cwd(), ".cache");

/** Replaces a file in one step, so a reader never sees half of it. */
export async function replace(file: string, content: Buffer | string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const part = `${file}.${crypto.randomUUID()}.part`;
  await writeFile(part, content);
  await rename(part, file);
}

/* The routes that change files do not share modules while developing, so the queue lives outside them. */
const queue = globalThis as unknown as { fileQueue?: Promise<unknown> };
/** Changes to the project's files happen one at a time, so none is lost. */
export function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const done = (queue.fileQueue ?? Promise.resolve()).then(work);
  queue.fileQueue = done.catch(() => {});
  return done;
}

const working = new Map<string, Promise<unknown>>();

/** Something worked out from pinned files, which therefore never changes. Kept in .cache. */
export async function remember<T>(name: string, make: () => Promise<T>): Promise<T> {
  const file = path.join(CACHE, `${name}.json`);
  let work = working.get(name) as Promise<T> | undefined;
  if (!work) {
    work = readFile(file, "utf8").then((text) => JSON.parse(text) as T).catch(async () => {
      const made = await make();
      await replace(file, JSON.stringify(made));
      return made;
    });
    working.set(name, work);
    // A failed download can be tried again.
    work.catch(() => working.delete(name));
  }
  return work;
}

export const readJson = async (url: string) => JSON.parse((await download(url)).toString("utf8"));

type Tree = { tree?: { path: string; sha: string; type: string }[]; truncated?: boolean };

/** Every file under one folder of a repository, named from that folder on. */
export const filesIn = (folder: string, from: Repository = "fexli"): Promise<string[]> =>
  remember(`files/${from}-${COMMIT[from].slice(0, 7)}-${folder.replace(/\//g, "-")}`, async () => {
    const read = async (tree: string): Promise<NonNullable<Tree["tree"]>> => {
      const answer: Tree = await readJson(`https://api.github.com/repos/${OWNER[from]}/git/trees/${tree}`).catch((error: Error) => {
        throw new Error(/HTTP (403|429)/.test(error.message) ? "GitHub allows only a few file lists an hour. Try again later." : error.message);
      });
      if (!answer.tree || answer.truncated) throw new Error(`The list of files in ${folder} is incomplete`);
      return answer.tree;
    };
    let tree = COMMIT[from];
    for (const part of folder.split("/")) {
      const next = (await read(tree)).find((entry) => entry.path === part);
      if (!next) throw new Error(`There is no folder ${folder}`);
      tree = next.sha;
    }
    return (await read(`${tree}?recursive=1`)).filter(({ type }) => type === "blob").map((entry) => entry.path);
  });

const LIMIT = 32 * 1024 * 1024;

export async function download(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "set-asset-fetch" },
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!bytes.length || bytes.length > LIMIT) throw new Error("unexpected size");
      return bytes;
    } catch (error) {
      if (attempt >= 3) throw new Error(`${url}: ${(error as Error).message}`);
    }
  }
}
