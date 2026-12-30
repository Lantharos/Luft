import { app, apps, feed, post } from "@lantharos/adler";
import { AppIcon, Button, Empty, Group, IconButton, LinkRow, Loading, Section, Sections, SwitchRow, t } from "@luft/kontur";
import { toggle } from "../shared/controls";
import { computer } from "../shared/system";
import { chooseApp } from "./choose";

interface Entry {
  id: string;
  name: string;
  enabled: boolean;
  removable: boolean;
}

const SHOWN = 4;
const entries = feed<Entry[]>("settings.startup");
const send = (id: string, action: string) => post("settings.startup", { id, action });

function add(list: Entry[]) {
  if (computer().preview) return;
  const existing = new Set(list.map(({ id }) => id));
  const choices = apps()
    .filter(({ id, launchable }) => launchable && !existing.has(id + ".desktop"))
    .map(({ id, name }) => [id + ".desktop", name] as const)
    .sort(([, a], [, b]) => a.localeCompare(b));
  const choose = () => chooseApp(t("settings-apps-startup-add-title"), choices, null, (id) => send(id, "add"));
  return choices.length > 0 && <Button icon="plus" label={t("settings-apps-startup-add")} onClick={choose} />;
}

function EntryRow({ id, name, enabled, removable }: Entry) {
  const { preview } = computer();
  const icon = () => {
    const info = app(id);
    return info.file && info.icon;
  };
  return (
    <SwitchRow
      label={name}
      leading={<AppIcon src={icon} />}
      checked={() => enabled}
      disabled={preview}
      onChange={(on) => send(id, on ? "enable" : "disable")}
    >
      {removable && !preview && (
        <IconButton icon="x" label={t("settings-apps-startup-remove", { app: name })} onClick={() => send(id, "remove")} />
      )}
    </SwitchRow>
  );
}

export function StartupPage() {
  return () => {
    const list = entries();
    if (!list) return <Loading label={t("settings-apps-startup")} />;
    if (!list.length) return <Empty icon="app-window" title={t("settings-startup-empty")} action={add(list)} />;
    return (
      <Sections>
        <Section title={t("settings-apps-startup-list")} action={add(list)}>
          <Group>
            {list.map((entry) => (
              <EntryRow {...entry} />
            ))}
          </Group>
        </Section>
      </Sections>
    );
  };
}

/** The first few, for the page about all of them to continue. */
export function StartupRows({ seeAll }: { seeAll: () => void }) {
  return () => {
    const list = entries() ?? [];
    return (
      <Section title={t("settings-apps-startup")} action={add(list)}>
        <Group>
          {list.slice(0, SHOWN).map((entry) => (
            <EntryRow {...entry} />
          ))}
          {list.length > SHOWN && (
            <LinkRow label={t("settings-more-show", { count: list.length - SHOWN })} onClick={seeAll} />
          )}
          {toggle("luft.reopen-apps", "settings-apps-reopen")}
        </Group>
      </Section>
    );
  };
}
