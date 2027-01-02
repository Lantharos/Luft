import { open } from "@lantharos/adler";
import { Button, bytes, Dialog, openDialog, Selectable, t } from "@lantharos/kontur";
import type { Item } from "../commands.ts";
import { count } from "./characters.ts";
import type { OpenFont } from "./face.ts";

/** Opens what a font says about itself. */
export function showFontDetails({ face: shown, file }: OpenFont, item: Item) {
  const face = shown();
  const weight = face.axes.some(({ tag }) => tag === "wght") ? t("magpie-font-variable") : String(Math.round(face.weight));
  const facts: [string, string | null | undefined][] = [
    [t("magpie-font-family"), face.family],
    [t("magpie-font-style"), face.style],
    [t("magpie-font-weight"), weight],
    [t("magpie-font-version"), face.version?.replace(/^Version\s+/i, "")],
    [t("magpie-font-designer"), face.designer],
    [t("magpie-font-made-by"), face.manufacturer],
    [
      t("magpie-font-characters"),
      t("magpie-font-character-count", { characters: count(face.characters), glyphs: face.glyphs }),
    ],
    [t("magpie-font-format"), file.format],
    [t("magpie-font-file"), t("magpie-font-file-value", { name: item.name, size: bytes(item.size) })],
    [t("magpie-font-copyright"), face.copyright],
    [t("magpie-font-license"), face.license],
  ];
  openDialog((close) => (
    <Dialog
      title={t("magpie-font-details")}
      size="medium"
      onClose={close}
      actions={
        face.licenseUrl && (
          <Button label={t("magpie-font-read-license")} onClick={() => open(face.licenseUrl!)} />
        )
      }
    >
      <Selectable>
        <view class="flex-col gap-2.5 text-body">
          {facts
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <view class="gap-4">
                <view class="shrink-0 text-muted" style={{ width: 104 }}>
                  {label}
                </view>
                <view class="grow w-0 min-w-0">{value}</view>
              </view>
            ))}
        </view>
      </Selectable>
    </Dialog>
  ));
}
