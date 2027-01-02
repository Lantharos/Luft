import { openDialog, t, Tiles, ToggleTile, type IconName } from "@lantharos/kontur";
import { desktopOptions, preview, setDesktopOption, type DesktopOption } from "../commands.ts";
import { createOptions, OptionsDialog } from "./options.tsx";

/** How an app starts and where its windows go. */
export const openDesktop = (desktop: string) => openDialog((close) => <Desktop desktop={desktop} close={close} />);

function Desktop({ desktop, close }: { desktop: string; close: () => void }) {
  const options = createOptions(() => desktopOptions(desktop));
  return (
    <OptionsDialog title={t("store-start-windows")} size="medium" options={options} close={close}>
      {(value) => {
        const tile = (option: DesktopOption, icon: IconName, label: string) => (
          <ToggleTile
            icon={icon}
            label={label}
            tall
            checked={() => value()[option]}
            disabled={preview}
            onChange={(on) =>
              void options.change(() => setDesktopOption(desktop, option, on), { ...value(), [option]: on })
            }
          />
        );
        return (
          <Tiles columns={3} narrowest={130}>
            {[
              tile("pinned", "layout-grid", t("store-pin-to-start")),
              tile("floating", "picture-in-picture-2", t("store-float-when-tiling")),
              tile("transparent", "blend", t("store-see-through")),
            ]}
          </Tiles>
        );
      }}
    </OptionsDialog>
  );
}
