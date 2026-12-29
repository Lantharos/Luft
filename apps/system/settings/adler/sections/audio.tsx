import { createMemo, createEffect, createSignal, displaysOn, feed, post, untrack, type Child } from "@lantharos/adler";
import { colors, Switch, Dialog, Icon, IconButton, t } from "@luft/porcelain";
import { change, read, row, stepper, toggle } from "../controls";
import { computer, chooseOption, picker, setDialog } from "./shared";
import { close, loading, scroll } from "../connections/common";
import { more } from "./dashboard";
import { tint } from "../visual/tints";
import { levelControl, Slider } from "../devices/brightness";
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

const maximum = () => (read("loudness.allow-volume-above-100-percent") ? 1.5 : 1);
function meter(input: boolean, muted: () => boolean) {
  const sample = feed<[number]>(input ? "settings.level.input" : "settings.level.output");
  const peak = () => {
    const raw = sample()?.[0] ?? 0;
    return raw > 0 && !muted() ? Math.max(0, 1 + Math.log10(raw) / 3) : 0;
  };
  if (input) {
    const dots = createMemo(() => Math.round(peak() * 24));
    return (
      <view class="h-[26px] items-center gap-1">
        {Array.from({ length: 24 }, (_, i) => (
          <view class="h-2 rounded-full grow" style={() => ({ background: i < dots() ? colors.accent : colors.selected })} />
        ))}
      </view>
    );
  }
  const [levels, set] = createSignal<number[]>([]);
  createEffect(() => {
    const level = peak();
    if (!level && !untrack(levels).some(Boolean)) return;
    set((previous) => (muted() ? [] : [...previous.slice(-27), level]));
  });
  return (
    <view class="h-[26px] items-end gap-1">
      {Array.from({ length: 28 }, (_, i) => (
        <view
          class="rounded-[2px] grow opacity-85"
          style={() => ({ height: 3 + 23 * (levels().at(i - 28) ?? 0), background: colors.accent })}
        />
      ))}
    </view>
  );
}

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
    const port = createMemo(() => device().ports.find((p) => p.name === device().port)?.description);
    const max = createMemo(() => (input ? 1 : maximum()));
    const icon = input ? "mic" : "speaker";
    const volume = () => device().volume;
    return (
      <view class="grow w-0 flex-col gap-[18px] bg-raised p-[18px] rounded-[22px]" style={{ minWidth: 260, minHeight: 212 }}>
        <view class="gap-3.5 items-center">
          <view
            class="size-11 items-center justify-center rounded-[13px] shrink-0"
            style={() => ({ background: tint("devices") })}
          >
            <Icon name={icon} size={24} color="#ffffff" />
          </view>
          <view class="flex-col grow min-w-0 gap-1">
            {() => (
              <view
                class="gap-1.5 items-center rounded-lg"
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
                <view class="text-[17px] font-semibold min-w-0 truncate">{() => device().description}</view>
                {canChoose() && <Icon name="chevron-down" size={14} color={colors.muted} />}
              </view>
            )}
            {() => port() && <view class="text-[13px] text-muted truncate">{port}</view>}
          </view>
        </view>
        <view class="grow flex-col justify-end">{meter(input, muted)}</view>
        <view class="items-center gap-3">
          {() => (
            <IconButton
              icon={muted() ? (input ? "mic-off" : "volume-x") : icon}
              disabled={preview}
              selected={muted}
              label={t(muted() ? "settings-sound-unmute" : "settings-sound-mute", { name: device().description })}
              onClick={() => audio("mute", { target, index: id, muted: !muted() })}
            />
          )}
          {() => (
            <Slider
              label={t(input ? "settings-sound-input-level" : "settings-sound-volume")}
              current={volume}
              apply={(volume) => audio("volume", { target, index: id, volume })}
              max={max()}
              disabled={() => preview() || muted()}
            />
          )}
          <view class="w-10 justify-end text-[13px] tabular-nums">{() => percent(volume())}</view>
        </view>
      </view>
    );
  };
}

function systemSounds() {
  return (
    <>
      {toggle("loudness.event-sounds", "settings-sound-system")}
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
            maximum(),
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
  const output = createMemo(() => active("output"));
  const hasOutput = createMemo(() => !!output());
  const hasBalance = createMemo(() => output()?.balance != null);
  const hasPorts = createMemo(() => [active("input"), output()].some((d) => d && d.ports.length > 1));
  if (!preview())
    createEffect(() => {
      if (state() === "ready") audio("meter", { enabled: displaysOn() });
    });
  return (
    <>
      {() =>
        state() === "loading" ? (
          loading()
        ) : state() === "unavailable" ? (
          <view class="text-sm text-muted py-3">{t("settings-adler-audio-unavailable")}</view>
        ) : (
          <view class="flex-wrap gap-3 mb-6">
            {deviceCard("output")}
            {deviceCard("input")}
          </view>
        )
      }
      <view class="flex-col gap-2">
        <view class="gap-2 flex-wrap">
          {() =>
            appCount() > 0 &&
            details("settings-sound-apps", "layout-grid", apps, t("settings-sound-apps-playing", { count: appCount() }))
          }
          {details("settings-sound-system", "bell", systemSounds, () =>
            t(read("loudness.event-sounds") ? "settings-sound-system-on" : "settings-sound-system-off"),
          )}
          {() => !appCount() && profilesVisible() && details("settings-sound-profiles", "sliders-horizontal", profiles)}
        </view>
        {() =>
          !!appCount() && profilesVisible() && <view>{details("settings-sound-profiles", "sliders-horizontal", profiles)}</view>
        }
      </view>
      {() => hasOutput() && <MixOptions hasBalance={hasBalance} output={output} />}
      {() =>
        !preview() &&
        hasPorts() &&
        more("settings-sound-more", () =>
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
          }),
        )
      }
    </>
  );
}

function MixOptions({ output, hasBalance }: { output: () => Device | undefined; hasBalance: () => boolean }) {
  const current = () => output()?.balance ?? 0;
  return (
    <view class="mt-6 gap-3 flex-wrap">
      {() =>
        hasBalance() && (
          <view class="w-0 flex-col gap-3 p-4 rounded-[18px] bg-raised" style={{ grow: 2, minWidth: 244 }}>
            <view class="justify-between text-sm">
              <view>{t("settings-sound-balance")}</view>
              <view class="text-muted">{() => balance(current())}</view>
            </view>
            <view class="items-center gap-3">
              <Icon name="speaker" size={16} color={colors.muted} />
              <Slider
                min={-1}
                label={t("settings-sound-balance")}
                current={current}
                format={balance}
                apply={(value) => audio("balance", { index: output()!.index, balance: value })}
                disabled={preview}
              />
              <Icon name="speaker" size={16} color={colors.muted} />
            </view>
          </view>
        )
      }
      <view class="grow w-0 flex-col gap-2 bg-raised rounded-[18px] p-4" style={{ minWidth: 180 }}>
        <view class="items-center justify-between">
          <Icon name="volume-2" size={18} />
          <Switch
            label={t("settings-sound-louder")}
            checked={() => maximum() > 1}
            onChange={(on) => change({ "loudness.allow-volume-above-100-percent": on })}
          />
        </view>
        <view class="text-sm">{t("settings-sound-louder")}</view>
        <view class="text-[13px] text-muted">{t("settings-sound-louder-description")}</view>
      </view>
    </view>
  );
}
