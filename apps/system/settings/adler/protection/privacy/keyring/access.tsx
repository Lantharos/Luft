import { Button, Dialog, Group, openDialog, Row, Section, Sections, t } from "@lantharos/kontur";
import { clearKeyringHistory, forgetKeyringApp, type Access, type AccessEvent } from "../../../commands";
import { confirm } from "../../../shared/dialogs";
import { timestamp } from "../../../shared/time";

function event(app: string, action: AccessEvent["action"], item: string) {
  const id = `settings-passwords-history-${action}` as const;
  return item ? t(id, { app, item }) : t(`${id}-unnamed`, { app });
}

/** What apps keep in the keyring, and when they used it. */
export function showAccess({ stores, history }: Access) {
  openDialog((close) => {
    const forget = (app: string, key: string) =>
      confirm({
        title: t("settings-passwords-forget-title", { app }),
        detail: t("settings-passwords-forget-description", { app }),
        confirm: t("settings-passwords-forget"),
        onConfirm: async () => {
          if (await forgetKeyringApp(key)) close();
        },
      });
    const clear = () =>
      confirm({
        title: t("settings-passwords-history-clear-title"),
        detail: t("settings-passwords-history-clear-confirm"),
        confirm: t("settings-passwords-history-clear-button"),
        onConfirm: async () => {
          if (await clearKeyringHistory()) close();
        },
      });
    return (
      <Dialog
        title={t("settings-passwords-apps")}
        size="large"
        onClose={close}
        actions={history.length > 0 && <Button label={t("settings-passwords-history-clear")} onClick={clear} />}
      >
        <Sections>
          {stores.length > 0 && (
            <Section title={t("settings-passwords-stores")}>
              <Group>
                {stores.map(({ name, key, secrets }) => (
                  <Row label={name} detail={t("settings-passwords-stores-count", { count: secrets })}>
                    <Button label={t("settings-passwords-forget")} onClick={() => forget(name, key)} />
                  </Row>
                ))}
              </Group>
            </Section>
          )}
          {history.length > 0 && (
            <Section title={t("settings-passwords-history")}>
              <Group>
                {history.map(({ time, app, action, what }) => (
                  <Row label={event(app, action, what)} detail={timestamp(time)} />
                ))}
              </Group>
            </Section>
          )}
        </Sections>
      </Dialog>
    );
  });
}
