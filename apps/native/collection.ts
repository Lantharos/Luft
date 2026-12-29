import { join, resolve } from "node:path";
import { TOML } from "bun";
import type { Item } from "../system/schelf/adler/catalog";

interface Manifest {
  id: string;
  listing: string;
  kind: Item["kind"];
  licence: string;
}

type Listing = Pick<Item, "name" | "summary" | "description" | "categories" | "keywords" | "icon"> & {
  listed: boolean;
  screenshots: string[];
};

export async function collection(out: string) {
  const root = resolve(import.meta.dir, "../..");
  const files = new Map<string, string>();
  function asset(file: string) {
    const uri = "bundled:" + file;
    files.set(uri, join(root, file));
    return uri;
  }
  const items: Item[] = [];
  for (const base of ["apps/store", "extensions"]) {
    const cwd = join(root, base);
    for (const path of new Bun.Glob("*/schelf.toml").scanSync({ cwd })) {
      const file = join(cwd, path);
      console.log("cargo::rerun-if-changed=" + file);
      const { id, kind, licence, listing } = TOML.parse(await Bun.file(file).text()) as unknown as Manifest;
      const folder = join(base, path, "..", listing);
      const metadata = join(root, folder, "listing.toml");
      console.log("cargo::rerun-if-changed=" + metadata);
      const { listed, icon, screenshots, name, description, summary, categories, keywords } = TOML.parse(
        await Bun.file(metadata).text(),
      ) as unknown as Listing;
      if (!listed) continue;
      items.push({
        id,
        kind,
        licence,
        name,
        description,
        summary,
        categories,
        keywords,
        icon: asset(join(folder, icon)),
        screenshots: screenshots.map((shot) => asset(join(folder, shot))),
      });
    }
  }
  items.sort((a, b) => a.name.localeCompare(b.name, "en"));
  const backgrounds = "os/image/files/usr/share/backgrounds/luft";
  const packs = "extensions/strays/packs";
  for (const photo of ["Landscapes/Inversion", "Landscapes/Dusk", "Concrete/Prow"])
    asset(`${backgrounds}/${photo}.jpg`);
  for (const pet of ["tuft", "pip", "dollop"]) asset(`${packs}/${pet}/sheet.png`);
  const dock = ["rover", "terminal", "schelf", "settings"].map((app) => asset(`apps/system/${app}/public/favicon.svg`));
  const cases = [];
  for (const [uri, file] of files) {
    console.log("cargo::rerun-if-changed=" + file);
    const hash = new Bun.CryptoHasher("sha256").update(await Bun.file(file).arrayBuffer()).digest("hex");
    const name = hash + (file.endsWith(".svg") ? ".svg" : ".image");
    cases.push(`${JSON.stringify(uri)} => Some(("${name}", include_bytes!(${JSON.stringify(file)}) as &[u8])),`);
  }
  await Bun.write(join(out, "art.rs"), `match url { ${cases.join("\n")} _ => None }`);
  return { items, dock, packs: "bundled:" + packs, backgrounds: "bundled:" + backgrounds };
}
