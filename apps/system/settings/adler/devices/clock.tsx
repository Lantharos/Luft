import { policy } from "../visibility";
import { after, createEffect, createMemo, createSignal, displaysOn, feed, onCleanup } from "@lantharos/adler";
import { colors, Icon, Button, Dialog, IconButton, Switch, t, formats, language } from "@luft/porcelain";
import type { Clock, Zone } from "../../src/lib/bindings";
import {
  city,
  dayPeriods,
  offsetLabel,
  offsetMinutes,
  toEpoch,
  wallTime,
} from "../../src/lib/panels/system/language/datetime/wall";
import { change, read, row } from "../controls";
import { close, run } from "../connections/common";
import { computer, dialog, chooseOption, jump, setDialog } from "../sections/shared";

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
      new Intl.DateTimeFormat(formats, {
        hour: hour12() ? "numeric" : "2-digit",
        minute: "2-digit",
        hourCycle: hour12() ? "h12" : "h23",
        timeZone: "UTC",
      }),
  );
  const show = () => {
    const minutes = current();
    const parts = timeFields({ hour: Math.floor(minutes / 60), minute: minutes % 60 }, formats);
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

export function ticker() {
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

export function ClockSettings({ locale, now }: { locale: () => string; now: () => number }) {
  const clock = feed<Clock | null>("settings.clock"),
    zones = feed<Zone[] | null>("settings.zones");
  const zone = createMemo(() => clock()?.timezone ?? Intl.DateTimeFormat(formats).resolvedOptions().timeZone);

  const date = createMemo(() => new Intl.DateTimeFormat(locale(), { dateStyle: "full", timeZone: zone() }));
  const time = createMemo(
    () =>
      new Intl.DateTimeFormat(locale(), {
        timeStyle: read("interface.clock-show-seconds") ? "medium" : "short",
        hourCycle: hour12() ? "h12" : "h23",
        timeZone: zone(),
      }),
  );
  const managed = policy()!.timezone !== null;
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
  const hands = createMemo(() => wallTime(zone(), minute()));
  const [wide, resize] = createSignal(false);
  const hand = (angle: () => number, length: number, width: number) => (
    <view class="absolute inset-0 flex-col items-center" style={() => ({ rotate: angle() })}>
      <view class="rounded-full bg-text" style={{ width, height: length + 3, margin: [43 - length, 0, 0, 0] }} />
    </view>
  );
  const automatic = () => read<boolean>("datetime.automatic-timezone");
  const chooseZone = () =>
    chooseOption(t("settings-datetime-zone"), choices(), zone, (timezone) => run("timezone", { timezone }));
  const place = createMemo(() => {
    const country = zones()?.find((entry) => entry.id === zone())?.country;
    const offset = offsetLabel(offsetMinutes(zone(), minute()));
    return country ? t("settings-datetime-zone-description", { place: names.of(country) ?? country, offset }) : offset;
  });
  const editable = () => !computer().preview && clock() && !managed && !automatic() && choices().length > 0;
  return (
    <view class="gap-3 flex-wrap" onLayout={(w) => resize(w >= 620)}>
      <view class="items-center gap-6 px-6 py-[22px] bg-raised rounded-[22px] w-0" style={{ grow: 2, minWidth: 278 }}>
        {() =>
          wide() && (
            <view class="relative size-[86px] rounded-full bg-surface shrink-0 items-center justify-center">
              {Array.from({ length: 12 }, (_, i) => (
                <view class="absolute inset-0 flex-col items-center" style={{ rotate: 30 * i }}>
                  <view
                    class="w-[2px] h-[5px] mt-1 rounded-full"
                    style={{ background: i % 3 === 0 ? colors.text : colors.muted }}
                  />
                </view>
              ))}
              {hand(() => hands().hour * 30 + hands().minute / 2, 21, 4)}
              {hand(() => hands().minute * 6, 31, 3)}
              <view class="size-2 rounded-full" style={{ background: colors.accent }} />
            </view>
          )
        }
        <view class="flex-col grow min-w-0 gap-1">
          <view class="font-semibold tabular-nums truncate" style={() => ({ fontSize: wide() && !hour12() ? 44 : 32 })}>
            {() => time().format(now())}
          </view>
          <view class="text-sm text-muted truncate">{() => date().format(minute())}</view>
          {() => {
            const data = clock();
            if (!data || computer().preview) return;
            const label = t("settings-datetime-automatic");
            return (
              <view class="gap-3 mt-3 items-center flex-wrap">
                {data.canAutomatic && (
                  <>
                    <Switch label={label} checked={data.automatic} onChange={(enabled) => run("automatic", { enabled })} />
                    <view class="text-[13px]">{label}</view>
                  </>
                )}
                {!data.automatic && (
                  <Button label={t("settings-datetime-set-title")} onClick={() => editTime(data.timezone, locale())} />
                )}
              </view>
            );
          }}
        </view>
      </view>
      <view class="w-0 grow flex-col gap-2.5 p-4 rounded-[20px] bg-raised" style={{ minWidth: 208 }}>
        <view class="items-center gap-2 text-sm">
          <Icon name="globe" size={16} color={colors.muted} />
          {t("settings-datetime-zone")}
        </view>
        <view class="grow gap-1 flex-col justify-center">
          {() =>
            editable() ? (
              jump(city(zone()), chooseZone)
            ) : (
              <view class="text-xl font-semibold truncate">{() => city(zone())}</view>
            )
          }
          <view class="text-[13px] text-muted">{place}</view>
        </view>
        {() =>
          clock() &&
          !managed &&
          !computer().preview && (
            <view class="gap-2 items-center">
              <Switch
                label={t("settings-datetime-automatic-zone")}
                checked={automatic}
                onChange={(enabled) => change({ "datetime.automatic-timezone": enabled })}
              />
              <view class="grow min-w-0 text-[13px]">
                {() =>
                  t(
                    automatic() && !read("location.enabled")
                      ? "settings-datetime-automatic-zone-location-off"
                      : "settings-datetime-follow-location",
                  )
                }
              </view>
            </view>
          )
        }
      </view>
    </view>
  );
}
