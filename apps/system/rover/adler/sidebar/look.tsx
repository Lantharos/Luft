import { createSignal, post } from "@lantharos/adler";
import { Button, Dialog, Icon, colors, openDialog, t } from "@luft/kontur";
import { FolderIcon } from "../listing/folder.tsx";
import { folderTint, palette } from "../listing/types.ts";
import type { Entry } from "../model.ts";
import { folderSamples } from "../preview/pictures/thumbnails.ts";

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
/** Offers another icon and colour for folders. */
export const customize = (entries: Entry[]) =>
  void openDialog((close) => <FolderLook entries={entries} close={close} />);

function FolderLook({ entries, close }: { entries: Entry[]; close: () => void }) {
  const first = entries[0]!;
  const [icon, choose] = createSignal(first.look?.icon ?? "folder");
  const [color, tint] = createSignal(first.look?.color ?? "default");
  const samples = entries.length === 1 ? folderSamples(first) : undefined;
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
      {() => (
        <view class="justify-center pb-1">
          <FolderIcon
            name="folder"
            size={124}
            color={folderTint(color())}
            stamp={icon() === "folder" ? undefined : icon()}
            samples={samples}
          />
        </view>
      )}
      <view class="justify-center gap-2 items-center">
        {["default", ...Object.keys(palette)].map((key) => (
          <view
            class="items-center justify-center size-8 rounded-full"
            style={{ round: true, background: folderTint(key) ?? colors.accent }}
            accessibility={() => ({ role: "radio", label: t("rover-look-color-" + key), checked: color() === key })}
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
                class="size-10 items-center justify-center rounded-row hover:bg-hover"
                accessibility={() => ({ role: "radio", label: t("rover-look-icon-" + key), checked: icon() === key })}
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
