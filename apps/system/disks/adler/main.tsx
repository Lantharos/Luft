import { createMemo } from "@lantharos/adler";
import { Button, bytes, MenuButton, PageBody, PageTitle, PageTransition, Scroll, Shell, SidebarItem, t, ToolbarButton } from "@luft/kontur";
import { openFormat } from "./dialogs/format.tsx";
import { driveMenu } from "./drive/menus.ts";
import { DrivePage } from "./drive/page.tsx";
import { EditorActions, EditorPage } from "./editor/page.tsx";
import { freeOnDrive, volumeName } from "./format.ts";
import { SpacePage } from "./space/page.tsx";
import { drive, drives, edit, editing, openDrive, showSpace, space } from "./state/drives.ts";
import type { Drive } from "./state/types.ts";

const icons: Partial<Record<Drive["kind"], string>> = { usb: "usb", card: "memory-stick", optical: "disc-3", image: "file-box" };

const view = createMemo(() => (space() ? "space" : editing() ? "editor" : "drive"));

function back() {
  showSpace(null);
  edit(false);
}

function Drives() {
  return (
    <Scroll fill aside>
      <view class="flex-col grow shrink-0" focusGroup accessibility={{ role: "group", label: t("disks-drives") }}>
        {() =>
          drives().map((each, index) => (
            <SidebarItem
              icon={icons[each.kind] ?? "hard-drive"}
              label={each.name || bytes(each.size)}
              groupStart={index > 0 && each.removable && !drives()[index - 1]!.removable}
              meter={
                each.table
                  ? { fraction: 1 - freeOnDrive(each) / each.size, label: each.name, low: freeOnDrive(each) < each.size * 0.1 }
                  : undefined
              }
              detail={each.table ? undefined : t("disks-no-partitions")}
              selected={() => drive() === each}
              onClick={() => {
                back();
                openDrive(each.id);
              }}
            />
          ))
        }
      </view>
    </Scroll>
  );
}

function DriveActions() {
  return () => {
    const shown = drive()!;
    return (
      <view class="items-center gap-1">
        {shown.removable && (
          <view class="mr-1">
            <Button label={t(shown.canPowerOff ? "disks-drive-remove" : "disks-drive-eject")} onClick={() => {}} />
          </view>
        )}
        {shown.table && !shown.readOnly && (
          <ToolbarButton icon="pencil" label={t("disks-editor-open")} onClick={() => edit(true)} />
        )}
        <MenuButton
          toolbar
          icon="ellipsis"
          label={t("disks-more", { name: shown.name })}
          groups={() => driveMenu(shown, () => openFormat(shown))}
        />
      </view>
    );
  };
}

export function Main() {
  const title = () => {
    const looking = space();
    if (looking) return volumeName(looking);
    return editing() ? t("disks-editor-title", { drive: drive()!.name }) : drive()!.name;
  };
  return (
    <Shell
      leading={() => view() !== "drive" && <ToolbarButton icon="chevron-left" size={24} label={t("disks-back")} onClick={back} />}
      title={<PageTitle text={title} />}
      actions={() => (view() === "drive" ? <DriveActions /> : view() === "editor" ? <EditorActions /> : undefined)}
      sidebar={<Drives />}
    >
      <view class="grow min-h-0">
        <PageTransition
          location={() => `${drive()!.id}:${view()}`}
          view={view}
          depth={() => (view() === "drive" ? 0 : 1)}
        >
          {() => (
            <Scroll fill>
              <PageBody>{view() === "space" ? <SpacePage /> : view() === "editor" ? <EditorPage /> : <DrivePage />}</PageBody>
            </Scroll>
          )}
        </PageTransition>
      </view>
    </Shell>
  );
}
