import { createSignal } from "@lantharos/adler";
import { Group, SwitchRow, t } from "@lantharos/kontur";
import type { Provider, Service } from "../../../commands";

export const names: Record<Provider, string> = {
  icloud: "iCloud",
  google: "Google",
  dropbox: "Dropbox",
  nextcloud: "Nextcloud",
  webdav: "WebDAV",
  caldav: "CalDAV",
};

export function offered(provider: Provider): Service[] {
  if (provider === "caldav") return ["calendars"];
  if (provider === "webdav" || provider === "dropbox") return ["files"];
  return ["files", "calendars"];
}

/** What an account is used for. */
export function pickServices(provider: Provider, selected: Service[]) {
  const [get, set] = createSignal(selected);
  const all = offered(provider);
  const render = () =>
    all.length > 1 && (
      <Group>
        {all.map((service) => (
          <SwitchRow
            label={t(`settings-accounts-use-${service}`)}
            checked={() => get().includes(service)}
            onChange={(on) => set((current) => (on ? [...current, service] : current.filter((s) => s !== service)))}
          />
        ))}
      </Group>
    );
  return { get, render };
}
