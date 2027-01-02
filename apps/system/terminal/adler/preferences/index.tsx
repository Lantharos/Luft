import { tone, type Accessor } from "@lantharos/adler";
import {
  colors,
  Dialog,
  openDialog,
  percent,
  PictureTile,
  SelectTile,
  SliderTile,
  t,
  Tiles,
  ToggleTile,
} from "@lantharos/kontur";
import { settings, system, type SchemePreference, type TabPlace } from "../commands.ts";
import { Cursor, Preview } from "./preview.tsx";
import { change, TEXT_SIZES } from "./settings.ts";

const HISTORY = [1_000, 10_000, 100_000];
const CLEAREST = 0.8;

const SHADES = { light: "#fbfbf9", dark: "#1f1f1f" };
const INKS = { light: ["#1f6bb0", "#33793a", "#2a2a27"], dark: ["#73aceb", "#7aba7c", "#e4e4de"] };

const name = (path: string) => path.split("/").at(-1)!;

function Mini({ scheme }: { scheme: SchemePreference }) {
  const half = (side: "light" | "dark") => (
    <view class="grow w-0 h-full flex-col gap-[5px] pt-[9px] pl-2 overflow-hidden" style={{ background: SHADES[side] }}>
      {[22, 30, 15].map((width, index) => (
        <view class="h-[3px] shrink-0 rounded-full" style={{ width, background: INKS[side][index] }} />
      ))}
    </view>
  );
  return (
    <view class="overflow-hidden rounded-small" style={{ width: 74, height: 46 }}>
      {scheme !== "dark" && half("light")}
      {scheme !== "light" && half("dark")}
      <view class="absolute inset-0 rounded-small" style={{ borderWidth: 1, borderColor: colors.line }} />
    </view>
  );
}

/** A small window with its tabs where they would be. */
function Miniature({ tabs, chosen }: { tabs: TabPlace; chosen: Accessor<boolean> }) {
  const aside = tabs === "side";
  return (
    <view
      class="rounded-small p-1.5 gap-1.5"
      style={{ width: 112, height: 74, background: colors.control, direction: aside ? "row" : "column" }}
    >
      <view class="shrink-0 gap-1" style={{ direction: aside ? "column" : "row", width: aside ? 28 : undefined }}>
        {[0, 1, 2].map((tab) => (
          <view
            class="rounded-full h-[7px] shrink-0"
            style={() => ({
              width: aside ? 28 : 22,
              background: tab ? colors.line : chosen() ? colors.accent : colors.muted,
            })}
          />
        ))}
      </view>
      <view class="grow min-w-0 min-h-0 bg-surface" style={{ radius: 4 }} />
    </view>
  );
}

function Preferences({ onClose }: { onClose: () => void }) {
  const history = [...new Set([...HISTORY, settings().scrollback])].sort((a, b) => a - b);
  return (
    <Dialog title={t("terminal-preferences")} size="large" onClose={onClose}>
      <view class="flex-col gap-2">
        <Preview />
        <Tiles>
          <PictureTile
            label={t("terminal-style")}
            value={() => settings().scheme}
            options={[
              ["system", t("terminal-style-desktop")],
              ["light", t("terminal-style-light")],
              ["dark", t("terminal-style-dark")],
            ]}
            onChange={(scheme) => change({ scheme })}
            picture={(scheme) => <Mini scheme={scheme} />}
          />
          <PictureTile
            label={t("terminal-cursor")}
            value={() => settings().cursorStyle}
            options={[
              ["block", t("terminal-cursor-block")],
              ["bar", t("terminal-cursor-bar")],
              ["underline", t("terminal-cursor-underline")],
            ]}
            onChange={(cursorStyle) => change({ cursorStyle })}
            picture={(shape) => (
              <view class="h-[46px] items-center gap-[3px]">
                <view class="text-muted" style={{ family: "mono", fontSize: 21 }}>
                  a
                </view>
                {() => <Cursor shape={shape} size={20} color={tone(colors.text)} />}
              </view>
            )}
          />
          <PictureTile
            label={t("terminal-tabs")}
            value={() => settings().tabs}
            options={[
              ["top", t("terminal-tabs-top")],
              ["side", t("terminal-tabs-side")],
            ]}
            onChange={(tabs) => change({ tabs })}
            picture={(tabs, chosen) => <Miniature tabs={tabs} chosen={chosen} />}
          />
          <view class="grow flex-col gap-2">
            <SliderTile
              label={t("terminal-text-size")}
              value={() => settings().fontSize}
              min={TEXT_SIZES.least}
              max={TEXT_SIZES.most}
              step={1}
              onChange={(fontSize) => change({ fontSize })}
              format={(size) => t("terminal-text-size-points", { size })}
            />
            <SliderTile
              label={t("terminal-see-through")}
              value={() => settings().seeThrough}
              min={0}
              max={CLEAREST}
              step={0.05}
              onChange={(seeThrough) => change({ seeThrough })}
              format={(clear) => (clear ? percent(clear) : t("terminal-see-through-off"))}
            />
          </view>
        </Tiles>
        <Tiles columns={3} narrowest={150}>
          <ToggleTile
            tall
            icon="insert-text"
            label={t("terminal-cursor-blink")}
            checked={() => settings().cursorBlink}
            onChange={(cursorBlink) => change({ cursorBlink })}
          />
          <ToggleTile
            tall
            icon="copy"
            label={t("terminal-copy-on-select")}
            checked={() => settings().copyOnSelect}
            onChange={(copyOnSelect) => change({ copyOnSelect })}
          />
          <ToggleTile
            tall
            icon="clipboard-paste"
            label={t("terminal-clipboard-reads")}
            checked={() => settings().clipboardReads}
            onChange={(clipboardReads) => change({ clipboardReads })}
          />
        </Tiles>
        <Tiles>
          <SelectTile
            icon="terminal"
            label={t("terminal-shell")}
            value={() => settings().shell ?? ""}
            options={[
              ["", t("terminal-shell-default", { shell: name(system().defaultShell) })],
              ...system().shells.map((shell) => [shell, name(shell)] as const),
            ]}
            onChange={(shell) => change({ shell: shell || null })}
          />
          <SelectTile
            icon="history"
            label={t("terminal-history")}
            value={() => settings().scrollback}
            options={history.map((count) => [count, t("terminal-history-lines", { count })] as const)}
            onChange={(scrollback) => change({ scrollback })}
          />
        </Tiles>
      </view>
    </Dialog>
  );
}

export function openPreferences() {
  openDialog((close) => <Preferences onClose={close} />);
}
