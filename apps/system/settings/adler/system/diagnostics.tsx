import { createSignal } from "@lantharos/adler";
import {
  Button,
  bytes,
  closeDialogs,
  Dialog,
  formats,
  Group,
  NavTile,
  Row,
  Section,
  t,
  Tiles,
  ValueRow,
} from "@luft/kontur";
import type { OtherSystem } from "../shared/types";
import { about, systemName } from "./about";
import { confirm, perform, step, task } from "./action";

interface Protection {
  name: string;
  fix: string;
}

interface Hardware {
  level: number;
  highest: number;
  missing: Protection[];
  runtime: Protection[];
}

function protections(title: string, items: Protection[]) {
  if (!items.length) return null;
  return (
    <Section title={t(title)}>
      <Group>
        {items.map(({ name, fix }) => (
          <Row label={name} detail={t("settings-security-hardware-fix-" + fix, { count: 1 })} />
        ))}
      </Group>
    </Section>
  );
}

function showHardware(data: Hardware | null) {
  step(() => (
    <Dialog size="medium" title={t("settings-security-hardware")} onClose={closeDialogs}>
      {data ? (
        <>
          <view class="text-body">
            {t("settings-security-hardware-description", {
              summary: t("settings-security-hardware-level-" + data.level),
              level: data.level,
              highest: data.highest,
            })}
          </view>
          {data.level === data.highest && (
            <view class="text-body text-muted">{t("settings-security-hardware-highest")}</view>
          )}
          {protections("settings-security-hardware-next", data.missing)}
          {protections("settings-security-hardware-inactive", data.runtime)}
        </>
      ) : (
        <view class="text-body text-muted">{t("settings-protection-unavailable")}</view>
      )}
    </Dialog>
  ));
}

function showSystems(items: OtherSystem[]) {
  step(() => {
    const [measured, setMeasured] = createSignal<number | undefined>(undefined);
    const job = task();
    if (items.some(({ size }) => size === null)) job.run<number>({ action: "measureSystem" }, setMeasured);
    const describe = ({ size, kind }: OtherSystem) => {
      const value = size ?? measured();
      if (value === undefined) return t("settings-about-old-system-unmeasured");
      const id = kind === "old-system" || kind === "earlier-luft" ? kind : "other-system";
      return t("settings-about-" + id, { size: bytes(value) });
    };
    return (
      <Dialog title={t("settings-other-systems")} size="medium" onClose={closeDialogs}>
        {items.length ? (
          <Group>
            {items.map((item) => (
              <Row label={item.name} detail={() => describe(item)}>
                <Button
                  label={t("settings-about-remove")}
                  onClick={() =>
                    perform("settings-about-manage-drives", { action: "removeSystem", id: item.id, token: null })
                  }
                />
              </Row>
            ))}
          </Group>
        ) : (
          <view class="text-body text-muted">{t("settings-no-systems")}</view>
        )}
        {job.problem}
      </Dialog>
    );
  });
}

const report = () =>
  confirm(
    {
      title: "settings-about-report",
      detail: "settings-about-report-description",
      action: "settings-protection-continue",
    },
    { action: "report" },
  );

export function Diagnostics() {
  return (
    <>
      {() => {
        const data = about();
        if (!data) return null;
        const built =
          !!data.built &&
          t("settings-about-built", {
            date: new Date(data.built * 1000).toLocaleDateString(formats, { dateStyle: "long" }),
          });
        return (
          <Section title={t("settings-about-software")}>
            <Group>
              <ValueRow label={t("settings-about-system")} detail={built} value={systemName(data)} />
              <ValueRow label={t("settings-about-desktop")} value="Kestrel" />
              <ValueRow label={t("settings-about-kernel")} value={data.kernel} />
              <ValueRow label={t("settings-about-hostname")} value={data.hostname} />
            </Group>
          </Section>
        );
      }}
      <Tiles columns={3} fill>
        <NavTile
          icon="hard-drive"
          label={t("settings-other-systems")}
          onClick={() => perform("settings-other-systems", { action: "otherSystems" }, showSystems)}
        />
        <NavTile
          icon="shield"
          label={t("settings-security-hardware")}
          onClick={() => perform("settings-security-hardware", { action: "hardware" }, showHardware)}
        />
        <NavTile icon="send" label={t("settings-about-report-open")} onClick={report} />
      </Tiles>
    </>
  );
}
