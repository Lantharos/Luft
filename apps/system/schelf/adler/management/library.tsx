import { batch, createSignal, open } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, ToolbarGroup, t } from "@luft/porcelain";
import type { Item } from "../catalog.ts";
import { extensionNames } from "./extensions.tsx";
import { inventory, size } from "../store/data.ts";

const sections = ["apps", "packages", "extensions"] as const;
export type LibrarySection = (typeof sections)[number];
const [librarySection, choose] = createSignal<LibrarySection>("apps");
export { librarySection };
const [kind, filter] = createSignal("any");
const [choices, offer] = createSignal<string[]>([]);

function format(key: string) {
  if (key === "appImage") return "AppImage";
  if (key === "flatpak") return "Flatpak";
  if (key === "debian") return ".deb";
  return t("installed-kind-" + key);
}
export function KindDialog() {
  const options = choices();
  if (!options.length) return null;
  const close = () => offer([]);
  return (
    <Dialog title={t("installed-kind")} onClose={close}>
      <view class="flex-col gap-1">
        {options.map((key) => (
          <view
            class="h-10 gap-2 rounded-lg px-3 items-center hover:bg-hover"
            accessibility={{ role: "button", label: format(key), checked: kind() === key }}
            onClick={() =>
              batch(() => {
                filter(key);
                close();
              })
            }
          >
            <view class="grow">{format(key)}</view>
            {kind() === key && <Icon name="object-select" size={16} />}
          </view>
        ))}
      </view>
    </Dialog>
  );
}
export function filterLibrary(items: Item[]) {
  const records = new Map((inventory() ?? []).map((record) => [record.key, record]));
  const formats = new Set(["any"]);
  let total = 0;
  const current = librarySection();
  const relevant = items.map((item) => {
    const record = records.get(item.record ?? "");
    const source = record?.source;
    const group =
      source === "extension" ? "extensions" : source === "system" || source === "storeTool" ? "packages" : "apps";
    const format = record?.listing ? "store" : source;
    if (group === "apps" && format) formats.add(format);
    return { item, group, format, bytes: record?.size ?? 0 };
  });
  const active = formats.has(kind()) ? kind() : "any";
  const visible = relevant
    .filter((entry) => entry.group === current && (current !== "apps" || active === "any" || entry.format === active))
    .map((entry) => {
      total += entry.bytes;
      return entry.item;
    });
  if (current === "extensions") {
    const listed = new Set(
      [...records.values()].filter((record) => record.source === "extension").map((record) => record.id),
    );
    for (const { id, name } of extensionNames()) {
      if (listed.has(id)) continue;
      visible.push({ id, name, kind: "extension", icon: "", summary: "", description: "", keywords: [], categories: [] });
    }
    visible.sort((a, b) => a.name.localeCompare(b.name));
  }
  const header = (
    <view class="items-center gap-3 justify-between flex-wrap py-1">
      <ToolbarGroup>
        {sections.map((key) => (
          <view
            class="h-8 px-3 items-center justify-center rounded-[10px] hover:bg-hover"
            style={key === current ? { background: colors.pressed, boxShadow: { y: 1, blur: 3, color: "#00000016" } } : {}}
            accessibility={{ role: "button", label: t("installed-" + key), checked: key === current }}
            onClick={() =>
              batch(() => {
                choose(key);
                filter("any");
              })
            }
          >
            <view class="text-sm font-semibold">{t("installed-" + key)}</view>
          </view>
        ))}
      </ToolbarGroup>
      <view class="items-center gap-3">
        {inventory() && (
          <view class="text-muted text-sm">
            {t("installed-count-" + current + (total ? "-size" : ""), { count: visible.length, size: size(total) })}
          </view>
        )}
        {current === "extensions" && (
          <Button label={t("store-extension-settings")} onClick={() => open("luft-settings:extensions")} />
        )}
        {current === "apps" && formats.size > 1 && <Button label={format(active)} onClick={() => offer([...formats])} />}
      </view>
    </view>
  );
  return { header, visible, section: current };
}
