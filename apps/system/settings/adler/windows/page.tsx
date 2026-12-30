import { createMemo } from "@lantharos/adler";
import { Group, LinkRow, OptionTile, Section, Sections, t, Tiles } from "@luft/kontur";
import { change, options, read, toggle } from "../shared/controls";
import type { Navigation } from "../pages";
import { Miniature } from "./miniature";
import { GAPS, LAYOUTS, MODES, NEW_WINDOWS, type TilingMode } from "./options";
import { SeeThrough } from "./seeThrough";

export function Windows({ visible, open }: Navigation) {
  const mode = createMemo(() => read<TilingMode>("luft.window-tiling"));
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
      <Group>
        {() =>
          mode() !== "off" && (
            <>
              {options(
                "luft.tiling-gaps",
                "settings-tiling-gaps",
                GAPS.map(({ value, label }) => [value, label]),
              )}
              {options(
                "luft.tiling-new-windows",
                "settings-tiling-new-windows",
                NEW_WINDOWS.map(({ value, label }) => [value, label]),
              )}
              {visible("shortcuts") && (
                <LinkRow label={t("settings-tiling-shortcuts")} onClick={() => open("shortcuts")} />
              )}
            </>
          )
        }
        {toggle("luft.board", "settings-board", { detail: t("settings-board-description") })}
        {toggle("interface.enable-hot-corners", "settings-hot-corners", {
          detail: t("settings-hot-corners-description"),
        })}
      </Group>
      <SeeThrough />
    </Sections>
  );
}
