import { createMemo } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import {
  formats as written,
  language as spoken,
  localized,
  NavTile,
  openDialog,
  PictureTile,
  Section,
  Sections,
  SelectTile,
  Spread,
  t,
  Tiles,
  ToggleTile,
} from "@lantharos/kontur";
import { bcp47, LANGUAGES } from "@luft/i18n/locales";
import { run } from "../../shared/bridge";
import { change, optionsTile, read, toggleTile } from "../../shared/controls";
import { ManagedTile } from "../../shared/managed";
import { computer } from "../../shared/system";
import type { Clock, Zone } from "./types";
import { policy } from "../../shell/visibility";
import { ClockFace, ticker } from "./clock";
import { FORMATS, formatsSample } from "./formats";
import { hour12, hourCycle, SetTime } from "./time";
import { city, offsetLabel, offsetMinutes } from "./wall";

const regions = localized((_, language) => new Intl.DisplayNames(language, { type: "region" }));
const languages = localized((_, language) => new Intl.DisplayNames(language, { type: "language" }));

interface ZoneProps {
  clock: Clock | null;
  zone: () => string;
  minute: () => number;
}

function ZoneTile({ clock, zone, minute }: ZoneProps) {
  const zones = feed<Zone[] | null>("settings.zones");
  const choices = createMemo(() =>
    (zones() ?? [])
      .map(({ id, country }) => {
        const place = [city(id), country && regions().of(country)].filter(Boolean).join(", ");
        return [id, id === "UTC" ? t("settings-datetime-utc") : place] as const;
      })
      .sort(([, a], [, b]) => a.localeCompare(b)),
  );
  const time = createMemo(
    () =>
      new Intl.DateTimeFormat(written(), {
        hour: hour12() ? "numeric" : "2-digit",
        minute: "2-digit",
        hourCycle: hourCycle(),
        timeZone: "UTC",
      }),
  );
  const offset = (id: string) => offsetMinutes(id, minute());
  const detail = () => {
    const country = zones()?.find(({ id }) => id === zone())?.country;
    const label = offsetLabel(offset(zone()));
    return country
      ? t("settings-datetime-zone-description", { place: regions().of(country) ?? country, offset: label })
      : label;
  };
  const tile = { icon: "globe" as const, label: t("settings-datetime-zone") };
  return () => {
    if (policy()!.region["time-zone"] !== null) return <ManagedTile {...tile} value={() => city(zone())} />;
    return !computer().preview && clock && choices().length > 0 ? (
      <SelectTile
        {...tile}
        detail={() => offsetLabel(offset(zone()))}
        value={zone}
        options={choices()}
        disabled={() => read<boolean>("datetime.automatic-timezone")}
        onChange={(timezone) => run("timezone", { timezone })}
        terms={(id) => id.replaceAll("_", " ") + " " + offsetLabel(offset(id))}
        trailing={(id) => (
          <view class="shrink-0 gap-3 text-body text-muted tabular-nums">
            {() => offsetLabel(offset(id))}
            {() => time().format(minute() + offset(id) * 60000)}
          </view>
        )}
      />
    ) : (
      <NavTile {...tile} detail={detail} value={() => city(zone())} />
    );
  };
}

function DateAndTime({ zone, minute, locale }: { zone: () => string; minute: () => number; locale: () => string }) {
  const clock = feed<Clock | null>("settings.clock");
  const { preview } = computer();
  return (
    <Section title={t("settings-page-datetime")}>
      {() => {
        const state = preview ? null : clock();
        const managed = policy()!.region["time-zone"] !== null;
        const missing = () =>
          read<boolean>("datetime.automatic-timezone") &&
          !read<boolean>("location.enabled") &&
          t("settings-datetime-automatic-zone-location-off");
        return (
          <Tiles fill>
            {state?.canAutomatic && (
              <ToggleTile
                icon="clock"
                label={t("settings-datetime-automatic")}
                checked={() => state.automatic}
                onChange={(enabled) => run("automatic", { enabled })}
              />
            )}
            {state &&
              toggleTile("datetime.automatic-timezone", "settings-datetime-automatic-zone", "map-pin", {
                detail: missing,
                managed,
              })}
            {state && !state.automatic && (
              <NavTile
                icon="calendar"
                label={t("settings-datetime-set-title")}
                onClick={() => openDialog((close) => <SetTime zone={state.timezone} locale={locale()} close={close} />)}
              />
            )}
            <ZoneTile clock={clock() ?? null} zone={zone} minute={minute} />
          </Tiles>
        );
      }}
    </Section>
  );
}

const AFTERNOON = Date.UTC(2023, 0, 1, 13, 24);

function TimeFormat({ locale }: { locale: () => string }) {
  const sample = (hourCycle: "h12" | "h23") =>
    new Intl.DateTimeFormat(locale(), { timeStyle: "short", hourCycle, timeZone: "UTC" }).format(AFTERNOON);
  return (
    <PictureTile
      label={t("settings-datetime-time-format")}
      value={() => read<string>("interface.clock-format")}
      options={[
        ["24h", t("settings-datetime-format-24h")],
        ["12h", t("settings-datetime-format-12h")],
      ]}
      onChange={(format) => change({ "interface.clock-format": format })}
      picture={(format) => (
        <view class="text-title font-semibold tabular-nums">{() => sample(format === "12h" ? "h12" : "h23")}</view>
      )}
    />
  );
}

function Language({ selected, updated }: { selected: () => string; updated: () => string | undefined }) {
  const label = t("settings-region-language");
  const nameOf = (posix: string) => LANGUAGES.find((language) => language.posix === posix)?.name ?? posix;
  return () =>
    policy()!.region.language !== null ? (
      <ManagedTile icon="languages" label={label} value={() => nameOf(selected())} />
    ) : (
      <SelectTile
        icon="languages"
        label={label}
        detail={() => updated() && t("settings-region-language-next-sign-in")}
        value={selected}
        options={LANGUAGES.map(({ posix, name }) => [posix, name] as const)}
        disabled={computer().preview}
        onChange={(next) => post("settings.language", next)}
      />
    );
}

export function LanguageAndTime() {
  const updated = feed<string>("settings.language");
  const clock = feed<Clock | null>("settings.clock");
  const zone = createMemo(() => clock()?.timezone ?? Intl.DateTimeFormat(written()).resolvedOptions().timeZone);
  const selected = () =>
    policy()!.region.language ??
    updated() ??
    LANGUAGES.find(({ tag }) => tag === spoken())?.posix ??
    LANGUAGES[0]!.posix;
  const region = () => read<string>("locale.region");
  const locale = createMemo(() => bcp47(region() || selected()) ?? spoken());
  const now = ticker();
  const minute = createMemo(() => Math.floor(now() / 60000) * 60000);
  const regionFormats = FORMATS.map((id) => [id, languages().of(bcp47(id)!) ?? id] as const).sort(([, a], [, b]) =>
    a.localeCompare(b),
  );
  return (
    <Sections>
      <ClockFace now={now} minute={minute} zone={zone} locale={locale} />
      <DateAndTime zone={zone} minute={minute} locale={locale} />
      <Section title={t("settings-datetime-clock")}>
        <Spread>
          <TimeFormat locale={locale} />
          {toggleTile("interface.clock-show-seconds", "settings-datetime-seconds", "hourglass")}
          {toggleTile("interface.clock-show-weekday", "settings-datetime-weekday", "calendar")}
          {optionsTile("luft.week-start", "settings-datetime-week-start", "calendar", [
            ["automatic", "settings-datetime-week-start-automatic"],
            ["monday", "settings-datetime-week-start-monday"],
            ["sunday", "settings-datetime-week-start-sunday"],
          ])}
        </Spread>
      </Section>
      <Section title={t("settings-page-region")}>
        <Tiles>
          <Language selected={selected} updated={updated} />
          <SelectTile
            icon="case-sensitive"
            label={t("settings-region-formats")}
            detail={() =>
              region()
                ? t("settings-region-formats-next-sign-in", { sample: formatsSample(region()) })
                : formatsSample(selected())
            }
            value={region}
            options={[["", t("settings-region-formats-language")], ...regionFormats]}
            onChange={(next) => change({ "locale.region": next })}
          />
        </Tiles>
      </Section>
    </Sections>
  );
}
