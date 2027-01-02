import { createMemo } from "@lantharos/adler";
import { AppIcon, colors, FigureTile, Icon, percentPoints, Section, t, Tiles, type IconName } from "@lantharos/kontur";
import { percent, rate, size, temperature } from "../format.ts";
import { byId, latest, ticks, waits } from "../monitor/monitor.ts";
import type { DriveInfo, DriveSample, Tick, Wait } from "../monitor/types.ts";
import { Hero } from "./parts/hero.tsx";
import { Reading } from "./parts/reading.tsx";
import { Shares } from "./parts/shares.tsx";
import type { Resource } from "./resource.ts";

const RECENT = 10_000;
const icons: Partial<Record<DriveInfo["kind"], IconName>> = {
  usb: "usb",
  optical: "disc-3",
  loop: "file-box",
  encrypted: "lock",
};

function Waiting({ name, icon, share }: Wait) {
  return (
    <view class="grow items-center gap-3 rounded-group bg-raised px-3.5 py-2.5">
      <AppIcon src={icon} size={30} />
      <view class="grow min-w-0 text-body font-medium truncate">{name}</view>
      <view class="text-body text-muted tabular-nums">{percentPoints(share)}</view>
    </view>
  );
}

function Page({ info }: { info: DriveInfo }) {
  const of = (pick: (sample: DriveSample) => number | null) => (tick: Tick) => {
    const sample = byId(tick.drives, info.id);
    return sample && pick(sample);
  };
  const now = () => byId(latest()?.drives, info.id);
  const crammed = () =>
    ticks().some(({ time, drives }) => time > latest()!.time - RECENT && byId(drives, info.id)?.space?.metadataFull);
  const whole = createMemo(() => now()?.space?.size);
  const measured = createMemo(() => now()?.temperature != null);
  const used = () => now()?.space?.used ?? 0;
  const shares = [
    { label: t("barometer-drive-used"), amount: used, text: () => size(used()), strength: 1 },
    {
      label: t("barometer-free"),
      amount: () => (whole() ?? 0) - used(),
      text: () => size((whole() ?? 0) - used()),
    },
  ];
  return (
    <view class="flex-col gap-7">
      <view class="flex-col gap-2">
        <Hero
          label={t("barometer-drive-speed")}
          name={`${t(`barometer-drive-kind-${info.kind}`)} · ${size(info.size)}`}
          figures={[
            { value: () => rate(now()?.read ?? 0), label: t("barometer-column-read"), color: colors.accent },
            { value: () => rate(now()?.write ?? 0), label: t("barometer-column-write"), color: colors.muted },
          ]}
          lines={[{ value: of(({ read }) => read) }, { value: of(({ write }) => write), color: colors.muted }]}
          floor={1e6}
        />
        {() =>
          crammed() && (
            <view class="items-center gap-3 rounded-group bg-raised px-4 py-3">
              <Icon name="triangle-alert" size={18} color={colors.warning} />
              <view class="grow min-w-0 text-body">{t("barometer-drive-metadata-full")}</view>
            </view>
          )
        }
        <Tiles>
          <Reading
            label={t("barometer-drive-busy")}
            value={() => percent(now()?.busy)}
            lines={[{ value: of(({ busy }) => busy) }]}
            most={100}
          />
          <Reading
            label={t("barometer-drive-waiting")}
            value={() => percent(latest()?.waiting)}
            lines={[{ value: ({ waiting }) => waiting }]}
            most={100}
          />
        </Tiles>
        {() => whole() && <Shares label={t("barometer-drive-space")} note={size(whole()!)} shares={shares} />}
        {() => (
          <Tiles columns={3} narrowest={150} fill>
            <FigureTile
              icon="book-open"
              label={t("barometer-column-read-total")}
              value={() => size(now()?.readTotal ?? 0)}
              detail={t("barometer-since-startup")}
            />
            <FigureTile
              icon="pencil"
              label={t("barometer-column-write-total")}
              value={() => size(now()?.writeTotal ?? 0)}
              detail={t("barometer-since-startup")}
            />
            {measured() && (
              <FigureTile
                icon="thermometer"
                label={t("barometer-temperature")}
                value={() => temperature(now()?.temperature)}
              />
            )}
          </Tiles>
        )}
      </view>
      {() =>
        waits().length > 0 && (
          <Section title={t("barometer-drive-waiting-apps")}>
            <Tiles>
              {waits().map((wait) => (
                <Waiting {...wait} />
              ))}
            </Tiles>
          </Section>
        )
      }
    </view>
  );
}

export const drive = (info: DriveInfo): Resource => ({
  id: info.id,
  title: info.model ?? info.name,
  icon: icons[info.kind] ?? "hard-drive",
  summary: ({ drives }) => percent(byId(drives, info.id)?.busy),
  history: { lines: [{ value: ({ drives }) => byId(drives, info.id)?.busy }], most: 100 },
  page: () => <Page info={info} />,
  facts: () => {
    const now = byId(latest()?.drives, info.id);
    return [
      [t("barometer-model"), info.model],
      [t("barometer-drive-kind"), t(`barometer-drive-kind-${info.kind}`)],
      [t("barometer-drive-device"), `/dev/${info.name}`],
      [t("barometer-drive-capacity"), size(info.size)],
      [t("barometer-drive-mounted"), now?.space?.mounts.join(", ")],
      [t("barometer-drive-removable"), info.removable && t("barometer-yes")],
      [t("barometer-drive-read-only"), info.readOnly && t("barometer-yes")],
    ];
  },
});
