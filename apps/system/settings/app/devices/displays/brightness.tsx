import { createMemo } from "@lantharos/adler";
import { colors, Icon, NavTile, percent, SliderTile, Section, t, Tiles } from "@lantharos/kontur";
import {
  brightness,
  computer,
  setBrightness,
  type BrightnessControl,
  type Display,
  type ExternalBrightness,
} from "../../commands";

export function Brightness({ displays }: { displays: Display[] }) {
  const states = createMemo(() => displays.map(({ id }) => brightness()?.displays[id]?.state ?? "").join(","));
  const setup = createMemo(() => brightness()?.external);
  const problem = (name: string, key: Exclude<BrightnessControl["state"] | ExternalBrightness, "ready">) => (
    <NavTile icon="sun" label={name} value={t(`settings-display-brightness-${key}`)} />
  );
  return () => {
    const reasons = states().split(",") as (BrightnessControl["state"] | "")[];
    const waiting = displays.filter((head, i) => !head.builtin && !reasons[i]);
    const reason = setup();
    const help = reason && reason !== "ready" && waiting.length > 0;
    if (computer().preview || (!help && !reasons.some(Boolean))) return;
    return (
      <Section title={t("settings-display-brightness")}>
        <Tiles fill>
          {[
            ...displays.map(({ name, id }, i) => {
              const state = reasons[i];
              if (!state) return;
              if (state !== "ready") return problem(name, state);
              const level = () => {
                const reading = brightness()?.displays[id];
                return reading?.state === "ready" ? reading.level : 0;
              };
              return (
                <SliderTile
                  before={<Icon name="sun" size={17} color={colors.muted} />}
                  label={name}
                  value={level}
                  onChange={(next) => void setBrightness(id, next)}
                  format={percent}
                />
              );
            }),
            help &&
              problem(waiting.length === 1 ? waiting[0]!.name : t("settings-display-brightness-external"), reason),
          ]}
        </Tiles>
      </Section>
    );
  };
}
