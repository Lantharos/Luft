import { app, apps } from "@lantharos/adler/shell";
import {
  AppIcon,
  Button,
  Empty,
  Group,
  IconButton,
  LinkRow,
  Loading,
  Section,
  Sections,
  SwitchRow,
  t,
} from "@lantharos/kontur";
import {
  addStartupApp,
  computer,
  enableStartupApp,
  removeStartupApp,
  startupApps,
  type StartupApp,
} from "../../commands";
import { chooseApp } from "./choose";

const SHOWN = 4;

function add(list: StartupApp[]) {
  if (computer().preview) return;
  const existing = new Set(list.map(({ id }) => id));
  const choices = apps()
    .filter(({ id, launchable }) => launchable && !existing.has(id + ".desktop"))
    .map(({ id, name }) => [id + ".desktop", name] as const)
    .sort(([, a], [, b]) => a.localeCompare(b));
  const choose = () => chooseApp(t("settings-apps-startup-add-title"), choices, null, (id) => void addStartupApp(id));
  return choices.length > 0 && <Button icon="plus" label={t("settings-apps-startup-add")} onClick={choose} />;
}

function EntryRow({ id, name, enabled, removable }: StartupApp) {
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
      onChange={(on) => void enableStartupApp(id, on)}
    >
      {removable && !preview && (
        <IconButton
          icon="x"
          label={t("settings-apps-startup-remove", { app: name })}
          onClick={() => void removeStartupApp(id)}
        />
      )}
    </SwitchRow>
  );
}

export function StartupPage() {
  return () => {
    const list = startupApps();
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
export function Startup({ seeAll }: { seeAll: () => void }) {
  return () => {
    const list = startupApps() ?? [];
    return (
      <Section title={t("settings-apps-startup")} action={add(list)}>
        {list.length > 0 && (
          <Group>
            {list.slice(0, SHOWN).map((entry) => (
              <EntryRow {...entry} />
            ))}
            {list.length > SHOWN && (
              <LinkRow label={t("settings-more-show", { count: list.length - SHOWN })} onClick={seeAll} />
            )}
          </Group>
        )}
      </Section>
    );
  };
}
