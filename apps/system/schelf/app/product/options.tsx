import { createMemo } from "@lantharos/adler";
import { NavTile, Tiles, t } from "@lantharos/kontur";
import { policy } from "../commands.ts";
import { ExtensionTile } from "../management/extensions.tsx";
import { openAlerts } from "../options/alerts.tsx";
import { openDesktop } from "../options/desktop.tsx";
import { openLauncher } from "../options/launcher.tsx";
import { openPlaces } from "../options/places.tsx";
import { openSandbox } from "../options/sandbox.tsx";
import { openServices } from "../options/services.tsx";
import { entryName } from "../store/data.ts";
import type { Product } from "./model.ts";

/** What can be changed about an app that’s installed. */
export function Options({ product, configure }: { product: Product; configure: (extension: string) => void }) {
  const desktop = createMemo(() => {
    const { ready, launchId } = product.start();
    return ready ? entryName(launchId) + ".desktop" : "";
  });
  const extension = createMemo(() => {
    const record = product.record();
    return record?.source === "extension" && !product.pulled() ? record.id : "";
  });
  return () => {
    const { name } = product.item();
    const record = product.record();
    const launcher = desktop();
    const id = extension();
    const sandboxed = record && (record.source === "flatpak" || record.source === "appImage");
    const tiles = [
      ...(id
        ? [
            <ExtensionTile id={id} />,
            <NavTile icon="settings" label={t("store-extension-settings")} onClick={() => configure(id)} />,
          ]
        : []),
      ...(launcher
        ? [
            <NavTile
              icon="bell"
              label={t("app-notifications")}
              onClick={() => openAlerts(launcher)}
            />,
            policy().desktop && (
              <NavTile
                icon="app-window"
                label={t("store-start-windows")}
                onClick={() => openDesktop(launcher)}
              />
            ),
            <NavTile
              icon="pen-tool"
              label={t("app-name-and-icon")}
              onClick={() => openLauncher(launcher)}
            />,
          ]
        : []),
      sandboxed && <NavTile icon="shield-check" label={t("store-permissions")} onClick={() => openSandbox(record)} />,
      sandboxed && <NavTile icon="hard-drive" label={t("app-places")} onClick={() => openPlaces(record.key, name)} />,
      !!record?.services.length && (
        <NavTile icon="wrench" label={t("app-services")} onClick={() => openServices(record.key, name)} />
      ),
    ].filter(Boolean);
    return (
      !!tiles.length && (
        <Tiles columns={3} narrowest={210} fill>
          {tiles}
        </Tiles>
      )
    );
  };
}
