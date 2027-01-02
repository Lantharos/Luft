import { createMemo, onKey, shortcutKey } from "@lantharos/adler";
import {
  Button,
  colors,
  dialogOpen,
  Dialogs,
  frameRadius,
  PageTransition,
  panelInset,
  t,
  Toast,
  WindowControls,
  WindowDragRegion,
} from "@lantharos/kontur";
import { askRename } from "./dialogs/ask.tsx";
import { openNewMachine } from "./dialogs/newMachine.tsx";
import { Home } from "./home/page.tsx";
import { MachineActions, MachineTitle } from "./machine/header.tsx";
import { MachinePage } from "./machine/page.tsx";
import { machines } from "./state/machines.ts";
import { alone, inside, leave, open } from "./state/open.ts";
import { notice, notify } from "./state/request.ts";

function Wall() {
  return (
    <view
      class="grow min-w-0 overflow-hidden bg-surface"
      style={{
        margin: [0, panelInset, panelInset, panelInset],
        radius: frameRadius,
        boxShadow: { y: 2, blur: 13, color: "#00000018" },
      }}
    >
      <Home />
    </view>
  );
}

export function Main() {
  const shown = createMemo(() => open()?.id);
  const any = createMemo(() => !!machines()?.length);
  onKey((key) => {
    if (dialogOpen() || inside()) return;
    if (key.ctrl && shortcutKey(key) === "n" && !alone()) openNewMachine();
    if (key.key === "Escape" && open() && !alone()) leave();
    if (key.key === "F2" && open()) askRename(open()!);
  });
  return (
    <view
      class="size-full flex-col glass text-label font-medium overflow-hidden"
      style={{ radius: frameRadius, background: colors.glass, color: colors.text }}
    >
      <view class="shrink-0 items-center gap-2 pl-3 pr-3" style={{ height: 52 }}>
        <WindowDragRegion />
        {() =>
          shown() ? (
            <MachineTitle />
          ) : (
            <view class="text-label font-semibold pl-2">{t("terrarium-machines")}</view>
          )
        }
        <view class="grow" />
        <view class="items-center gap-1 shrink-0">
          {() => {
            if (shown()) return <MachineActions />;
            return any() && <Button icon="plus" label={t("terrarium-new")} onClick={() => openNewMachine()} />;
          }}
        </view>
        <WindowControls />
      </view>
      <view class="grow min-h-0">
        <PageTransition location={shown} view={() => (shown() ? "machine" : "home")} depth={() => (shown() ? 1 : 0)}>
          {() => (shown() ? <MachinePage /> : <Wall />)}
        </PageTransition>
      </view>
      <Toast current={notice} dismiss={() => notify(null)} />
      <Dialogs />
    </view>
  );
}
