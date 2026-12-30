import { createMemo, createSignal, quit, type Accessor } from "@lantharos/adler";
import { Button, Select, t, TextField } from "@luft/kontur";
import { Art } from "../listing/art.tsx";
import { IconSize } from "../listing/size.tsx";
import type { Browser, Entry } from "../model.ts";
import type { gridSize } from "../navigation/preferences.ts";
import type { Config, Folder } from "./main.tsx";

const SHOWN = 3;
const PICTURE = 38;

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
  sizing: Accessor<ReturnType<typeof gridSize> | false>;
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
    if (directory && folder()) return folder()!.trail.at(-1)?.name || folder()!.path;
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
      <view class="shrink-0 items-center" style={{ maxWidth: 200 }}>
        <Select
          label={t("rover-chooser-filter")}
          options={config.filters.map((option, i) => [i, option.name] as const)}
          current={() => props.filter()!}
          choose={props.setFilter}
        />
      </view>
    );
  const buttons = () => (
    <view class="shrink-0 items-center justify-end gap-2">
      <Button label={t("rover-cancel")} onClick={quit} />
      <Button primary label={props.action} disabled={props.disabled} onClick={props.accept} />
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
    <view
      class="shrink-0 mx-3 mb-3 mt-1 rounded-group bg-raised justify-center flex-col gap-2 pl-4 pr-3 py-2.5 min-h-[60px]"
      onLayout={resize}
    >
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
