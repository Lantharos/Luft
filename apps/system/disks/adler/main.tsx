import { createEffect, createMemo, For, onCloseRequest, onKey, quit, shortcutKey, untrack, windowFocused } from "@lantharos/adler";
import {
  Button,
  bytes,
  Dialog,
  dialogOpen,
  Empty,
  MenuButton,
  openDialog,
  PageBody,
  PageTitle,
  PageTransition,
  Scroll,
  Shell,
  SidebarItem,
  t,
  textFocused,
  Toast,
  ToolbarButton,
  type IconName,
} from "@lantharos/kontur";
import { leaveEditor } from "./dialogs/editor/discard.tsx";
import { DrivePage } from "./drive/page.tsx";
import { EditorActions } from "./editor/actions.tsx";
import { copyPicked, pasteHere } from "./editor/clipboard.ts";
import { undo } from "./editor/plan.ts";
import { startEditing } from "./editor/start.ts";
import { freeOnDrive } from "./format.ts";
import { driveMenu } from "./map/menus.ts";
import { SpaceActions, SpacePage } from "./space/page.tsx";
import { close, open, path, title as spaceTitle, up } from "./space/state.ts";
import { drive, drives, editing, loaded, openDrive } from "./state/drives.ts";
import { followLaunch } from "./state/launch.ts";
import { ask } from "./state/request.ts";
import type { Drive } from "./state/types.ts";
import { busy, image, notice, notify, run, stoppable, working } from "./state/work.ts";

const icons: Partial<Record<Drive["kind"], IconName>> = {
  usb: "usb",
  card: "memory-stick",
  optical: "disc-3",
  image: "file-box",
};

const view = createMemo(() => (open() ? "space" : "drive"));

function Place({ drive: each, first }: { drive: Drive; first: boolean }) {
  const free = freeOnDrive(each);
  const known = each.table && free !== null;
  const show = () =>
    leaveEditor(() => {
      close();
      openDrive(each.id);
    });
  return (
    <SidebarItem
      icon={icons[each.kind] ?? "hard-drive"}
      label={each.name || bytes(each.size)}
      groupStart={first}
      meter={known ? { fraction: 1 - free / each.size, label: each.name, low: free < each.size * 0.1 } : undefined}
      detail={known ? undefined : each.table ? bytes(each.size) : t("disks-no-partitions")}
      selected={() => drive()?.id === each.id}
      onClick={show}
    />
  );
}

function Drives() {
  const first = createMemo(() => {
    const [start, ...rest] = drives();
    return start?.removable ? null : rest.find(({ removable }) => removable)?.id;
  });
  return (
    <Scroll fill aside>
      <view
        class="flex-col grow shrink-0"
        focusGroup
        accessibility={{ role: "group", label: t("disks-drives") }}
      >
        <For each={drives} by={({ id }) => id}>
          {(each) => () => <Place drive={each()} first={each().id === first()} />}
        </For>
      </view>
    </Scroll>
  );
}

function DriveActions() {
  return () => {
    const shown = drive();
    if (!shown) return null;
    const { id, block, name } = shown;
    return (
      <view class="items-center gap-1">
        {shown.removable && !shown.system && (
          <view class="mr-1">
            <Button
              label={t(shown.canPowerOff ? "disks-drive-remove" : "disks-drive-eject")}
              busy={() => busy(block)}
              onClick={() => run(block, () => ask("drives", "remove", { drive: id, block }))}
            />
          </view>
        )}
        {shown.table && !shown.readOnly && (
          <ToolbarButton icon="pencil" label={t("disks-editor-open")} onClick={() => startEditing(shown)} />
        )}
        <MenuButton toolbar icon="ellipsis" label={t("disks-more", { name })} groups={() => driveMenu(shown)} />
      </view>
    );
  };
}

/** Measures how full the drives are again when someone comes back from filling or emptying them. */
function followUse() {
  createEffect(() => {
    if (windowFocused()) void ask("drives", "measure");
  });
}

/** Keeps the window open while closing it would leave a drive half done. */
function followClosing() {
  let stay: (() => void) | undefined;
  onCloseRequest(() => {
    if (!untrack(working)) return quit();
    stay?.();
    const stops = untrack(stoppable);
    const work = !stops ? "other" : untrack(image)!.restoring ? "writing" : "saving";
    stay = openDialog((dismiss) => (
      <Dialog
        title={t("disks-still-working")}
        onClose={dismiss}
        actions={
          <>
            {stops && (
              <Button
                destructive
                label={t("disks-still-working-stop")}
                onClick={() => void ask("images", "cancel").then(quit)}
              />
            )}
            <Button primary label={t("disks-still-working-keep")} onClick={dismiss} />
          </>
        }
      >
        <view class="text-body text-muted">{t("disks-still-working-description", { work })}</view>
      </Dialog>
    ));
  });
  createEffect(() => {
    if (!working()) stay?.();
  });
}

function shortcuts() {
  onKey((key) => {
    if (dialogOpen() || textFocused() || view() !== "drive") return;
    const pressed = key.ctrl ? shortcutKey(key) : "";
    if (pressed === "c") copyPicked();
    else if (pressed === "v") pasteHere();
    else if (!editing()) return;
    else if (key.key === "Escape") leaveEditor();
    else if (pressed === "z") undo();
    else return;
    return true;
  });
}

function Content() {
  const some = createMemo(() => drives().length > 0 || open());
  return () => {
    if (!some()) return loaded() && <Empty icon="hard-drive" title={t("disks-no-drives")} />;
    return (
      <PageTransition
        location={() => [drive()?.id, view(), ...path()].join(":")}
        view={view}
        depth={() => (view() === "drive" ? 0 : 1 + path().length)}
      >
        {() => (
          <Scroll fill>
            <PageBody>{view() === "space" ? <SpacePage /> : <DrivePage />}</PageBody>
          </Scroll>
        )}
      </PageTransition>
    );
  };
}

export function Main() {
  followLaunch();
  followClosing();
  followUse();
  shortcuts();
  return (
    <Shell
      overlay={<Toast current={notice} dismiss={() => notify(null)} />}
      leading={() =>
        view() === "space" && <ToolbarButton icon="chevron-left" size={24} label={t("disks-back")} onClick={up} />
      }
      title={<PageTitle text={() => (view() === "space" ? spaceTitle() : (drive()?.name ?? ""))} />}
      actions={() => (view() === "space" ? <SpaceActions /> : editing() ? <EditorActions /> : <DriveActions />)}
      sidebar={<Drives />}
    >
      <view class="grow min-h-0">
        <Content />
      </view>
    </Shell>
  );
}
