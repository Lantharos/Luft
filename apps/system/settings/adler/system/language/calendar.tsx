import { createSignal, type Accessor } from "@lantharos/adler";
import { colors, IconButton, t } from "@lantharos/kontur";
import { read } from "../../shared/settings";

const DAYS = Array.from({ length: 7 }, (_, i) => i);
const SUNDAY = Date.UTC(2023, 0, 1);

export function firstWeekday(locale: string) {
  const chosen = read("luft.week-start");
  if (chosen === "sunday") return 0;
  return chosen === "monday" ? 1 : new Intl.Locale(locale).getWeekInfo().firstDay % 7;
}

interface CalendarProps {
  locale: string;
  /** Midnight UTC of the day. */
  selected: Accessor<number>;
  select: (day: number) => void;
}

export function Calendar({ locale, selected, select }: CalendarProps) {
  const first = firstWeekday(locale);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const title = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const full = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" });
  const start = new Date(selected());
  const [month, show] = createSignal(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)));
  const turn = (by: number) => show((date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + by, 1)));
  const day = (value: number, number: number) => {
    const active = () => selected() === value;
    return (
      <view
        class="size-9 rounded-full items-center justify-center text-body font-medium tabular-nums"
        style={() => ({
          background: active() ? colors.accent : undefined,
          color: active() ? colors.accentText : colors.text,
          hover: active() ? undefined : { background: colors.hover },
        })}
        accessibility={() => ({ role: "radio", label: full.format(value), checked: active() })}
        onClick={() => select(value)}
      >
        {number}
      </view>
    );
  };
  return (
    <view class="flex-col gap-1">
      <view class="items-center justify-between">
        <IconButton icon="chevron-left" label={t("settings-datetime-previous-month")} onClick={() => turn(-1)} />
        <view class="font-semibold text-label">{() => title.format(month())}</view>
        <IconButton icon="chevron-right" label={t("settings-datetime-next-month")} onClick={() => turn(1)} />
      </view>
      <view>
        {DAYS.map((i) => (
          <view class="w-0 grow justify-center text-caption text-muted">
            {weekday.format(SUNDAY + (first + i) * 86400000)}
          </view>
        ))}
      </view>
      <view class="flex-col" focusGroup>
        {() => {
          const year = month().getUTCFullYear();
          const index = month().getUTCMonth();
          const lead = (month().getUTCDay() - first + 7) % 7;
          const days = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
          return Array.from({ length: 6 }, (_, week) => (
            <view class="h-9">
              {DAYS.map((i) => {
                const number = week * 7 + i + 1 - lead;
                return (
                  <view class="w-0 grow justify-center">
                    {number >= 1 && number <= days && day(Date.UTC(year, index, number), number)}
                  </view>
                );
              })}
            </view>
          ));
        }}
      </view>
    </view>
  );
}
