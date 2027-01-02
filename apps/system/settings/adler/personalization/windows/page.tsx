import { createMemo } from "@lantharos/adler";
import { colors, NavTile, OptionTile, PictureTile, Section, Sections, t, Tiles } from "@lantharos/kontur";
import type { Navigation } from "../../pages";
import { optionsTile, toggleTile } from "../../shared/controls";
import { change, read } from "../../shared/settings";
import { Miniature } from "./miniature";
import { GAPS, LAYOUTS, MODES, NEW_WINDOWS } from "./options";
import { SeeThrough } from "./seeThrough";

function Gap({ pixels, selected }: { pixels: number; selected: () => boolean }) {
  const window = () => (
    <view
      class="grow"
      style={() => ({ radius: pixels ? 4 : 0, background: selected() ? colors.accent : colors.text })}
    />
  );
  const gap = pixels ? pixels / 4 + 1 : 1;
  return (
    <view style={{ width: 60, height: 38, gap }}>
      {window()}
      <view class="grow flex-col" style={{ gap }}>
        {window()}
        {window()}
      </view>
    </view>
  );
}

export function Windows({ visible, open }: Navigation) {
  const mode = createMemo(() => read("luft.window-tiling"));
  return (
    <Sections>
      <Section title={t("settings-tiling-mode")}>
        <Tiles columns={3} narrowest={150}>
          {MODES.map(({ value, label }) => (
            <OptionTile
              framed
              label={t(label)}
              selected={() => mode() === value}
              onClick={() => change({ "luft.window-tiling": value })}
            >
              <Miniature mode={value} />
            </OptionTile>
          ))}
        </Tiles>
      </Section>
      {() =>
        mode() === "tiling" && (
          <Section title={t("settings-tiling-layout")}>
            <Tiles columns={3} narrowest={150}>
              {LAYOUTS.map(({ value, label }) => (
                <OptionTile
                  framed
                  label={t(label)}
                  selected={() => read("luft.tiling-layout") === value}
                  onClick={() => change({ "luft.tiling-layout": value })}
                >
                  <Miniature mode="tiling" layout={value} />
                </OptionTile>
              ))}
            </Tiles>
          </Section>
        )
      }
      {() => (
        <view class="flex-col gap-2">
          {mode() !== "off" && (
            <>
              <PictureTile
                label={t("settings-tiling-gaps")}
                value={() => read("luft.tiling-gaps")}
                options={GAPS.map(({ value, label }) => [value, t(label)] as const)}
                onChange={(gaps) => change({ "luft.tiling-gaps": gaps })}
                picture={(gaps, selected) => (
                  <Gap pixels={GAPS.find(({ value }) => value === gaps)!.pixels} selected={selected} />
                )}
              />
              <Tiles>
                {optionsTile(
                  "luft.tiling-new-windows",
                  "settings-tiling-new-windows",
                  "app-window",
                  NEW_WINDOWS.map(({ value, label }) => [value, label]),
                )}
                {visible("shortcuts") && (
                  <NavTile icon="keyboard" label={t("settings-tiling-shortcuts")} onClick={() => open("shortcuts")} />
                )}
              </Tiles>
            </>
          )}
          <Tiles>
            {toggleTile("luft.board", "settings-board", "columns-3", {
              detail: t("settings-board-description"),
              tall: true,
            })}
            {toggleTile("interface.enable-hot-corners", "settings-hot-corners", "maximize", {
              detail: t("settings-hot-corners-description"),
              tall: true,
            })}
          </Tiles>
        </view>
      )}
      <SeeThrough />
    </Sections>
  );
}
