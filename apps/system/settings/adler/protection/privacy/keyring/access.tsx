import { Button, Dialog, Group, openDialog, Row, Section, Sections } from "@lantharos/kontur";
import { confirm } from "../../../shared/dialogs";
import { timestamp } from "../../../shared/time";
import type { Access } from "../types";
import { text } from "./state";

/** What apps keep in the keyring, and when they used it. */
export function showAccess({ stores, history }: Access) {
  openDialog((close) => {
    const forget = (app: string, key: string) =>
      confirm({
        title: text("forget-title", { app }),
        detail: text("forget-description", { app }),
        confirm: text("forget"),
        op: "forget",
        data: key,
        done: close,
      });
    const clear = () =>
      confirm({
        title: text("history-clear-title"),
        detail: text("history-clear-confirm"),
        confirm: text("history-clear-button"),
        op: "clear",
        done: close,
      });
    return (
      <Dialog
        title={text("apps")}
        size="large"
        onClose={close}
        actions={history.length > 0 && <Button label={text("history-clear")} onClick={clear} />}
      >
        <Sections>
          {stores.length > 0 && (
            <Section title={text("stores")}>
              <Group>
                {stores.map(({ name, key, secrets }) => (
                  <Row label={name} detail={text("stores-count", { count: secrets })}>
                    <Button label={text("forget")} onClick={() => forget(name, key)} />
                  </Row>
                ))}
              </Group>
            </Section>
          )}
          {history.length > 0 && (
            <Section title={text("history")}>
              <Group>
                {history.map(({ time, app, action, what }) => (
                  <Row
                    label={text("history-" + action + (what ? "" : "-unnamed"), { app, item: what })}
                    detail={timestamp(time)}
                  />
                ))}
              </Group>
            </Section>
          )}
        </Sections>
      </Dialog>
    );
  });
}
