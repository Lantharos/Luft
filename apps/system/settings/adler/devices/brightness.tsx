import { createMemo, feed } from "@lantharos/adler";
import { IconButton, Slider, t, percent } from "@luft/porcelain";
import type { Brightness } from "../../src/lib/bindings";
import { run } from "../connections/common";
import { Group, heading, row } from "../controls";
import { computer } from "../sections/shared";

interface Monitor {
  id: string;
  name: string;
  builtin: boolean;
}

export { Slider };

export function levelControl(label: string, current: () => number, apply: (value: number) => void, full = false) {
  const step = (amount: number) => apply(Math.min(1, Math.max(0, Math.round((current() + amount) * 100) / 100)));
  return (
    <view class="items-center gap-2" style={full ? { width: "100%" } : { width: 312, maxWidth: "63%" }}>
      <IconButton
        icon="minus"
        label={t("settings-datetime-decrease", { label })}
        disabled={() => current() <= 0}
        onClick={() => step(-0.05)}
      />
      <Slider label={label} current={current} apply={apply} />
      <IconButton
        icon="plus"
        label={t("settings-datetime-increase", { label })}
        disabled={() => current() >= 1}
        onClick={() => step(0.05)}
      />
      <view class="text-sm text-muted tabular-nums w-11 justify-end">{() => percent(current())}</view>
    </view>
  );
}

function message(name: string, key: string) {
  return (
    <view class="flex-col gap-1 py-2">
      <view class="font-medium text-[15px]">{name}</view>
      <view class="text-sm text-muted">{t("settings-display-brightness-" + key)}</view>
    </view>
  );
}

export function BrightnessControls({ monitors }: { monitors: Monitor[] }) {
  const data = feed<Brightness | null>("settings.brightness");
  const states = createMemo(() => monitors.map((head) => data()?.displays[head.id]?.state ?? "").join(","));
  const setup = createMemo(() => data()?.external);
  return () => {
    const reasons = states().split(",");
    const waiting = monitors.filter((head, i) => !head.builtin && !reasons[i]);
    const reason = setup();
    const help = reason && reason !== "ready" && waiting.length > 0;
    if (computer().preview || (!help && !reasons.some(Boolean))) return;
    return (
      <>
        {heading("settings-display-brightness")}
        <Group>
          {monitors.map(({ name, id: connector }, i) => {
            const state = reasons[i];
            if (!state) return;
            if (state !== "ready") return message(name, state);
            const current = () => {
              const reading = data()?.displays[connector];
              return reading?.state === "ready" ? reading.level : 0;
            };
            return row(
              name,
              levelControl(t("settings-display-brightness-label", { name }), current, (level) =>
                run("brightness", { connector, level }),
              ),
            );
          })}
          {help && message(waiting.length === 1 ? waiting[0].name : t("settings-display-brightness-external"), reason)}
        </Group>
      </>
    );
  };
}
