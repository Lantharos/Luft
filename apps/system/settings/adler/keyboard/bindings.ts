import { feed, type Key } from "@lantharos/adler";
import { t } from "@luft/porcelain";
import type { Shortcut, Extension } from "../../src/lib/bindings";
import { canonical, formatKeys, sameAccelerators, typesText } from "../../src/lib/panels/devices/input/shortcuts/keys/format";
import { run } from "../connections/common";
import { computer } from "../sections/shared";

export type Custom = { path: string | null; name: string; command: string; binding: string };
interface Registry {
  names: Record<string, string>;
  registered: Record<string, Record<string, { description: string; shortcuts: string[] }>> | null;
}
export interface Binding {
  id: string;
  name: string;
  group: string;
  values: string[];
  category?: string;
  key?: string;
  custom?: Custom;
  defaults?: string[];
  changed?: boolean;
  extension?: boolean;
}
const system = feed<{ entry: Shortcut; accelerators: string[] }[]>("settings.shortcut.system");
const apps = feed<Registry>("settings.shortcut.apps");
const custom = feed<Custom[]>("settings.shortcut.custom");
const extensions = feed<Extension[] | null>("settings.shortcut.extensions");
export const keys = (key: string) => formatKeys(key, t).join(" + ");
export const shown = (values: string[]) =>
  values.map(keys).join("  " + t("settings-shortcuts-or") + "  ") || t("settings-shortcuts-not-set");
export function bindings(): Binding[] {
  const items: Binding[] = [];
  for (const { entry, accelerators } of system() ?? []) {
    const { schema, key, category, name, defaults } = entry;
    const values = accelerators.filter(Boolean);
    items.push({
      id: schema + "/" + key,
      key,
      category,
      name,
      group: t("settings-shortcuts-category-" + category),
      values,
      defaults,
      changed: !sameAccelerators(values, defaults.filter(Boolean)),
    });
  }
  const registry = apps();
  for (const [app, shortcuts] of Object.entries(registry?.registered ?? {})) {
    for (const [key, entry] of Object.entries(shortcuts))
      items.push({
        id: app + "/" + key,
        key,
        group: registry?.names[app] ?? app,
        name: entry.description,
        values: entry.shortcuts.filter(Boolean),
      });
  }
  for (const extension of extensions() ?? []) {
    for (const entry of extension.shortcuts)
      items.push({
        id: extension.id + "/" + entry.key,
        key: entry.key,
        group: extension.name,
        name: entry.label,
        values: entry.accelerators,
        extension: true,
        changed: entry.changed,
      });
  }
  for (const entry of custom() ?? [])
    items.push({
      id: entry.path!,
      name: entry.name || t("settings-shortcuts-untitled"),
      group: t("settings-shortcuts-custom"),
      custom: entry,
      values: entry.binding ? [entry.binding] : [],
    });
  return items;
}
export const dictate = () => bindings().find((b) => b.category && b.key === "dictate");
const replaced = new Set([
  "toggle-tiled-left",
  "toggle-tiled-right",
  "maximize",
  "unmaximize",
  "move-to-monitor-left",
  "move-to-monitor-right",
  "move-to-monitor-up",
  "move-to-monitor-down",
  "workspace-1",
  "switch-to-workspace-last",
  "move-to-workspace-1",
  "move-to-workspace-last",
]);
export function collision(value: string, item?: Binding) {
  if (!value) return;
  const wanted = canonical(value);
  return bindings().find((b) => {
    if (b.id === item?.id) return false;
    if (
      b.category &&
      item?.category &&
      ((b.category === "tiling" && replaced.has(item.key!)) || (item.category === "tiling" && replaced.has(b.key!)))
    )
      return false;
    return b.values.some((v) => canonical(v) === wanted);
  });
}
export const editable = (item: Binding) => !item.extension || !computer().preview;
export function assign(b: Binding, values: string[] | null, done: () => void, failure?: (error: string) => void) {
  const id = b.id.split("/")[0];
  const key = b.key;
  const data = b.extension
    ? { id, key, accelerators: values }
    : b.custom
      ? { ...b.custom, kind: "custom", binding: values?.[0] ?? "" }
      : b.category
        ? { kind: "system", schema: id, key, accelerators: values }
        : { kind: "app", app: id, key, accelerators: values };
  run(b.extension ? "extension" : "shortcut", data, done, undefined, failure);
}
export function replace(
  value: string,
  other: Binding | undefined,
  apply: (failure?: (error: string) => void) => void,
  report: (error: string) => void,
) {
  if (!other) return apply(report);
  const keep = other.values.filter((v) => canonical(v) !== canonical(value));
  assign(other, keep, () => apply((error) => assign(other, other.values, () => report(error))), report);
}

export function accelerator(event: Key) {
  if (
    event.repeat ||
    !event.pressed ||
    /^(Control|Alt|Shift|Super|Meta|Hyper)_[RL]$/.test(event.key) ||
    event.key === "ISO_Level3_Shift"
  )
    return;
  const mods =
    (event.logo ? "<Super>" : "") +
    (event.ctrl ? "<Control>" : "") +
    (event.alt ? "<Alt>" : "") +
    (event.shift ? "<Shift>" : "");
  if (!mods && event.key === "BackSpace") return "";
  if (event.key === "Escape") return;
  const key = event.key === "ISO_Left_Tab" ? "Tab" : event.key.length === 1 ? event.key.toLowerCase() : event.key;
  return mods + key;
}

export function capture(event: Key) {
  const value = accelerator(event);
  if (!value) return value;
  return typesText(value) || (!event.ctrl && !event.alt && !event.logo && event.text?.length === 1 && event.text >= " ")
    ? null
    : value;
}
