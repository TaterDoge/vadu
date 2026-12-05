// Where a set's Iconify JSON comes from: the repo's bundled data when the
// CLI runs from a checkout, else the set's own npm package, cached.
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import type { IconifySet } from "../src/iconify.ts";
import { untgz } from "./tar.ts";

const defaultBundle = join(dirname(fileURLToPath(import.meta.url)), "../../../crates/nsh-icons/data");

export interface Loaded {
  set: IconifySet;
  /** Where it came from, written into generated files. */
  source: string;
}

/** One entry of the bundled `manifest.json`, as `tools/fetch-data.ts` writes it. */
export interface ManifestEntry {
  prefix: string;
  name: string;
  total: number;
  license: string;
  licenseUrl: string;
  author: string;
  multicolor: boolean;
  category: string;
  /** The license asks for attribution, or limits commercial use. */
  restrictive: boolean;
  bundled: boolean;
}

export interface Fetcher {
  (url: string): Promise<Uint8Array>;
}

const fetchBytes: Fetcher = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};

export function createIconSource({
  bundle = defaultBundle,
  cache = join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "supernsh-icons"),
  fetcher = fetchBytes,
}: { bundle?: string; cache?: string; fetcher?: Fetcher } = {}) {
  const manifest = join(bundle, "manifest.json");
  const readVersion = async () => (await readFile(join(bundle, "VERSION"), "utf8")).trim();
  const readManifest = async (): Promise<ManifestEntry[]> => JSON.parse(await readFile(manifest, "utf8"));

  async function bundledManifest() {
    if (!existsSync(manifest)) throw new Error("gallery requires the bundled icon data from the supernsh-icons source checkout");
    return { version: await readVersion(), entries: await readManifest() };
  }

  async function loadSet(prefix: string): Promise<Loaded> {
    if (!/^[a-z0-9-]+$/.test(prefix)) throw new Error(`\`${prefix}\` is not an Iconify prefix`);
    const bundled = join(bundle, "sets", `${prefix}.json.gz`);
    if (existsSync(bundled)) {
      const version = await readVersion();
      return { set: JSON.parse(gunzipSync(await readFile(bundled)).toString("utf8")), source: `@iconify/json ${version}` };
    }
    const meta = JSON.parse(new TextDecoder().decode(await fetcher(`https://registry.npmjs.org/@iconify-json/${prefix}/latest`)));
    const version: string = meta.version;
    const source = `@iconify-json/${prefix} ${version}`;
    const cached = join(cache, `${prefix}@${version}.json`);
    if (existsSync(cached)) return { set: JSON.parse(await readFile(cached, "utf8")), source };
    const json = untgz(await fetcher(meta.dist.tarball)).get("package/icons.json");
    if (!json) throw new Error(`${source} has no icons.json`);
    await mkdir(cache, { recursive: true });
    await writeFile(cached, json);
    return { set: JSON.parse(new TextDecoder().decode(json)), source };
  }

  async function listSets(): Promise<ManifestEntry[]> {
    if (existsSync(manifest)) return readManifest();
    const collections = JSON.parse(new TextDecoder().decode(await fetcher("https://raw.githubusercontent.com/iconify/icon-sets/master/collections.json")));
    return Object.entries(collections as Record<string, { name: string; total?: number; license?: { spdx?: string; title?: string }; hidden?: boolean }>)
      .filter(([, collection]) => !collection.hidden)
      .map(([prefix, collection]) => ({
        prefix,
        name: collection.name,
        total: collection.total ?? 0,
        license: collection.license?.spdx ?? collection.license?.title ?? "unknown",
        licenseUrl: "",
        author: "",
        multicolor: false,
        category: "",
        restrictive: false,
        bundled: false,
      }));
  }

  return { bundledManifest, loadSet, listSets };
}

export type IconSource = ReturnType<typeof createIconSource>;
