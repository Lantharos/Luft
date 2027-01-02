import { Button, Empty, Group, Icon, Loading, Row, Section, Sections, t } from "@lantharos/kontur";
import { computer, setTandem, shared, stopSharing, tandem, type Shared } from "../../commands";
import { SystemTile } from "../../shared/controls";
import { confirm } from "../../shared/dialogs";
import { timestamp } from "../../shared/time";

function SharingApp({ id, app, program, kind, active, since }: Shared) {
  const name = app?.name || program?.split("/").at(-1) || t("settings-sharing-unknown-app");
  const detail = [
    t(`settings-sharing-can-${kind}`),
    active ? t("settings-sharing-active") : since && t("settings-sharing-allowed-since", { when: timestamp(since) }),
  ];
  const revoke = () =>
    confirm({
      title: t("settings-sharing-revoke-title", { app: name }),
      detail: t(active ? "settings-sharing-revoke-active" : "settings-sharing-revoke-description"),
      confirm: t("settings-sharing-revoke"),
      onConfirm: () => stopSharing(id),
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
  if (computer().preview) return <Empty icon="monitor-up" title={t("settings-unavailable")} />;
  return (
    <Sections>
      {() => {
        const enabled = tandem();
        return (
          enabled != null && (
            <SystemTile
              icon="square-mouse-pointer"
              label={t("settings-tandem")}
              detail={t("settings-tandem-description")}
              checked={enabled}
              change={setTandem}
            />
          )
        );
      }}
      {() => {
        const items = shared();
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
