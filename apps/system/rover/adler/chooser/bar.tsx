import { createMemo, createSignal, motion, quit, type Accessor } from "@lantharos/adler";
import { colors, Icon, TextField, t } from "@luft/porcelain";
import type { Config, Folder } from "./main.tsx";
import { PickerMenu } from "./menu.tsx";

const period = 18 * Math.SQRT2;
const tileWidth = 20 * period;
const stripes = `<svg xmlns="http://www.w3.org/2000/svg" width="${tileWidth}" height="180">
  <path stroke="white" stroke-width="9" d="${Array.from({ length: 28 }, (_, i) => `M${i * period + period / 4} 0l-180 180`).join("")}"/>
</svg>`;

function Backdrop() {
  const [tiles, setTiles] = createSignal(2);
  return (
    <view class="absolute inset-0 overflow-hidden" onLayout={(w) => setTiles(Math.ceil(w / tileWidth))}>
      {() =>
        Array.from({ length: tiles() }, () => (
          <image
            src={stripes}
            tint={colors.accent}
            style={{ width: tileWidth, height: 180, shrink: 0, opacity: 0.09 }}
          />
        ))
      }
      <view class="absolute top-0 w-full h-[2px]" style={{ background: colors.accent, opacity: 0.55 }} />
    </view>
  );
}

function Action({
  label,
  run,
  disabled,
  primary,
}: {
  label: string;
  run: () => void;
  disabled?: Accessor<boolean>;
  primary?: boolean;
}) {
  return (
    <view
      class="min-w-[96px] h-10 px-5 items-center justify-center rounded-full"
      style={() => ({
        background: primary ? colors.text : colors.selected,
        color: primary ? colors.surface : colors.text,
        opacity: disabled?.() ? 0.4 : 1,
        hover: disabled?.() ? undefined : primary ? { opacity: 0.94 } : { background: colors.pressed },
        pressed: disabled?.() ? undefined : { opacity: 0.8, squeeze: motion() === "full" },
      })}
      accessibility={() => ({ role: "button", label, disabled: disabled?.() ?? false })}
      onClick={() => {
        if (!disabled?.()) run();
      }}
    >
      <view class="text-[13px] font-medium truncate">{label}</view>
    </view>
  );
}

interface BarProps {
  config: Config;
  folder: Accessor<Folder | undefined>;
  count: Accessor<number>;
  name: Accessor<string>;
  rename: (value: string) => void;
  filter: Accessor<number | null>;
  setFilter: (value: number) => void;
  action: string;
  accept: () => void;
  disabled: Accessor<boolean>;
}

export function ChooserBar(props: BarProps) {
  const { config, folder, count } = props;
  const save = config.mode === "save";
  const directory = config.directory || config.mode === "save_files";
  const [room, resize] = createSignal(748);
  const stacked = createMemo(() => room() < 420 + (save ? 175 : 0) + (config.filters.length ? 120 : 0));
  const detail = createMemo(() => {
    if (config.mode !== "open" && folder()?.writable === false && !count()) return t("rover-chooser-no-save");
    if (save) return t("rover-chooser-save-as");
    if (config.mode === "save_files") return t("rover-chooser-files", { count: config.files.length });
    if (count()) return t("rover-chooser-selected", { count: count() });
    if (directory && folder()) return folder()!.trail.at(-1)?.name || folder()!.path;
    return t(directory ? "rover-chooser-pick-folder" : "rover-chooser-pick-file");
  });
  const title = config.title.trim();
  return (
    <view
      class="shrink-0 min-h-[68px] justify-center overflow-hidden flex-col gap-2 px-5 py-3"
      onLayout={(w) => resize(w)}
    >
      <Backdrop />
      <view
        style={() => ({
          direction: stacked() ? "column" : "row",
          align: stacked() ? "stretch" : "center",
          gap: stacked() ? 8 : 12,
        })}
      >
        <view class="grow min-w-0 items-center gap-3">
          <view class="grow min-w-0 items-center gap-3">
            <view class="size-10 rounded-[16px] bg-selected shrink-0 items-center justify-center">
              <Icon name={save ? "save" : directory ? "folder-open" : "file"} size={18} color={colors.soft} />
            </view>
            <view class="min-w-0 flex-col gap-0.5">
              <view class="text-sm font-medium truncate">{title || detail}</view>
              {() =>
                title && title !== detail() ? <view class="text-[12px] text-muted truncate">{detail}</view> : null
              }
            </view>
          </view>
          {config.filters.length > 0 && (
            <view class="items-center min-w-0" style={{ maxWidth: "56%" }}>
              <PickerMenu
                label={t("rover-chooser-filter")}
                side="top"
                items={() =>
                  config.filters.map((option, i) => ({
                    label: option.name,
                    icon: props.filter() === i ? "check" : "",
                    run: () => props.setFilter(i),
                  }))
                }
                text={() => config.filters[props.filter()!]!.name}
              />
            </view>
          )}
        </view>
        <view
          class="items-center justify-end gap-3 min-w-0"
          style={() => ({
            shrink: 0,
            width:
              save && !stacked() ? Math.min(config.filters.length ? room() * 0.58 : room() * 0.68, 532) : undefined,
          })}
        >
          {save && (
            <view class="items-center gap-2 grow min-w-0">
              {() => room() >= 565 && <view class="text-[12px] text-muted shrink-0">{t("rover-chooser-name")}</view>}
              <TextField
                pill
                autoFocus
                selectAll
                value={props.name}
                onChange={props.rename}
                label={t("rover-chooser-file-name")}
                placeholder={t("rover-chooser-untitled")}
                onSubmit={props.accept}
                onCancel={quit}
              />
            </view>
          )}
          <view class="shrink-0 items-center justify-end gap-2" style={{ maxWidth: save ? "68%" : "100%" }}>
            <Action label={t("rover-cancel")} run={quit} />
            <Action primary label={props.action} disabled={props.disabled} run={props.accept} />
          </view>
        </view>
      </view>
    </view>
  );
}
