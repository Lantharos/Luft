import { feed, post } from "@lantharos/adler";
import { IconButton, Spinner, t } from "@luft/porcelain";
import { adjust, Group, heading, stepper, toggle } from "../controls";
import { computer, Feature, picker } from "./shared";

interface Choice {
  name: string;
  description: string;
}
interface Stream {
  index: number;
  name: string;
  volume: number;
  muted: boolean;
}
interface Device extends Stream {
  description: string;
  balance: number | null;
  port: string | null;
  ports: Choice[];
}
interface Sound {
  defaultOutput: string;
  defaultInput: string;
  inputs: Device[];
  outputs: Device[];
  apps: (Stream & { output: number })[];
  cards: { index: number; description: string; profile: string | null; profiles: Choice[] }[];
}

const audio = (action: string, params: object) => post("settings.audio", { action, ...params });
const options = (items: Choice[]) => items.map(({ name, description }) => ({ id: name, label: description }));
const percent = (v: number) => Math.round(v * 100) + "%";
const balance = (v: number) =>
  v === 0
    ? t("settings-sound-balance-center")
    : t(v < 0 ? "settings-sound-balance-left" : "settings-sound-balance-right", { share: percent(Math.abs(v)) });

function stream(target: "input" | "output" | "app", device: Stream, label: string) {
  const { index, muted, volume } = device;
  const input = target === "input";
  const icon = input ? (muted ? "mic-off" : "mic") : muted ? "volume-x" : "volume-2";
  return (
    <view class="flex-col">
      <Feature title={label} icon={icon} description={percent(volume)}>
        {!computer().preview && (
          <IconButton
            icon={icon}
            selected={muted}
            label={t(muted ? "settings-sound-unmute" : "settings-sound-mute", { name: label })}
            onClick={() => audio("mute", { target, index, muted: !muted })}
          />
        )}
      </Feature>
      {!computer().preview &&
        stepper(
          input ? "settings-sound-input-level" : "settings-sound-volume",
          () => volume,
          (v) => audio("volume", { target, index, volume: v }),
          0,
          1,
          0.05,
          percent,
        )}
    </view>
  );
}

function devices(target: "input" | "output", items: Device[], active: string) {
  const device = items.find((d) => d.name === active) ?? items[0];
  if (!device) return null;
  const index = device.index;
  return (
    <>
      {heading("settings-sound-" + target + "-device")}
      <Group>
        {stream(target, device, device.description)}
        {!computer().preview && (
          <>
            {items.length > 1 &&
              picker(
                t("settings-sound-" + target + "-device"),
                options(items),
                () => active,
                (name) => audio("default", { target, name }),
              )}
            {device.ports.length > 1 &&
              picker(
                t("settings-sound-" + target + "-connection"),
                options(device.ports),
                () => device.port,
                (name) => audio("port", { target, index, name }),
              )}
            {target === "output" &&
              device.balance !== null &&
              stepper(
                "settings-sound-balance",
                () => device.balance!,
                (v) => audio("balance", { index, balance: v }),
                -1,
                1,
                0.05,
                balance,
              )}
          </>
        )}
      </Group>
    </>
  );
}

export function SoundPage() {
  const sound = feed<Sound | null>("settings.audio");
  return (
    <>
      {() => {
        const data = sound();
        if (data === undefined)
          return (
            <view class="h-20 justify-center items-center">
              <Spinner />
            </view>
          );
        if (!data) return <view class="text-sm text-muted py-3">{t("settings-adler-audio-unavailable")}</view>;
        return (
          <>
            {devices("output", data.outputs, data.defaultOutput)}
            {devices("input", data.inputs, data.defaultInput)}
            {data.apps.length > 0 && (
              <>
                {heading("settings-sound-apps")}
                <Group>
                  {data.apps.map((app) => (
                    <>
                      {stream("app", app, app.name)}
                      {data.outputs.length > 1 &&
                        !computer().preview &&
                        picker(
                          t("settings-sound-app-output", { app: app.name }),
                          data.outputs.map((d) => ({ id: d.index, label: d.description })),
                          () => app.output,
                          (output) => audio("output", { index: app.index, output }),
                        )}
                    </>
                  ))}
                </Group>
              </>
            )}
            {data.cards.length > 0 && !computer().preview && (
              <>
                {heading("settings-sound-profiles")}
                <Group>
                  {data.cards.map((card) =>
                    picker(
                      card.description,
                      options(card.profiles),
                      () => card.profile,
                      (name) => audio("profile", { index: card.index, name }),
                    ),
                  )}
                </Group>
              </>
            )}
          </>
        );
      }}
      {heading("settings-sound-system")}
      <Group>
        {adjust("sounds.volume", "settings-sound-system-volume", 0, 1, 0.05, percent)}
        {toggle("notifications.show-banners", "settings-home-do-not-disturb", false, true)}
        {["notifications", "devices", "volume-feedback", "screenshots", "recording", "sign-in", "keyboard"].map((key) =>
          toggle("sounds." + key, "settings-sound-kind-" + (key === "volume-feedback" ? "volume" : key)),
        )}
      </Group>
    </>
  );
}
