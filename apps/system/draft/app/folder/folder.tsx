import { copyText, createEffect, createSignal, untrack } from "@lantharos/adler";
import {
  colors,
  createSelection,
  Icon,
  IconButton,
  List,
  Menu,
  t,
  WindowDragRegion,
  type MenuGroups,
} from "@lantharos/kontur";
import { recent, showInFolder } from "../commands.ts";
import { iconOf, nameOf, uriOf } from "../names.ts";
import { showPalette } from "../palette/palette.tsx";
import { change } from "../settings.ts";
import { open, openAll, openFolder } from "../workspace/opening.ts";
import { closeFolder, collapse, expanded, folder, pointed, shown, toggle, type Shown } from "./tree.ts";

const WIDTH = 236;

function FolderName() {
  const [choosing, choose] = createSignal(false);
  return (
    <view
      class="min-w-0 h-8 items-center gap-1.5 px-2.5 rounded-full hover:bg-hover"
      accessibility={() => ({ role: "button", label: nameOf(folder()!) })}
      onClick={() => choose(true)}
    >
      <view class="min-w-0 text-label font-semibold truncate">{() => nameOf(folder()!)}</view>
      <Icon name="chevron-down" size={13} color={colors.muted} />
      {() =>
        choosing() && (
          <Menu
            align="start"
            groups={[
              [...new Set([folder()!, ...recent().folders])].map((path) => ({
                label: nameOf(path),
                checked: path === folder(),
                onClick: () => path !== folder() && void openAll([path]),
              })),
              [{ label: t("draft-command-open-folder"), icon: "folder-open", onClick: openFolder }],
              [
                { label: t("draft-sidebar-collapse"), icon: "chevrons-down-up", onClick: collapse },
                { label: t("draft-sidebar-hide"), icon: "panel-left", onClick: () => change({ files: false }) },
                { label: t("draft-command-close-folder"), icon: "x", onClick: closeFolder },
              ],
            ]}
            onClose={() => choose(false)}
          />
        )
      }
    </view>
  );
}

const menuOf = ([entry]: Shown[]): MenuGroups =>
  entry
    ? [
        [
          entry.folder
            ? {
                label: t("draft-menu-open-as-folder"),
                icon: "folder-open",
                onClick: () => void openAll([entry.path]),
              }
            : { label: t("draft-menu-open"), icon: "file", onClick: () => void open(entry.path) },
        ],
        [
          {
            label: t("draft-command-show-in-rover"),
            icon: "folder",
            onClick: () => void showInFolder(entry.path),
          },
          { label: t("draft-command-copy-path"), icon: "copy", onClick: () => copyText(entry.path) },
        ],
      ]
    : [];

function Line({ entry }: { entry: () => Shown }) {
  return (
    <view class="grow min-w-0 items-center gap-2" style={() => ({ padding: [0, 8, 0, 8 + entry().depth * 16] })}>
      {() =>
        entry().folder ? (
          <Icon
            name={expanded().has(entry().path) ? "chevron-down" : "chevron-right"}
            size={13}
            color={colors.muted}
          />
        ) : (
          <Icon name={iconOf(entry().name)} size={15} color={colors.muted} />
        )
      }
      <view class="grow min-w-0 text-body truncate" style={() => ({ fontWeight: entry().folder ? 600 : 500 })}>
        {() => entry().name}
      </view>
    </view>
  );
}

/** The files of a folder, beside what is open. */
export function Folder() {
  const selection = createSelection(shown, ({ path }) => path, { multiple: false });
  createEffect(() => {
    const path = pointed();
    if (!path || shown().some((entry) => entry.path === path)) untrack(() => selection.select(path));
  });
  return (
    <view class="shrink-0 flex-col" style={{ width: WIDTH }}>
      <view class="shrink-0 items-center h-12 pl-2 pr-1">
        <WindowDragRegion />
        <FolderName />
        <view class="grow" />
        <IconButton icon="search" size={16} label={t("draft-sidebar-go-to-file")} onClick={() => showPalette()} />
      </view>
      <List
        label={nameOf(untrack(folder)!)}
        items={shown}
        selection={selection}
        rowHeight={32}
        margin={8}
        location={folder}
        name={({ name }) => name}
        openOnClick
        onOpen={({ path, folder }) => void (folder ? toggle(path) : open(path))}
        menu={menuOf}
        item={({ path, folder }) => (folder ? {} : { givesFiles: () => ({ uris: [uriOf(path)] }) })}
      >
        {(entry) => <Line entry={entry} />}
      </List>
    </view>
  );
}
