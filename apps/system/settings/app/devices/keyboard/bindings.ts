import { shortcutKey, type Key } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import {
  appShortcuts,
  computer,
  customShortcuts,
  extensions,
  saveCustomShortcut,
  setAppShortcut,
  setExtensionShortcut,
  setShortcut,
  shortcuts,
  type CustomShortcut,
} from "../../commands";
import { canonical, formatKeys, sameAccelerators, typesText } from "./format";

export interface Binding {
  id: string;
  name: string;
  group: string;
  values: string[];
  /** What the desktop’s own shortcuts are about, and which of them this is. */
  system?: { category: string; key: string };
  custom?: CustomShortcut;
  extension?: boolean;
  /** Whether it’s other than the one it came with. */
  changed?: boolean;
  /** Gives it other keys, or the ones it came with. */
  assign: (values: string[] | null) => Promise<void>;
}

export const keys = (key: string) => formatKeys(key).join(" + ");
export const shown = (values: string[]) =>
  values.map(keys).join("  " + t("settings-shortcuts-or") + "  ") || t("settings-shortcuts-not-set");

const fromSystem = (): Binding[] =>
  (shortcuts() ?? []).map(({ schema, key, category, name, defaults, accelerators }) => {
    const values = accelerators.filter(Boolean);
    return {
      id: schema + "/" + key,
      name,
      group: t(`settings-shortcuts-category-${category}`),
      values,
      system: { category, key },
      changed: !sameAccelerators(values, defaults.filter(Boolean)),
      assign: (values) => setShortcut(schema, key, values),
    };
  });

const fromApps = (): Binding[] =>
  (appShortcuts() ?? []).map(({ app, appName, key, name, accelerators }) => ({
    id: app + "/" + key,
    name,
    group: appName,
    values: accelerators.filter(Boolean),
    assign: (values) => setAppShortcut(app, key, values ?? []),
  }));

const fromExtensions = (): Binding[] =>
  (extensions() ?? []).flatMap(({ id, name: group, shortcuts }) =>
    shortcuts.map(({ key, label, accelerators, changed }) => ({
      id: id + "/" + key,
      name: label,
      group,
      values: accelerators,
      extension: true,
      changed,
      assign: (accelerators) => setExtensionShortcut({ id, key, accelerators }),
    })),
  );

const own = (): Binding[] =>
  (customShortcuts() ?? []).map((custom) => {
    const { path, name, command, accelerator } = custom;
    return {
      id: path,
      name: name || t("settings-shortcuts-untitled"),
      group: t("settings-shortcuts-custom"),
      values: accelerator ? [accelerator] : [],
      custom,
      assign: (values) => saveCustomShortcut(path, name, command, values?.[0] ?? ""),
    };
  });

export const bindings = () => [...fromSystem(), ...fromApps(), ...fromExtensions(), ...own()];
export const dictate = () => bindings().find(({ system }) => system?.key === "dictate");

/** What tiling does instead while it’s on, so that both can have the same keys. */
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
const shares = (one?: Binding, other?: Binding) =>
  one?.system?.category === "tiling" && !!other?.system && replaced.has(other.system.key);

/** What already has these keys. */
export function collision(value: string, item?: Binding) {
  if (!value) return;
  const wanted = canonical(value);
  return bindings().find(
    (other) =>
      other.id !== item?.id &&
      !shares(item, other) &&
      !shares(other, item) &&
      other.values.some((value) => canonical(value) === wanted),
  );
}

export const editable = (item: Binding) => !item.extension || !computer().preview;

/** Takes keys from what has them before they’re used elsewhere, and gives them back if that fails. */
export async function replace(value: string, other: Binding | undefined, apply: () => Promise<void>) {
  if (!other) return apply();
  await other.assign(other.values.filter((kept) => canonical(kept) !== canonical(value)));
  try {
    await apply();
  } catch (error) {
    await other.assign(other.values);
    throw error;
  }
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
  const key = event.key === "ISO_Left_Tab" ? "Tab" : shortcutKey(event);
  return mods + key;
}

export function capture(event: Key) {
  const value = accelerator(event);
  if (!value) return value;
  return typesText(value) || (!event.ctrl && !event.alt && !event.logo && event.text?.length === 1 && event.text >= " ")
    ? null
    : value;
}
