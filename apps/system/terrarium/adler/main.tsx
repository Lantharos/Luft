import { createMemo, onKey, render, shortcutKey } from "@lantharos/adler";
import {
  Button,
  dialogOpen,
  PageTransition,
  Panel,
  panelInset,
  t,
  WindowControls,
  WindowDragRegion,
  WindowFrame,
} from "@lantharos/kontur";
import { machines, only } from "./commands.ts";
import { askRename } from "./dialogs/ask.tsx";
import { openNewMachine } from "./dialogs/newMachine.tsx";
import { Home } from "./home/page.tsx";
import { MachineActions, MachineTitle } from "./machine/header.tsx";
import { MachinePage } from "./machine/page.tsx";
import { inside, leave, open } from "./state/open.ts";

function Main() {
  const shown = createMemo(() => open()?.id);
  const any = createMemo(() => !!machines()?.length);
  onKey((key) => {
    if (dialogOpen() || inside()) return;
    if (key.ctrl && shortcutKey(key) === "n" && !only()) openNewMachine();
    if (key.key === "Escape" && open() && !only()) leave();
    if (key.key === "F2" && open()) askRename(open()!);
  });
  return (
    <WindowFrame>
      <view class="grow min-w-0 flex-col">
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
        <PageTransition page={shown} depth={() => (shown() ? 1 : 0)}>
          {() =>
            shown() ? (
              <MachinePage />
            ) : (
              <Panel margin={[0, panelInset, panelInset, panelInset]}>
                <Home />
              </Panel>
            )
          }
        </PageTransition>
      </view>
    </WindowFrame>
  );
}

render(Main);
