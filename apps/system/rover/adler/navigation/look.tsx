import { createSignal, post, untrack } from "@lantharos/adler";
import { Button, Dialog, Icon, colors, t } from "@luft/porcelain";
import type { Entry } from "../model.ts";
const icons = [
  "folder",
  "star",
  "heart",
  "bookmark",
  "file-text",
  "download",
  "image",
  "video",
  "music",
  "monitor",
  "briefcase",
  "graduation-cap",
  "book-open",
  "code",
  "terminal",
  "flask-conical",
  "lightbulb",
  "palette",
  "pen-tool",
  "camera",
  "film",
  "headphones",
  "gamepad-2",
  "trophy",
  "dumbbell",
  "plane",
  "map",
  "mountain",
  "car",
  "house",
  "building-2",
  "wallet",
  "receipt",
  "shopping-bag",
  "gift",
  "calendar",
  "users",
  "baby",
  "dog",
  "cat",
  "leaf",
  "sun",
  "coffee",
  "utensils",
  "rocket",
  "cloud",
  "archive",
  "lock",
];
const palette: Record<string, string> = {
  red: "#dc5855",
  orange: "#dc8534",
  yellow: "#d8a42f",
  green: "#55a86a",
  teal: "#34a7a3",
  blue: "#4589d3",
  purple: "#9771ca",
  pink: "#d16e9e",
};
export const folderTint = (name?: string | null) => (name ? palette[name] : undefined);
const [editing, edit] = createSignal<Entry[] | null>(null);
export const customize = (entries: Entry[]) => edit(entries);
export function FolderStyle() {
  return () => {
    const entries = editing();
    return entries && untrack(() => dialog(entries));
  };
}
function dialog(entries: Entry[]) {
  const first = entries[0]!;
  const [icon, choose] = createSignal(first.look?.icon ?? "folder");
  const [color, tint] = createSignal(first.look?.color ?? "default");
  const close = () => edit(null);
  function save(reset = false) {
    const value = { icon: icon() === "folder" ? null : icon(), color: color() === "default" ? null : color() };
    post("rover.look", [entries.map((e) => e.uri), reset || (!value.icon && !value.color) ? null : value]);
    close();
  }
  return (
    <Dialog
      size="medium"
      title={
        entries.length === 1
          ? t("rover-look-title-one", { name: first.name })
          : t("rover-look-title", { count: entries.length })
      }
      onClose={close}
      actions={
        <>
          <Button label={t("rover-look-reset")} onClick={() => save(true)} />
          <Button primary label={t("rover-look-save")} onClick={() => save()} />
        </>
      }
    >
      <view class="justify-center gap-2 items-center">
        {["default", ...Object.keys(palette)].map((key) => (
          <view
            class="items-center justify-center size-8 rounded-full"
            style={{ background: folderTint(key) ?? colors.accent }}
            accessibility={{ role: "button", label: t("rover-look-color-" + key) }}
            onClick={() => tint(key)}
          >
            {() => key === color() && <Icon name="check" color={key === "default" ? colors.accentText : "#ffffff"} />}
          </view>
        ))}
      </view>
      <view class="flex-col gap-1">
        {Array.from({ length: Math.ceil(icons.length / 9) }, (_, row) => (
          <view class="items-center gap-1 justify-center">
            {icons.slice(row * 9, row * 9 + 9).map((key) => (
              <view
                class="size-10 items-center justify-center rounded-[10px] hover:bg-hover"
                accessibility={{ role: "button", label: t("rover-look-icon-" + key) }}
                style={() => ({ background: icon() === key ? colors.selected : undefined })}
                onClick={() => choose(key)}
              >
                {() => <Icon name={key} color={folderTint(color()) ?? colors.accent} size={21} />}
              </view>
            ))}
          </view>
        ))}
      </view>
    </Dialog>
  );
}
