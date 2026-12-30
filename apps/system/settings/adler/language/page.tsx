import { createMemo, feed, post } from "@lantharos/adler";
import {
  formats as written,
  language as spoken,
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
} from "@luft/kontur";
import { bcp47, LANGUAGES } from "@luft/i18n/locales";
import { run } from "../shared/bridge";
import { change, optionsTile, read, toggleTile } from "../shared/controls";
import { computer } from "../shared/system";
import type { Clock, Zone } from "../shared/types";
import { policy } from "../shell/visibility";
import { ClockFace } from "./clock";
import { FORMATS, formatsSample } from "./formats";
import { SetTime } from "./time";
import { city, offsetLabel, offsetMinutes } from "./wall";

const regions = new Intl.DisplayNames(spoken, { type: "region" });
const languages = new Intl.DisplayNames(spoken, { type: "language" });

function ZoneTile({ clock, zone }: { clock: Clock | null; zone: () => string }) {
  const zones = feed<Zone[] | null>("settings.zones");
  const choices = createMemo(() =>
    (zones() ?? [])
      .map(({ id, country }) => {
        const place = [city(id), country && regions.of(country)].filter(Boolean).join(", ");
        return [id, id === "UTC" ? t("settings-datetime-utc") : place] as const;
      })
      .sort(([, a], [, b]) => a.localeCompare(b)),
  );
  const detail = () => {
    const country = zones()?.find(({ id }) => id === zone())?.country;
    const offset = offsetLabel(offsetMinutes(zone(), Date.now()));
    return country ? t("settings-datetime-zone-description", { place: regions.of(country) ?? country, offset }) : offset;
  };
  const tile = { icon: "globe", label: t("settings-datetime-zone"), detail };
  return () =>
    !computer().preview && clock && policy()!.timezone === null && choices().length > 0 ? (
      <SelectTile
        {...tile}
        current={zone}
        options={choices()}
        disabled={() => read<boolean>("datetime.automatic-timezone")}
        choose={(timezone) => run("timezone", { timezone })}
      />
    ) : (
      <NavTile {...tile} value={() => city(zone())} />
    );
}

function DateAndTime({ zone, locale }: { zone: () => string; locale: () => string }) {
  const clock = feed<Clock | null>("settings.clock");
  const { preview } = computer();
  return (
    <Section title={t("settings-page-datetime")}>
      {() => {
        const state = preview ? null : clock();
        const zoned = policy()!.timezone === null;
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
            {state && zoned &&
              toggleTile("datetime.automatic-timezone", "settings-datetime-automatic-zone", "map-pin", { detail: missing })}
            {state && !state.automatic && (
              <NavTile
                icon="calendar"
                label={t("settings-datetime-set-title")}
                onClick={() => openDialog((close) => <SetTime zone={state.timezone} locale={locale()} close={close} />)}
              />
            )}
            <ZoneTile clock={clock() ?? null} zone={zone} />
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
      current={() => read<string>("interface.clock-format")}
      options={[
        ["24h", t("settings-datetime-format-24h")],
        ["12h", t("settings-datetime-format-12h")],
      ]}
      choose={(format) => change({ "interface.clock-format": format })}
      picture={(format) => (
        <view class="text-title font-semibold tabular-nums">{() => sample(format === "12h" ? "h12" : "h23")}</view>
      )}
    />
  );
}

export function LanguageAndTime() {
  const updated = feed<string>("settings.language");
  const clock = feed<Clock | null>("settings.clock");
  const zone = createMemo(() => clock()?.timezone ?? Intl.DateTimeFormat(written).resolvedOptions().timeZone);
  const selected = () =>
    policy()!.language ?? updated() ?? LANGUAGES.find(({ tag }) => tag === spoken)?.posix ?? LANGUAGES[0]!.posix;
  const region = () => read<string>("locale.region");
  const locale = createMemo(() => bcp47(region() || selected()) ?? spoken);
  const regionFormats = FORMATS.map((id) => [id, languages.of(bcp47(id)!) ?? id] as const).sort(([, a], [, b]) =>
    a.localeCompare(b),
  );
  return (
    <Sections>
      <ClockFace zone={zone} locale={locale} />
      <DateAndTime zone={zone} locale={locale} />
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
          <SelectTile
            icon="languages"
            label={t("settings-region-language")}
            detail={() => updated() && t("settings-region-language-next-sign-in")}
            current={selected}
            options={LANGUAGES.map(({ posix, name }) => [posix, name] as const)}
            disabled={() => computer().preview || !!policy()!.language}
            choose={(next) => post("settings.language", next)}
          />
          <SelectTile
            icon="case-sensitive"
            label={t("settings-region-formats")}
            detail={() =>
              region()
                ? t("settings-region-formats-next-sign-in", { sample: formatsSample(region()) })
                : formatsSample(selected())
            }
            current={region}
            options={[["", t("settings-region-formats-language")], ...regionFormats]}
            choose={(next) => change({ "locale.region": next })}
          />
        </Tiles>
      </Section>
    </Sections>
  );
}
