import { feed } from "@lantharos/adler";
import { Button, Empty, Group, Icon, Loading, Row, Section, Sections, t } from "@luft/kontur";
import { SystemSwitch } from "../shared/controls";
import { confirm } from "../shared/dialogs";
import { computer } from "../shared/system";
import { timestamp } from "../shared/time";
import type { Shared } from "../shared/types";

function SharingApp({ id, app, program, kind, active, since }: Shared) {
  const name = app?.name || program?.split("/").at(-1) || t("settings-sharing-unknown-app");
  const detail = [
    t("settings-sharing-can-" + kind),
    active ? t("settings-sharing-active") : since && t("settings-sharing-allowed-since", { when: timestamp(since) }),
  ];
  const revoke = () =>
    confirm({
      title: t("settings-sharing-revoke-title", { app: name }),
      detail: t(active ? "settings-sharing-revoke-active" : "settings-sharing-revoke-description"),
      action: t("settings-sharing-revoke"),
      op: "revoke",
      data: { id },
    });
  const picture = app?.icon ? (
    <image class="size-8 shrink-0" src={app.icon} fit="contain" />
  ) : (
    <view class="size-8 shrink-0 items-center justify-center rounded-small bg-control">
      <Icon name={kind === "windows-private" ? "app-window" : "monitor-up"} size={18} />
    </view>
  );
  return (
    <Row leading={picture} label={name} detail={detail.filter(Boolean).join(" · ")}>
      <Button label={t("settings-sharing-revoke")} onClick={revoke} />
    </Row>
  );
}

export function Sharing() {
  const data = feed<Shared[] | null>("settings.sharing");
  const tandem = feed<boolean | null>("settings.tandem");
  if (computer().preview) return <Empty icon="monitor-up" title={t("settings-unavailable")} />;
  return (
    <Sections>
      {() => {
        const enabled = tandem();
        return (
          enabled != null && (
            <Group>
              <SystemSwitch
                label={t("settings-tandem")}
                detail={t("settings-tandem-description")}
                checked={enabled}
                op="tandem"
                data={(enabled) => ({ enabled })}
              />
            </Group>
          )
        );
      }}
      {() => {
        const items = data();
        if (items === undefined) return <Loading label={t("settings-sharing")} />;
        if (!items?.length)
          return <Empty icon="monitor-up" title={t(items ? "settings-sharing-empty" : "settings-unavailable")} />;
        return (
          <Section title={t("settings-sharing-apps")}>
            <Group>
              {items.map((item) => (
                <SharingApp {...item} />
              ))}
            </Group>
          </Section>
        );
      }}
    </Sections>
  );
}
