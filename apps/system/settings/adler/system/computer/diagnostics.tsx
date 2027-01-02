import { type Child, createResource } from "@lantharos/adler";
import {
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
  type PlainMessageId,
  openDialog,
  Loading,
  Problem,
} from "@lantharos/kontur";
import { checkHardware, findOtherSystems, removeOtherSystem, reportProblem, type HostSecurity } from "../../commands";
import { Action, confirm } from "../../shared/dialogs";
import { about, systemName } from "./about";

type Protection = HostSecurity["missing"][number];

function protections(title: PlainMessageId, items: Protection[]) {
  if (!items.length) return null;
  return (
    <Section title={t(title)}>
      <Group>
        {items.map(({ name, fix }) => (
          <Row label={name} detail={t(`settings-security-hardware-fix-${fix}`, { count: 1 })} />
        ))}
      </Group>
    </Section>
  );
}

/** A dialog about something that takes a moment to find out. */
function inspect<T>(
  title: PlainMessageId,
  size: "small" | "medium",
  find: () => Promise<T>,
  show: (found: T) => Child,
) {
  openDialog((close) => {
    const found = createResource(
      () => true,
      async () => ({ value: await find() }),
    );
    const { error } = found;
    return (
      <Dialog title={t(title)} size={size} onClose={close}>
        {() => {
          const loaded = found();
          if (loaded) return show(loaded.value);
          return error() ? <Problem text={error()!.message} /> : <Loading label={t(title)} />;
        }}
      </Dialog>
    );
  });
}

const showHardware = () =>
  inspect("settings-security-hardware", "medium", checkHardware, (data) => {
    if (!data) return <view class="text-body text-muted">{t("settings-protection-unavailable")}</view>;
    const { level, highest, missing, runtime } = data;
    return (
      <>
        <view class="text-body">
          {t("settings-security-hardware-description", {
            summary: t(`settings-security-hardware-level-${level}` as PlainMessageId),
            level,
            highest,
          })}
        </view>
        {level === highest && <view class="text-body text-muted">{t("settings-security-hardware-highest")}</view>}
        {protections("settings-security-hardware-next", missing)}
        {protections("settings-security-hardware-inactive", runtime)}
      </>
    );
  });

const showSystems = () =>
  inspect("settings-other-systems", "medium", findOtherSystems, (systems) =>
    systems.length ? (
      <Group>
        {systems.map(({ id, name, size }) => (
          <Row label={name} detail={t("settings-about-other-system", { size: bytes(size) })}>
            <Action
              label={t("settings-about-remove")}
              onClick={async () => {
                await removeOtherSystem(id);
                closeDialogs();
              }}
            />
          </Row>
        ))}
      </Group>
    ) : (
      <view class="text-body text-muted">{t("settings-no-systems")}</view>
    ),
  );

const report = () =>
  confirm({
    title: t("settings-about-report"),
    detail: t("settings-about-report-description"),
    confirm: t("ui-dialog-continue"),
    destructive: false,
    onConfirm: reportProblem,
  });

export function Diagnostics() {
  return (
    <>
      {() => {
        const data = about();
        if (!data) return null;
        const built =
          !!data.built &&
          t("settings-about-built", {
            date: new Date(data.built * 1000).toLocaleDateString(formats(), { dateStyle: "long" }),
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
        <NavTile icon="hard-drive" label={t("settings-other-systems")} onClick={showSystems} />
        <NavTile icon="shield" label={t("settings-security-hardware")} onClick={showHardware} />
        <NavTile icon="send" label={t("settings-about-report-open")} onClick={report} />
      </Tiles>
    </>
  );
}
