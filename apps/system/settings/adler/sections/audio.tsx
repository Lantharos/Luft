import { createMemo, feed, post, type Child } from "@lantharos/adler";
import { colors, Dialog, Icon, IconButton, t } from "@luft/porcelain";
import { change, read, row, stepper, toggle } from "../controls";
import { computer, chooseOption, picker, setDialog } from "./shared";
import { close, loading, scroll } from "../connections/common";
import { levelControl } from "../devices/brightness";
import { NavTile } from "../visual/navigation";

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

const sound = feed<Sound | null>("settings.audio");
const preview = () => computer().preview;
const active = (target: "input" | "output") => {
  const data = sound();
  if (!data) return;
  const items = target === "input" ? data.inputs : data.outputs;
  return items.find((item) => item.name === (target === "input" ? data.defaultInput : data.defaultOutput)) ?? items[0];
};

function deviceCard(target: "input" | "output") {
  const input = target === "input";
  const title = t("settings-sound-" + target + "-device");
  const current = createMemo(() => active(target));
  const index = createMemo(() => current()?.index);
  const items = () => (input ? sound()?.inputs : sound()?.outputs) ?? [];
  const canChoose = createMemo(() => !preview() && items().length > 1);
  return () => {
    const id = index();
    if (id === undefined) return;
    const device = () => current()!;
    const muted = createMemo(() => device().muted);
    const description = createMemo(() => device().description);
    const icon = () => (input ? (muted() ? "mic-off" : "mic") : muted() ? "volume-x" : "volume-2");

    return (
      <view class="grow w-0 flex-col gap-3 bg-raised p-4 rounded-[18px]" style={{ minWidth: 248 }}>
        <view class="items-center gap-2">
          <view class="text-sm text-muted grow min-w-0 truncate">{title}</view>
          {() =>
            preview() ? (
              <Icon name={icon()} size={20} />
            ) : (
              <IconButton
                icon={icon()}
                selected={muted}
                label={t(muted() ? "settings-sound-unmute" : "settings-sound-mute", { name: description() })}
                onClick={() => audio("mute", { target, index: id, muted: !device().muted })}
              />
            )
          }
        </view>
        {() => (
          <view
            class="gap-2 items-center rounded-[10px] py-1"
            style={{ hover: canChoose() ? { background: colors.hover } : undefined }}
            accessibility={canChoose() ? { role: "button", label: title } : undefined}
            onClick={
              canChoose()
                ? () =>
                    chooseOption(
                      title,
                      options(items()),
                      () => current()?.name ?? null,
                      (name) => audio("default", { target, name }),
                    )
                : undefined
            }
          >
            <view class="text-lg font-semibold grow min-w-0 truncate">{() => device().description}</view>
            {canChoose() && <Icon name="chevron-down" size={15} />}
          </view>
        )}
        {preview() ? (
          <view class="text-sm text-muted">{() => percent(device().volume)}</view>
        ) : (
          levelControl(
            t(input ? "settings-sound-input-level" : "settings-sound-volume"),
            () => device().volume,
            (volume) => audio("volume", { target, index: id, volume }),
            true,
          )
        )}
      </view>
    );
  };
}

function systemSounds() {
  return (
    <>
      {row(
        t("settings-sound-system-volume"),
        levelControl(
          t("settings-sound-system-volume"),
          () => read<number>("sounds.volume"),
          (volume) => change({ "sounds.volume": volume }),
        ),
      )}
      {toggle("notifications.show-banners", "settings-home-do-not-disturb", false, true)}
      {["notifications", "devices", "volume-feedback", "screenshots", "recording", "sign-in", "keyboard"].map((key) =>
        toggle("sounds." + key, "settings-sound-kind-" + (key === "volume-feedback" ? "volume" : key)),
      )}
    </>
  );
}

function apps() {
  return () =>
    sound()?.apps.map(({ name, index, muted, volume, output }) => (
      <view class="flex-col gap-1">
        {row(
          name,
          preview() ? (
            percent(volume)
          ) : (
            <IconButton
              icon={muted ? "volume-x" : "volume-2"}
              selected={muted}
              label={t(muted ? "settings-sound-unmute" : "settings-sound-mute", { name })}
              onClick={() => audio("mute", { target: "app", index, muted: !muted })}
            />
          ),
        )}
        {!preview() &&
          stepper(
            "settings-sound-volume",
            () => volume,
            (v) => audio("volume", { target: "app", index, volume: v }),
            0,
            1,
            0.05,
            percent,
          )}
        {!preview() &&
          sound()!.outputs.length > 1 &&
          picker(
            t("settings-sound-app-output", { app: name }),
            sound()!.outputs.map((d) => ({ id: d.index, label: d.description })),
            () => output,
            (next) => audio("output", { index, output: next }),
          )}
      </view>
    ));
}

function profiles() {
  return () =>
    sound()?.cards.map((card) =>
      picker(
        card.description,
        options(card.profiles),
        () => card.profile,
        (name) => audio("profile", { index: card.index, name }),
      ),
    );
}

function details(title: string, icon: string, content: () => Child, value?: Child) {
  const label = t(title);
  return (
    <NavTile
      title={label}
      icon={icon}
      value={value}
      onClick={() =>
        setDialog(() => () => (
          <Dialog title={label} onClose={close}>
            {scroll(content())}
          </Dialog>
        ))
      }
    />
  );
}

export function SoundPage() {
  const appCount = createMemo(() => sound()?.apps.length ?? 0);
  const profilesVisible = createMemo(() => !preview() && !!sound()?.cards.length);
  const state = createMemo(() => (sound() === undefined ? "loading" : sound() ? "ready" : "unavailable"));
  return (
    <>
      {() =>
        state() === "loading" ? (
          loading()
        ) : state() === "unavailable" ? (
          <view class="text-sm text-muted py-3">{t("settings-adler-audio-unavailable")}</view>
        ) : (
          <view class="flex-wrap gap-3 mb-3">
            {deviceCard("output")}
            {deviceCard("input")}
          </view>
        )
      }
      <view class="flex-wrap gap-2">
        {() =>
          appCount() > 0 &&
          details("settings-sound-apps", "layout-grid", apps, t("settings-sound-apps-playing", { count: appCount() }))
        }
        {details("settings-sound-system", "bell", systemSounds)}
        {() => profilesVisible() && details("settings-sound-profiles", "sliders-horizontal", profiles)}
      </view>
      {() => {
        const output = active("output");
        if (!output || preview() || output.balance === null) return;
        return (
          <view class="mt-3 flex-col">
            {stepper(
              "settings-sound-balance",
              () => output.balance!,
              (balance) => audio("balance", { index: output.index, balance }),
              -1,
              1,
              0.05,
              balance,
            )}
          </view>
        );
      }}
      {!preview() &&
        (["output", "input"] as const).map((target) => () => {
          const device = active(target);
          return (
            device &&
            device.ports.length > 1 &&
            picker(
              t("settings-sound-" + target + "-connection"),
              options(device.ports),
              () => device.port,
              (name) => audio("port", { target, index: device.index, name }),
            )
          );
        })}
    </>
  );
}
