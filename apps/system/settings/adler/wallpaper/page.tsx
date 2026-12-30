import { createMemo, createSignal, feed, post } from "@lantharos/adler";
import {
  Button,
  Empty,
  Group,
  IconButton,
  LinkRow,
  Loading,
  Row,
  Sections,
  Segmented,
  Select,
  SelectRow,
  t,
} from "@luft/kontur";
import { createTask, run } from "../shared/bridge";
import { change, read, toggle } from "../shared/controls";
import { computer, hardware } from "../shared/system";
import { themeFromWallpaper } from "../themes/page";
import type { Focus, Library as Collection, WallpaperGroup } from "../shared/types";
import { Library } from "./library";
import { Picture, suffix } from "./picture";

const MANY_TIMES_A_DAY = [5, 15, 60, 180, 1440];
const fits = [
  ["zoom", "fill"],
  ["scaled", "fit"],
  ["centered", "center"],
  ["stretched", "stretch"],
  ["wallpaper", "tile"],
  ["spanned", "span"],
] as const;
const modes = [
  ["both", "settings-wallpaper-both"],
  ["light", "settings-appearance-style-light"],
  ["dark", "settings-appearance-style-dark"],
] as const;

const state = feed<[managed: boolean, Collection] | null>("wallpapers");
const label = (id: string) => t("settings-appearance-wallpaper-" + id);

function every(minutes: number) {
  return minutes < 60
    ? t("settings-appearance-wallpaper-shuffle-minutes", { minutes })
    : t("settings-appearance-wallpaper-shuffle-hours", { hours: minutes / 60 });
}

function Shuffle({ folders }: { folders: WallpaperGroup[] }) {
  const folder = () => read<string>("luft.wallpaper-shuffle");
  return (
    <>
      <SelectRow
        label={label("shuffle")}
        current={folder}
        options={[["", label("shuffle-off")] as const, ...folders.map(({ path, name }) => [path, name] as const)]}
        choose={(path) => change({ "luft.wallpaper-shuffle": path, ...(path && { "luft.wallpaper-shuffled": 0 }) })}
      />
      {() =>
        folder() && (
          <Row label={label("shuffle-every")}>
            <IconButton
              icon="skip-forward"
              label={label("shuffle-next")}
              onClick={() => change({ "luft.wallpaper-shuffled": 0 })}
            />
            <Select
              label={label("shuffle-every")}
              current={() => read<number>("luft.wallpaper-shuffle-every")}
              options={MANY_TIMES_A_DAY.map((minutes) => [minutes, every(minutes)] as const)}
              choose={(minutes) => change({ "luft.wallpaper-shuffle-every": minutes })}
            />
          </Row>
        )
      }
    </>
  );
}

/** Pictures from anywhere on the computer. */
function Bring({ choose }: { choose: (path: string) => void }) {
  const actions = [
    ["choose", t("settings-wallpaper-choose")],
    ["add", label("add")],
  ] as const;
  const tasks = actions.map(([op, title]) => ({ op, title, ...createTask() }));
  const busy = () => tasks.some((task) => task.busy());
  return (
    <view class="items-center gap-2">
      {tasks.map(({ op, title, start, ...task }) => (
        <Button
          label={title}
          busy={task.busy}
          disabled={() => busy() && !task.busy()}
          onClick={() => start<string | null>(op, undefined, (path) => path && choose(path))}
        />
      ))}
      <IconButton icon="folder-open" label={label("folder")} onClick={() => run("folder")} />
    </view>
  );
}

export function WallpaperPage() {
  const { preview } = computer();
  const [mode, show] = createSignal<string>("both");
  const selected = createMemo(
    () =>
      read<string>("luft.live-wallpaper" + suffix(mode())) || read<string>("background.picture-uri" + suffix(mode())),
  );
  const locked = createMemo(() => !!state()?.[0]);
  let latest = 0;
  const choose = (path: string) => {
    const request = ++latest;
    const side = mode();
    run<Focus>("position", path, (position) => {
      if (request === latest) post("settings.wallpaper", { mode: side, path, position, reposition: false });
    });
  };
  return (
    <Sections>
      <view class="flex-col items-center gap-3">
        {() => selected() && <Picture path={selected()} mode={mode} locked={locked()} />}
        <Segmented
          label={t("settings-wallpaper-for")}
          current={mode}
          options={modes.map(([id, title]) => [id, t(title)] as const)}
          choose={show}
        />
      </view>
      {() => {
        const collection = state();
        if (collection === undefined) return <Loading label={t("settings-page-wallpaper")} />;
        if (!collection) return <view class="text-body text-muted px-4">{t("settings-change-failed")}</view>;
        const [managed, { folder, wallpapers, groups, system }] = collection;
        const folders = [
          ...(wallpapers.length ? [{ name: label("yours"), path: folder, wallpapers }] : []),
          ...groups,
          ...system,
        ];
        return (
          <>
            {!managed && (
              <view class="flex-col gap-3">
                {folders.length ? (
                  <Library folders={folders} selected={selected} choose={choose} />
                ) : (
                  <Empty icon="image" title={label("empty")} />
                )}
                {!preview && <Bring choose={choose} />}
              </view>
            )}
            <Group>
              <SelectRow
                label={label("fit-title")}
                current={() => read<string>("background.picture-options")}
                options={fits.map(([id, name]) => [id, label(name)] as const)}
                choose={(fit) => change({ "background.picture-options": fit })}
              />
              {!managed && folders.length > 0 && <Shuffle folders={folders} />}
              {() =>
                hardware()?.battery && toggle("luft.live-wallpaper-on-battery", "settings-appearance-wallpaper-battery")
              }
              {() =>
                !preview &&
                selected() && (
                  <LinkRow
                    label={t("settings-themes-from-wallpaper")}
                    onClick={() => themeFromWallpaper(selected())}
                  />
                )
              }
            </Group>
          </>
        );
      }}
    </Sections>
  );
}
