import { createMemo, feed, post } from "@lantharos/adler";
import {
  Group,
  language as spoken,
  formats as written,
  LinkRow,
  openDialog,
  Section,
  Sections,
  SelectRow,
  SwitchRow,
  t,
  ValueRow,
} from "@luft/kontur";
import { bcp47, LANGUAGES } from "@luft/i18n/locales";
import { run } from "../shared/bridge";
import { change, options, read, select, toggle } from "../shared/controls";
import { computer } from "../shared/system";
import type { Clock, Zone } from "../shared/types";
import { policy } from "../shell/visibility";
import { ClockFace } from "./clock";
import { FORMATS, formatsSample } from "./formats";
import { SetTime } from "./time";
import { city, offsetLabel, offsetMinutes } from "./wall";

const regions = new Intl.DisplayNames(spoken, { type: "region" });
const languages = new Intl.DisplayNames(spoken, { type: "language" });

function ZoneRow({ clock, zone }: { clock: Clock | null; zone: () => string }) {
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
  const label = t("settings-datetime-zone");
  return () =>
    !computer().preview && clock && policy()!.timezone === null && choices().length > 0 ? (
      <SelectRow
        label={label}
        detail={detail}
        current={zone}
        options={choices()}
        disabled={() => read<boolean>("datetime.automatic-timezone")}
        choose={(timezone) => run("timezone", { timezone })}
      />
    ) : (
      <ValueRow label={label} detail={detail} value={() => city(zone())} />
    );
}

function DateAndTime({ zone, locale }: { zone: () => string; locale: () => string }) {
  const clock = feed<Clock | null>("settings.clock");
  const { preview } = computer();
  return (
    <Section title={t("settings-page-datetime")}>
      <Group>
        {() => {
          const state = clock();
          if (!state || preview) return;
          return (
            <>
              {state.canAutomatic && (
                <SwitchRow
                  label={t("settings-datetime-automatic")}
                  checked={() => state.automatic}
                  onChange={(enabled) => run("automatic", { enabled })}
                />
              )}
              {!state.automatic && (
                <LinkRow
                  label={t("settings-datetime-set-title")}
                  onClick={() => openDialog((close) => <SetTime zone={state.timezone} locale={locale()} close={close} />)}
                />
              )}
              {policy()!.timezone === null &&
                toggle("datetime.automatic-timezone", "settings-datetime-automatic-zone", {
                  detail: () =>
                    read<boolean>("datetime.automatic-timezone") &&
                    !read<boolean>("location.enabled") &&
                    t("settings-datetime-automatic-zone-location-off"),
                })}
            </>
          );
        }}
        {() => <ZoneRow clock={clock() ?? null} zone={zone} />}
      </Group>
    </Section>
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
        <Group>
          {options("interface.clock-format", "settings-datetime-time-format", [
            ["24h", "settings-datetime-format-24h"],
            ["12h", "settings-datetime-format-12h"],
          ])}
          {toggle("interface.clock-show-seconds", "settings-datetime-seconds")}
          {toggle("interface.clock-show-weekday", "settings-datetime-weekday")}
          {select("luft.week-start", "settings-datetime-week-start", ["automatic", "monday", "sunday"])}
        </Group>
      </Section>
      <Section title={t("settings-page-region")}>
        <Group>
          <SelectRow
            label={t("settings-region-language")}
            detail={() => updated() && t("settings-region-language-next-sign-in")}
            current={selected}
            options={LANGUAGES.map(({ posix, name }) => [posix, name] as const)}
            disabled={() => computer().preview || !!policy()!.language}
            choose={(next) => post("settings.language", next)}
          />
          <SelectRow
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
        </Group>
      </Section>
    </Sections>
  );
}
