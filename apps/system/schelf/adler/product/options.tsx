import { createMemo } from "@lantharos/adler";
import { NavTile, Tiles, t } from "@luft/kontur";
import { ExtensionTile } from "../management/extensions.tsx";
import { openPreferences, reviewAccess } from "../management/preferences.tsx";
import { openOptions } from "../permissions/panel.tsx";
import { desktopAllowed } from "../permissions/policy.tsx";
import type { Product } from "./model.ts";

/** What can be changed about an app that’s installed. */
export function Options({ product, configure }: { product: Product; configure: (extension: string) => void }) {
  const desktop = createMemo(() => {
    const { ready, launchId } = product.start();
    return ready ? launchId.replace(/\.desktop$/, "") + ".desktop" : "";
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
            <NavTile icon="sliders-horizontal" label={t("store-extension-settings")} onClick={() => configure(id)} />,
          ]
        : []),
      ...(launcher
        ? [
            <NavTile
              icon="bell"
              label={t("app-notifications")}
              onClick={() => openPreferences({ key: "notify/" + launcher, name })}
            />,
            desktopAllowed() && (
              <NavTile
                icon="app-window"
                label={t("store-start-windows")}
                onClick={() => openPreferences({ key: "desktop/" + launcher, name })}
              />
            ),
            <NavTile
              icon="pen-tool"
              label={t("app-name-and-icon")}
              onClick={() => openOptions("launcher/" + launcher, name)}
            />,
          ]
        : []),
      sandboxed && <NavTile icon="shield-check" label={t("store-permissions")} onClick={() => reviewAccess(record)} />,
      sandboxed && <NavTile icon="hard-drive" label={t("app-places")} onClick={() => openOptions(record.key, name)} />,
      !!record?.services.length && (
        <NavTile icon="wrench" label={t("app-services")} onClick={() => openOptions("services/" + record.key, name)} />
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
