import { openDialog, SelectTile, t, Tiles, ToggleTile, type IconName } from "@lantharos/kontur";
import { alerts, preview, setAlerts, type Alerts, type Interruptions, type Sound } from "../commands.ts";
import { createOptions, OptionsDialog } from "./options.tsx";

const SOUNDS: Sound[] = ["automatic", "luft", "app", "none"];
const INTERRUPTIONS: Interruptions[] = ["never", "urgent", "always"];

/** How an app may notify. */
export const openAlerts = (desktop: string) =>
  openDialog((close) => <AlertsDialog desktop={desktop} close={close} />);

interface SwitchProps {
  setting: "allow" | "banners" | "keep" | "lockScreen" | "lockScreenContent";
  icon: IconName;
  label: string;
  detail?: string;
  off?: () => boolean;
}

function AlertsDialog({ desktop, close }: { desktop: string; close: () => void }) {
  const options = createOptions(() => alerts(desktop));
  return (
    <OptionsDialog title={t("app-notifications")} size="large" options={options} close={close}>
      {(value) => {
        const change = (changed: Partial<Alerts>) => {
          const next = { ...value(), ...changed };
          void options.change(() => setAlerts(desktop, next), next);
        };
        const hidden = !value().lockEnabled;
        const silent = () => !value().allow;
        const toggle = ({ setting, off, ...tile }: SwitchProps) => (
          <ToggleTile
            {...tile}
            checked={() => value()[setting]}
            disabled={() => preview() || !!off?.()}
            onChange={(on) => change({ [setting]: on })}
          />
        );
        const off = () => silent() || preview();
        return (
          <view class="flex-col gap-2">
            {toggle({ setting: "allow", icon: "bell", label: t("app-notifications-allow") })}
            <Tiles narrowest={200}>
              {[
                toggle({ setting: "banners", icon: "panel-top", label: t("app-notifications-banners"), off: silent }),
                toggle({ setting: "keep", icon: "list", label: t("app-notifications-keep"), off: silent }),
                toggle({
                  setting: "lockScreen",
                  icon: "lock",
                  label: t("app-notifications-lock-screen"),
                  detail: hidden ? t("app-notifications-lock-screen-hidden") : undefined,
                  off: () => silent() || hidden,
                }),
                toggle({
                  setting: "lockScreenContent",
                  icon: "eye",
                  label: t("app-notifications-lock-screen-content"),
                  off: () => silent() || hidden || !value().lockScreen,
                }),
                <SelectTile
                  icon="volume-2"
                  label={t("app-notifications-sound")}
                  value={() => value().sound}
                  options={SOUNDS.map((sound) => [sound, t(`app-notifications-sound-${sound}`)] as const)}
                  onChange={(sound) => change({ sound })}
                  disabled={off}
                />,
                <SelectTile
                  icon="bell-off"
                  label={t("app-notifications-dnd")}
                  value={() => value().dnd}
                  options={INTERRUPTIONS.map((when) => [when, t(`app-notifications-dnd-${when}`)] as const)}
                  onChange={(dnd) => change({ dnd })}
                  disabled={off}
                />,
              ]}
            </Tiles>
          </view>
        );
      }}
    </OptionsDialog>
  );
}
