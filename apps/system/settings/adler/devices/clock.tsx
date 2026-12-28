import { after, createEffect, createMemo, createSignal, displaysOn, feed, onCleanup } from "@lantharos/adler";
import { colors, Button, Dialog, IconButton, language, Switch, t } from "@luft/porcelain";
import type { Clock, Zone } from "../../src/lib/bindings";
import {
  city,
  dayPeriods,
  offsetLabel,
  offsetMinutes,
  toEpoch,
  wallTime,
} from "../../src/lib/panels/system/language/datetime/wall";
import { change, read, row, toggle } from "../controls";
import { close, run } from "../connections/common";
import { computer, dialog, Feature, info, jump, picker, setDialog } from "../sections/shared";

const hour12 = () => read("interface.clock-format") === "12h";

function calendar(locale: string, initial: Date, choose: (date: Date) => void) {
  const week = read("luft.week-start");
  const start = week === "sunday" ? 0 : week === "monday" ? 1 : new Intl.Locale(locale).getWeekInfo().firstDay % 7;
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const title = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const full = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" });
  const [selected, select] = createSignal(initial.getTime());
  const [shown, show] = createSignal(new Date(Date.UTC(initial.getUTCFullYear(), initial.getUTCMonth(), 1)));
  const move = (amount: number) => show((date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1)));
  const cells = (make: (i: number) => ReturnType<typeof row>) => Array.from({ length: 7 }, (_, i) => make(i));
  return (
    <view class="flex-col gap-1">
      <view class="items-center justify-between">
        <IconButton icon="chevron-left" label={t("settings-datetime-previous-month")} onClick={() => move(-1)} />
        <view class="font-semibold text-[15px]">{() => title.format(shown())}</view>
        <IconButton icon="chevron-right" label={t("settings-datetime-next-month")} onClick={() => move(1)} />
      </view>
      <view>
        {cells((i) => (
          <view class="w-0 grow text-sm text-muted text-center">{weekday.format(Date.UTC(2023, 0, 1 + start + i))}</view>
        ))}
      </view>
      {() => {
        const month = shown(),
          year = month.getUTCFullYear(),
          index = month.getUTCMonth();
        const lead = (month.getUTCDay() - start + 7) % 7,
          days = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
        return Array.from({ length: Math.ceil((lead + days) / 7) }, (_, line) => (
          <view>
            {cells((i) => {
              const day = line * 7 + i + 1 - lead;
              if (day < 1 || day > days) return <view class="w-0 grow" />;
              const value = Date.UTC(year, index, day),
                active = () => selected() === value;
              return (
                <view class="w-0 grow items-center justify-center">
                  <view
                    class="size-9 rounded-full items-center justify-center text-sm font-medium tabular-nums"
                    style={() => ({
                      background: active() ? colors.accent : "#00000000",
                      color: active() ? colors.surface : colors.text,
                      hover: active() ? undefined : { background: colors.hover },
                    })}
                    accessibility={() => ({ role: "button", label: full.format(value), checked: active() })}
                    onClick={() => {
                      select(value);
                      choose(new Date(value));
                    }}
                  >
                    {day}
                  </view>
                </view>
              );
            })}
          </view>
        ));
      }}
    </view>
  );
}

function timePart(id: string, value: () => number, set: (n: number) => void, min: number, max: number) {
  const label = t(id),
    adjust = (amount: number) => set(min + ((value() - min + amount + max - min + 1) % (max - min + 1)));
  return (
    <view class="items-center rounded-xl bg-recess p-0.5">
      <IconButton icon="minus" label={t("settings-datetime-decrease", { label })} onClick={() => adjust(-1)} />
      <view class="w-9 font-semibold text-[20px] tabular-nums text-center">{() => String(value()).padStart(2, "0")}</view>
      <IconButton icon="plus" label={t("settings-datetime-increase", { label })} onClick={() => adjust(1)} />
    </view>
  );
}

function timeFields(time: { hour: number; minute: number }, locale: string) {
  const [hour, setHour] = createSignal(time.hour),
    [minute, setMinute] = createSignal(time.minute);
  const half = hour12(),
    periods = dayPeriods(locale);
  return {
    value: () => ({ hour: hour(), minute: minute() }),
    render: () => (
      <view class="gap-2 justify-center items-center">
        {timePart(
          "settings-datetime-hour",
          () => (half ? hour() % 12 || 12 : hour()),
          (h) => setHour(half ? (h % 12) + (hour() >= 12 ? 12 : 0) : h),
          half ? 1 : 0,
          half ? 12 : 23,
        )}
        <view class="text-xl font-semibold text-muted">:</view>
        {timePart("settings-datetime-minute", minute, setMinute, 0, 59)}
        {half && (
          <view
            class="px-3 h-10 items-center rounded-xl bg-recess hover:bg-hover"
            accessibility={{ role: "button", label: t("settings-datetime-day-period") }}
            onClick={() => setHour((h) => (h + 12) % 24)}
          >
            {() => (hour() >= 12 ? periods.pm : periods.am)}
          </view>
        )}
      </view>
    ),
  };
}

export function schedule(key: string, id: string) {
  const current = () => Math.round(read<number>(key) * 60) % 1440;
  const title = t(id);
  const format = createMemo(
    () =>
      new Intl.DateTimeFormat(language, {
        hour: hour12() ? "numeric" : "2-digit",
        minute: "2-digit",
        hourCycle: hour12() ? "h12" : "h23",
        timeZone: "UTC",
      }),
  );
  const show = () => {
    const minutes = current();
    const parts = timeFields({ hour: Math.floor(minutes / 60), minute: minutes % 60 }, language);
    const save = () => {
      const { hour, minute } = parts.value();
      change({ [key]: hour + minute / 60 });
      close();
    };
    setDialog(() => () => (
      <Dialog title={title} onClose={close} actions={<Button primary label={t("settings-datetime-set")} onClick={save} />}>
        {parts.render()}
      </Dialog>
    ));
  };
  return jump(title, show, () => format().format(current() * 60000));
}

function editTime(zone: string, locale: string) {
  const time = wallTime(zone, Date.now());
  const parts = timeFields(time, locale);
  const [busy, setBusy] = createSignal(false),
    [error, setError] = createSignal(false);

  const save = () => {
    const owner = dialog();
    const second = wallTime(zone, Date.now()).second;
    const usec = toEpoch(zone, { ...time, ...parts.value(), second }) * 1000;
    setBusy(true);
    setError(false);
    run(
      "time",
      { usec },
      () => {
        if (dialog() === owner) close();
      },
      () => setBusy(false),
      () => setError(true),
    );
  };
  setDialog(() => () => (
    <Dialog
      title={t("settings-datetime-set-title")}
      onClose={close}
      actions={<Button label={t("settings-datetime-set")} primary busy={busy} onClick={save} />}
    >
      {calendar(locale, new Date(Date.UTC(time.year, time.month - 1, time.day)), (date) => {
        time.year = date.getUTCFullYear();
        time.month = date.getUTCMonth() + 1;
        time.day = date.getUTCDate();
      })}
      {parts.render()}
      {() => error() && <view class="text-muted text-sm">{t("settings-datetime-set-failed")}</view>}
    </Dialog>
  ));
}

function ticker() {
  const [now, setNow] = createSignal(Date.now());
  createEffect(() => {
    if (!displaysOn()) return;
    const step = read("interface.clock-show-seconds") ? 1000 : 60000;
    let stop: () => void;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      stop = after(step - (time % step), tick);
    };
    tick();
    onCleanup(() => stop());
  });
  return now;
}

export function ClockSettings({ locale }: { locale: () => string }) {
  const clock = feed<Clock | null>("settings.clock"),
    zones = feed<Zone[] | null>("settings.zones");
  const zone = createMemo(() => clock()?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const now = ticker();
  const date = createMemo(() => new Intl.DateTimeFormat(locale(), { dateStyle: "full", timeZone: zone() }));
  const time = createMemo(
    () =>
      new Intl.DateTimeFormat(locale(), {
        timeStyle: read("interface.clock-show-seconds") ? "medium" : "short",
        hourCycle: hour12() ? "h12" : "h23",
        timeZone: zone(),
      }),
  );
  const managed = computer().timezone !== null;
  const names = new Intl.DisplayNames(language, { type: "region" });
  const choices = createMemo(() =>
    (zones() ?? [])
      .map(({ id, country }) => ({
        id,
        label: id === "UTC" ? t("settings-datetime-utc") : [city(id), country && names.of(country)].filter(Boolean).join(", "),
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );
  const minute = createMemo(() => Math.floor(now() / 60000) * 60000);
  const place = createMemo(() => [city(zone()), offsetLabel(offsetMinutes(zone(), minute()))].join(" · "));
  return (
    <>
      <Feature title={() => time().format(now())} description={() => date().format(minute())} icon="clock">
        <view class="text-sm text-muted truncate" style={{ maxWidth: "43%" }}>
          {place}
        </view>
      </Feature>
      {() => {
        const data = clock();
        if (!data || computer().preview) return;
        const automatic = read("datetime.automatic-timezone");
        const label = t("settings-datetime-automatic");
        return (
          <>
            {data.canAutomatic &&
              row(
                label,
                <Switch label={label} checked={data.automatic} onChange={(enabled) => run("automatic", { enabled })} />,
              )}
            {!data.automatic && jump(t("settings-datetime-set-title"), () => editTime(data.timezone, locale()))}
            {!managed && toggle("datetime.automatic-timezone", "settings-datetime-automatic-zone")}
            {automatic && !read("location.enabled") && (
              <view class="text-sm text-muted mb-2">{t("settings-datetime-automatic-zone-location-off")}</view>
            )}
            {managed || automatic || !choices().length
              ? info("settings-datetime-zone", city(data.timezone))
              : picker(t("settings-datetime-zone"), choices(), zone, (timezone) => run("timezone", { timezone }))}
          </>
        );
      }}
    </>
  );
}
