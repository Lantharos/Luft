import { $ } from "bun";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [app, ...args] = process.argv.slice(2);
if (!["settings", "rover", "schelf", "terminal", "barometer", "disks", "draft", "keyboards", "magpie", "setup"].includes(app)) {
  console.error("bun run preview <settings|rover|schelf|terminal|barometer|disks|draft|keyboards|magpie|setup> [folder]");
  process.exit(1);
}

const build = await $`cargo build --bin ${app} --message-format=json-render-diagnostics`.text();
const binary = build
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line))
  .find((entry) => entry.target?.name === app && entry.executable).executable;

const schemas = await mkdtemp(join(tmpdir(), "luft-schemas-"));
try {
  const source = "../../desktop/data/schemas";
  for (const file of new Bun.Glob("*.gschema.xml*").scanSync(source)) {
    const xml = await Bun.file(join(source, file)).text();
    await Bun.write(join(schemas, file.replace(/\.in$/, "")), xml.replaceAll("@GETTEXT_PACKAGE@", "luft"));
  }
  await $`glib-compile-schemas --strict ${schemas}`;
  await $`cargo run --manifest-path ../../../kestrel/Cargo.toml --bin kestrel -- --nested -- ${binary} ${args}`.env({
    ...process.env,
    GSETTINGS_BACKEND: "memory",
    GSETTINGS_SCHEMA_DIR: schemas,
  });
} finally {
  await rm(schemas, { recursive: true });
}
