import { createMemo } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { colors, Icon, NavTile, percent, SliderTile, Section, t, Tiles } from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { computer } from "../../shared/system";
import type { Brightness as State } from "./types";
import type { Display } from "./model";

export function Brightness({ displays }: { displays: Display[] }) {
  const data = feed<State | null>("settings.brightness");
  const states = createMemo(() => displays.map(({ id }) => data()?.displays[id]?.state ?? "").join(","));
  const setup = createMemo(() => data()?.external);
  const problem = (name: string, key: string) => (
    <NavTile icon="sun" label={name} value={t("settings-display-brightness-" + key)} />
  );
  return () => {
    const reasons = states().split(",");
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
              const reading = data()?.displays[id];
              return reading?.state === "ready" ? reading.level : 0;
            };
            return (
              <SliderTile
                before={<Icon name="sun" size={17} color={colors.muted} />}
                label={name}
                value={level}
                onChange={(next) => run("brightness", { connector: id, level: next })}
                format={percent}
              />
            );
            }),
            help && problem(waiting.length === 1 ? waiting[0]!.name : t("settings-display-brightness-external"), reason),
          ]}
        </Tiles>
      </Section>
    );
  };
}
