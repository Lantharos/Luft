import { createMemo, motion } from "@lantharos/adler";
import { Icon, Row, Section, Showcase, t } from "@lantharos/kontur";
import { change, read } from "../../shared/controls";
import { Backdrop } from "../wallpaper/current";

const modes = { full: "sparkles", reduced: "move-horizontal", off: "pause" } as const;
const trail = { full: 4, reduced: 1, off: 0 };
type Mode = keyof typeof modes;

/** A window arriving the way windows do in this mode, with what it leaves behind. */
function Arrival({ mode }: { mode: Mode }) {
  const steps = trail[mode];
  const arriving = mode === "full" ? { scale: 0.65, x: -52, y: 18, opacity: 0 } : { opacity: 0 };
  return (
    <view class="absolute inset-0 items-center justify-center">
      {Array.from({ length: steps + 1 }, (_, i) => {
        const behind = steps - i;
        return (
          <view
            class="absolute rounded-row overflow-hidden bg-surface flex-col"
            style={{
              width: "50%",
              height: 96,
              settle: "arrive",
              starting: motion() === "full" && mode !== "off" && !behind ? arriving : undefined,
              x: steps * 6 - behind * 19,
              y: behind * 6 - steps * 2,
              opacity: behind ? 0.62 - behind * 0.12 : 1,
              scale: 1 - behind * 0.085,
              boxShadow: { y: 3, blur: 10, color: "#00000038" },
            }}
          >
            <view class="bg-hover h-[19px] px-2 justify-end items-center gap-1">
              <view class="size-1.5 bg-selected rounded-full" />
              <view class="size-1.5 bg-selected rounded-full" />
            </view>
            <view class="grow items-center justify-center">
              <Icon name={modes[mode]} size={34} />
            </view>
          </view>
        );
      })}
    </view>
  );
}

export function Motion() {
  const selected = createMemo<Mode>(() => {
    if (!read("interface.enable-animations")) return "off";
    return read("seeing.reduced-motion") === "reduce" ? "reduced" : "full";
  });
  const choose = (mode: Mode) =>
    change(
      mode === "off"
        ? { "interface.enable-animations": false }
        : {
            "interface.enable-animations": true,
            "seeing.reduced-motion": mode === "reduced" ? "reduce" : "no-preference",
          },
    );
  return (
    <Section title={t("settings-accessibility-motion")}>
      <Showcase
        picture={
          <view class="absolute inset-0 items-center justify-center">
            <Backdrop />
            {() => <Arrival mode={selected()} />}
          </view>
        }
      >
        <view class="flex-col" focusGroup accessibility={{ role: "group", label: t("settings-accessibility-motion") }}>
          {(Object.keys(modes) as Mode[]).map((mode) => {
            const active = () => selected() === mode;
            return (
              <Row
                icon={modes[mode]}
                label={t("settings-accessibility-motion-" + mode)}
                role="radio"
                checked={active}
                onClick={() => choose(mode)}
              >
                {() => active() && <Icon name="check" size={16} />}
              </Row>
            );
          })}
        </view>
      </Showcase>
    </Section>
  );
}
