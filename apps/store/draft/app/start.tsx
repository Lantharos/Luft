import { createEffect, createSignal } from "@lantharos/adler";
import { createContextMenu, Icon, NavTile, Page, squeeze, t, Tiles, type IconName } from "@lantharos/kontur";
import { forget, papers, recent, showInFolder, type Paper } from "./commands.ts";
import { spansOf } from "./editor/looks.ts";
import { nameOf, parentOf } from "./names.ts";
import { create, open, openAll, openFiles, openFolder } from "./workspace/opening.ts";

const SHEET = 188;
/** As many as fill two rows with what there is to start in front of them. */
const SHEETS = 7;

const createRecentMenu = (path: string) =>
  createContextMenu(() => [
    [
      { label: t("draft-command-show-in-rover"), icon: "folder", onClick: () => void showInFolder(path) },
      { label: t("draft-recent-forget"), icon: "x", onClick: () => void forget(path) },
    ],
  ]);

/** A file as a sheet of paper with its first lines on it. */
function Sheet({ paper: { path, prose, excerpt } }: { paper: Paper }) {
  const { onMenu, menu } = createRecentMenu(path);
  return (
    <view
      class="group flex-col gap-2"
      style={{ pressed: squeeze() }}
      accessibility={{ role: "button", label: nameOf(path) }}
      onClick={() => void open(path)}
      onMenu={onMenu}
    >
      <view class="rounded-group bg-raised group-hover:bg-hover overflow-hidden" style={{ height: SHEET }}>
        <view class="absolute inset-0 overflow-hidden" style={{ scrollFade: [0, 46] }}>
          <view
            class="absolute"
            style={{
              inset: [14, prose ? 14 : null, null, 16],
              width: prose ? undefined : 520,
              family: prose ? "sans" : "mono",
              fontSize: prose ? 9.5 : 8,
              fontWeight: prose ? 500 : 400,
              lineHeight: prose ? 1.55 : 1.5,
            }}
            spans={() => spansOf(excerpt)}
          />
        </view>
      </view>
      <view class="items-end gap-2 px-1.5 pb-3">
        <view class="min-w-0 text-body font-semibold truncate">{nameOf(path)}</view>
        <view class="shrink-0 text-caption text-muted">{nameOf(parentOf(path))}</view>
      </view>
      {menu}
    </view>
  );
}

function Begin({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <view
      class="grow min-w-0 flex-col justify-between rounded-group bg-raised hover:bg-hover p-3.5"
      style={{ pressed: squeeze() }}
      accessibility={{ role: "button", label }}
      onClick={onClick}
    >
      <Icon name={icon} size={20} />
      <view class="text-label font-semibold">{label}</view>
    </view>
  );
}

function RecentFolder({ path }: { path: string }) {
  const { onMenu, menu } = createRecentMenu(path);
  return (
    <view class="grow" onMenu={onMenu}>
      <NavTile icon="folder" label={nameOf(path)} trailing={false} onClick={() => void openAll([path])} />
      {menu}
    </view>
  );
}

const begins = () => [
  <Begin icon="file-plus" label={t("draft-command-new-file")} onClick={create} />,
  <Begin icon="file" label={t("draft-command-open-file")} onClick={openFiles} />,
];

/** What there is to do before anything was opened. */
const First = () => (
  <view class="grow items-center justify-center">
    <view class="gap-2" style={{ width: 560, maxWidth: "92%", height: 132, margin: [0, 0, 60, 0] }}>
      {[
        ...begins(),
        <Begin icon="folder-open" label={t("draft-command-open-folder")} onClick={openFolder} />,
      ].map((begin) => (
        <view class="grow w-0 min-w-0">{begin}</view>
      ))}
    </view>
  </view>
);

/** What there is to open. */
export function Start() {
  return () => (recent().files.length || recent().folders.length ? <Recents /> : <First />);
}

function Recents() {
  const [sheets, setSheets] = createSignal<Paper[]>([]);
  createEffect(() => {
    recent().files;
    void papers(SHEETS).then(setSheets);
  });
  return (
    <Page>
      {() => (
        <Tiles columns={4} narrowest={190}>
          {[
            <view class="flex-col gap-2" style={{ height: SHEET }}>
              {begins()}
            </view>,
            ...sheets().map((paper) => <Sheet paper={paper} />),
          ]}
        </Tiles>
      )}
      <view style={{ height: 10 }} />
      {() => (
        <Tiles columns={3} narrowest={190}>
          {[
            ...recent().folders.map((path) => <RecentFolder path={path} />),
            <NavTile icon="folder-open" label={t("draft-command-open-folder")} trailing={false} onClick={openFolder} />,
          ]}
        </Tiles>
      )}
    </Page>
  );
}
