import { createMemo, createSignal, quit, type Accessor } from "@lantharos/adler";
import { Button, colors, Select, t, TextField } from "@lantharos/kontur";
import { Art } from "../listing/art.tsx";
import { IconSize } from "../listing/size.tsx";
import type { Browser, Entry } from "../model.ts";
import type { Sizing } from "../navigation/preferences.ts";
import type { Config, Folder } from "./main.tsx";

const SHOWN = 3;
const PICTURE = 38;

const PERIOD = 18 * Math.SQRT2;
const TILE = { width: 20 * PERIOD, height: 180 };
const stripes = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE.width}" height="${TILE.height}">
  <path stroke="white" stroke-width="9" d="${Array.from({ length: 28 }, (_, i) => `M${i * PERIOD + PERIOD / 4} 0l-180 180`).join("")}"/>
</svg>`;

/** Slanted stripes in the accent colour, which set a file dialog apart from Rover itself. */
function Stripes() {
  const [tiles, setTiles] = createSignal(2);
  return (
    <view class="absolute inset-0 overflow-hidden" onLayout={(width) => setTiles(Math.ceil(width / TILE.width))}>
      {() =>
        Array.from({ length: tiles() }, () => (
          <image class="shrink-0 opacity-[0.09]" src={stripes} tint={colors.accent} style={TILE} />
        ))
      }
      <view class="absolute top-0 w-full h-[2px] opacity-[0.55]" style={{ background: colors.accent }} />
    </view>
  );
}

/** The first few of the files that were picked. */
function Picked({ app, entries }: { app: Pick<Browser, "places">; entries: Accessor<Entry[]> }) {
  return () => {
    const shown = entries().slice(0, SHOWN);
    return (
      shown.length > 0 && (
        <view class="shrink-0 items-center gap-1">
          {shown.map((entry) => (
            <view class="items-center justify-center" style={{ width: PICTURE, height: PICTURE }}>
              <Art entry={entry} app={app} size={28} height={PICTURE} />
            </view>
          ))}
        </view>
      )
    );
  };
}

interface BarProps {
  config: Config;
  folder: Accessor<Folder | undefined>;
  /** Set while icons are showing. */
  sizing: Accessor<Sizing | false>;
  app: Pick<Browser, "places">;
  chosen: Accessor<Entry[]>;
  name: Accessor<string>;
  rename: (value: string) => void;
  filter: Accessor<number | null>;
  setFilter: (value: number) => void;
  action: string;
  accept: () => void;
  disabled: Accessor<boolean>;
}

export function ChooserBar(props: BarProps) {
  const { config, folder, chosen } = props;
  const count = () => chosen().length;
  const title = config.title.trim();
  const save = config.mode === "save";
  const directory = config.directory || config.mode === "save_files";
  const [room, resize] = createSignal(748);
  const spare = createMemo(() => room() - 420 - (save ? 175 : 0) - (config.filters.length ? 120 : 0));
  const stacked = createMemo(() => spare() < 0);
  const roomy = createMemo(() => spare() > 120);
  const detail = createMemo(() => {
    if (config.mode !== "open" && folder()?.writable === false && !count()) return t("rover-chooser-no-save");
    if (save) return title ? "" : t("rover-chooser-save-as");
    if (config.mode === "save_files") return t("rover-chooser-files", { count: config.files.length });
    if (count()) return t("rover-chooser-selected", { count: count() });
    if (directory && folder()) return folder()!.trail.at(-1)?.name || folder()!.address;
    return t(directory ? "rover-chooser-pick-folder" : "rover-chooser-pick-file");
  });
  const heading = () => (
    <view class="grow min-w-0 items-center gap-3">
      <Picked app={props.app} entries={chosen} />
      <view class="min-w-0 flex-col gap-0.5">
        <view class="text-body font-medium truncate">{title || detail}</view>
        {() =>
          title && detail() && title !== detail() && <view class="text-caption text-muted truncate">{detail}</view>
        }
      </view>
    </view>
  );
  const kinds = () =>
    config.filters.length > 0 && (
      <view class="shrink-0 items-center rounded-full bg-surface" style={{ maxWidth: 200 }}>
        <Select
          label={t("rover-chooser-filter")}
          options={config.filters.map((option, i) => [i, option.name] as const)}
          value={() => props.filter()!}
          onChange={props.setFilter}
        />
      </view>
    );
  const buttons = () => (
    <view class="shrink-0 items-center justify-end gap-2">
      <view class="rounded-full bg-surface">
        <Button label={t("rover-cancel")} onClick={quit} />
      </view>
      <view class="rounded-full bg-surface">
        <Button primary label={props.action} disabled={props.disabled} onClick={props.accept} />
      </view>
    </view>
  );
  const field = () =>
    save && (
      <view class="grow min-w-0 items-center">
        <TextField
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
    );
  return (
    <view class="shrink-0 overflow-hidden justify-center flex-col gap-2 px-5 py-3 min-h-[68px]" onLayout={resize}>
      <Stripes />
      {() =>
        stacked() ? (
          <>
            <view class="items-center gap-3">
              {heading()}
              {kinds()}
            </view>
            <view class="items-center justify-end gap-3">
              {field()}
              {buttons()}
            </view>
          </>
        ) : (
          <view class="items-center gap-3">
            {save ? (
              <view class="shrink-0 min-w-0" style={{ maxWidth: "30%" }}>
                {heading()}
              </view>
            ) : (
              heading()
            )}
            {field()}
            {() => {
              const sizing = roomy() && props.sizing();
              return (
                sizing && (
                  <view class="mr-1">
                    <IconSize sizing={sizing} />
                  </view>
                )
              );
            }}
            {kinds()}
            {buttons()}
          </view>
        )
      }
    </view>
  );
}
