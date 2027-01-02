import { createMemo, createSignal, createTask, type Accessor } from "@lantharos/adler";
import {
  Button,
  Dialog,
  formats,
  NavTile,
  openDialog,
  Segmented,
  Stepper,
  t,
  type PlainMessageId,
  Problem,
} from "@lantharos/kontur";
import { setTime } from "../../commands";
import { change, read, type SettingOf } from "../../shared/settings";
import { Calendar } from "./calendar";
import { dayPeriods, toEpoch, wallTime } from "./wall";

const DAY = 1440;
export const hour12 = () => read("interface.clock-format") === "12h";
export const hourCycle = () => (hour12() ? "h12" : "h23");

interface TimeProps {
  hour: Accessor<number>;
  minute: Accessor<number>;
  set: (hour: number, minute: number) => void;
  locale: string;
}

function TimeFields({ hour, minute, set, locale }: TimeProps) {
  const half = hour12();
  const periods = dayPeriods(locale);
  const digits = (value: number) => String(value).padStart(2, "0");
  return (
    <view class="flex-wrap items-center justify-center gap-2">
      <Stepper
        label={t("settings-datetime-hour")}
        value={hour}
        onChange={(next) => set(next, minute())}
        min={0}
        max={23}
        around
        format={(value) => digits(half ? value % 12 || 12 : value)}
      />
      <Stepper
        label={t("settings-datetime-minute")}
        value={minute}
        onChange={(next) => set(hour(), next)}
        min={0}
        max={59}
        around
        format={digits}
      />
      {half && (
        <Segmented
          label={t("settings-datetime-day-period")}
          value={() => hour() >= 12}
          options={[
            [false, periods.am],
            [true, periods.pm],
          ]}
          onChange={(afternoon) => set((hour() % 12) + (afternoon ? 12 : 0), minute())}
        />
      )}
    </view>
  );
}

/** A time of day a setting keeps in hours, such as 20.5 for half past eight in the evening. */
export function timeTile(key: SettingOf<number>, id: PlainMessageId) {
  const title = t(id);
  const minutes = () => Math.round(read(key) * 60) % DAY;
  const format = createMemo(
    () =>
      new Intl.DateTimeFormat(formats(), {
        hour: hour12() ? "numeric" : "2-digit",
        minute: "2-digit",
        hourCycle: hourCycle(),
        timeZone: "UTC",
      }),
  );
  const show = () =>
    openDialog((close) => {
      const [time, set] = createSignal(minutes());
      const save = () => {
        change({ [key]: time() / 60 });
        close();
      };
      return (
        <Dialog
          title={title}
          onClose={close}
          actions={<Button primary label={t("settings-datetime-set")} onClick={save} />}
        >
          <TimeFields
            hour={() => Math.floor(time() / 60)}
            minute={() => time() % 60}
            set={(hour, minute) => set(hour * 60 + minute)}
            locale={formats()}
          />
        </Dialog>
      );
    });
  return <NavTile label={title} value={() => format().format(minutes() * 60000)} onClick={show} />;
}

export function SetTime({ zone, locale, close }: { zone: string; locale: string; close: () => void }) {
  const now = wallTime(zone, Date.now());
  const [date, setDate] = createSignal(Date.UTC(now.year, now.month - 1, now.day));
  const [time, set] = createSignal({ hour: now.hour, minute: now.minute });
  const { run, busy, error } = createTask(async () => {
    const day = new Date(date());
    await setTime(
      toEpoch(zone, {
        year: day.getUTCFullYear(),
        month: day.getUTCMonth() + 1,
        day: day.getUTCDate(),
        ...time(),
        second: wallTime(zone, Date.now()).second,
      }),
    );
    close();
  });
  return (
    <Dialog
      title={t("settings-datetime-set-title")}
      onClose={close}
      actions={<Button label={t("settings-datetime-set")} primary busy={busy} onClick={() => void run()} />}
    >
      <Calendar locale={locale} selected={date} select={setDate} />
      <TimeFields
        hour={() => time().hour}
        minute={() => time().minute}
        set={(hour, minute) => set({ hour, minute })}
        locale={locale}
      />
      <Problem text={() => error() && t("settings-datetime-set-failed")} />
    </Dialog>
  );
}
