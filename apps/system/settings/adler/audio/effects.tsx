import { createSignal, feed } from "@lantharos/adler";
import { Button, colors, Icon, IconButton, Switch, TextField, t } from "@luft/porcelain";
import type { AppSound, SoundSet } from "../../src/lib/bindings";
import { SOUND_GROUPS } from "../../src/lib/panels/devices/sound/system/catalog";
import { Group, change, heading, read, row, toggle } from "../controls";
import { loading, run } from "../connections/common";
import { Slider } from "../devices/brightness";
import { dropdown } from "../devices/dropdown";
import type { Navigation } from "../pages";
import { AppRow } from "../sections/apps";
import { computer } from "../sections/shared";
import { NavTile } from "../visual/navigation";

const kinds = [
  ["notifications", "message-new-instant"],
  ["devices", "device-added"],
  ["volume-feedback", "audio-volume-change"],
  ["screenshots", "screen-capture"],
  ["recording", "recording-started"],
  ["sign-in", "desktop-login"],
  ["keyboard", "keyboard-tap"],
] as const;
const settings = feed<{ custom: Record<string, string> }>("sounds");
const custom = () => settings()!.custom;
const count = () => Object.keys(custom()).length;
const preview = () => computer().preview;

function play(name: string, label: string) {
  return <IconButton icon="play" label={label} disabled={preview} onClick={() => run("play", { name })} />;
}

export function Effects({ open, visible }: Navigation) {
  return (
    <>
      <Group>
        {toggle("loudness.event-sounds", "settings-sound-system")}
        {() =>
          read("loudness.event-sounds") && (
            <view class="items-center py-2 gap-5">
              <view class="text-[15px]">{t("settings-sound-volume")}</view>
              <Slider
                label={t("settings-sound-system-volume")}
                current={() => read<number>("sounds.volume")}
                apply={(volume) => change({ "sounds.volume": volume })}
              />
            </view>
          )
        }
      </Group>
      {() =>
        read("loudness.event-sounds") && (
          <>
            <view class="gap-2 flex-wrap my-3">
              {visible("custom") && (
                <NavTile
                  title={t("settings-sound-custom")}
                  icon="music"
                  onClick={() => open("custom")}
                  value={() => (count() ? t("settings-sound-custom-count", { count: count() }) : "")}
                />
              )}
              {() =>
                visible("notificationSounds") &&
                read("sounds.notifications") && (
                  <NavTile
                    title={t("settings-sound-notification-apps")}
                    icon="layout-grid"
                    onClick={() => open("notificationSounds")}
                  />
                )
              }
            </view>
            <Group>
              {kinds.map(([key, sound]) => {
                const id = "settings-sound-kind-" + (key === "volume-feedback" ? "volume" : key);
                const label = t(id);
                const path = "sounds." + key;
                return row(
                  label,
                  <view class="items-center gap-4">
                    {play(sound, t(id + ".preview"))}
                    <Switch
                      label={label}
                      checked={() => read<boolean>(path)}
                      onChange={(on) => change({ [path]: on })}
                    />
                  </view>,
                );
              })}
            </Group>
          </>
        )
      }
      <Group spaced>{toggle("notifications.show-banners", "settings-home-do-not-disturb", false, true)}</Group>
    </>
  );
}

export function CustomSounds() {
  const [busy, setBusy] = createSignal("");
  const [result, setResult] = createSignal("");
  const [failure, setFailure] = createSignal<{ name: string; message: string } | null>(null);
  const disabled = () => preview() || !!busy();
  const act = (name: string, op: string, data?: object) => {
    if (disabled()) return;
    setBusy(name);
    setResult("");
    setFailure(null);
    run<SoundSet | null>(
      op,
      data,
      (out) => {
        if (out)
          setResult(
            [
              t("settings-sound-set-used", { count: out.used }),
              out.skipped.length ? t("settings-sound-set-skipped", { files: out.skipped.join(", ") }) : "",
            ]
              .join(" ")
              .trim(),
          );
      },
      () => setBusy(""),
      (message) => setFailure({ name, message }),
    );
  };
  const error = (name: string) => () =>
    failure()?.name === name && <view class="text-sm text-muted">{failure()!.message}</view>;
  return (
    <>
      <view class="items-center flex-wrap gap-3 p-4 bg-raised rounded-[16px]">
        <view class="grow w-0 min-w-[200px] flex-col gap-1">
          <view class="font-semibold text-[17px]">{t("settings-sound-set-folder")}</view>
          <view class="text-sm text-muted">{() => result() || t("settings-sound-set-folder-description")}</view>
        </view>
        {() =>
          count() > 0 && (
            <Button label={t("settings-sound-reset-all")} disabled={disabled} onClick={() => act("set", "resetAll")} />
          )
        }
        <Button
          label={t("settings-sound-set-choose")}
          disabled={disabled}
          busy={() => busy() === "set"}
          onClick={() =>
            act("set", "chooseSet", {
              title: t("settings-sound-set-choose-title"),
              names: SOUND_GROUPS.flatMap((group) => group.sounds.map((sound) => sound.name)),
            })
          }
        />
      </view>
      {error("set")}
      {SOUND_GROUPS.map((group) => (
        <>
          {heading(group.title)}
          <Group>
            {group.sounds.map(({ name, title }) => {
              const label = t(title);
              const file = () => custom()[name];
              return (
                <>
                  <view class="items-center gap-3 py-2.5">
                    <view class="grow min-w-0 flex-col gap-1">
                      <view class="text-[15px]">{label}</view>
                      <view class="text-sm text-muted truncate">
                        {() => file()?.split("/").pop() || t("settings-sound-default")}
                      </view>
                    </view>
                    {() =>
                      !!file() && (
                        <IconButton
                          icon="rotate-ccw"
                          label={t("settings-sound-reset", { sound: label })}
                          disabled={disabled}
                          onClick={() => act(name, "reset", { name })}
                        />
                      )
                    }
                    {play(name, t("settings-sound-play", { sound: label }))}
                    <Button
                      label={t("settings-sound-choose")}
                      disabled={disabled}
                      busy={() => busy() === name}
                      onClick={() => act(name, "choose", { name })}
                    />
                  </view>
                  {error(name)}
                </>
              );
            })}
          </Group>
        </>
      ))}
    </>
  );
}

export function NotificationSounds() {
  const [query, search] = createSignal("");
  const [items, setItems] = createSignal<AppSound[] | null>(null);
  const [problem, fail] = createSignal("");
  const options = ["automatic", "luft", "app", "none"].map((id) => ({
    id,
    label: t("settings-sound-app-" + (id === "app" ? "own" : id)),
  }));
  if (!preview()) run<AppSound[]>("list", undefined, setItems, undefined, fail);
  return (
    <>
      <TextField
        label={t("settings-apps-search")}
        value={query}
        onChange={search}
        leading={<Icon name="search" color={colors.muted} />}
      />
      {() => problem() && <view class="text-sm text-muted py-2">{problem()}</view>}
      {() => {
        const all = items();
        if (!all) return !problem() && !preview() && loading();
        const term = query().trim().toLocaleLowerCase();
        const shown = all.filter(({ app }) => (app.name + " " + app.id).toLocaleLowerCase().includes(term));
        if (!shown.length) return <view class="py-4 text-muted">{t("settings-apps-no-match")}</view>;
        return (
          <Group spaced>
            {shown.map((item) => {
              const { app } = item;
              const [choice, set] = createSignal(item.sound);
              return (
                <AppRow icon={app.icon ?? ""} name={app.name}>
                  {dropdown(app.name, options, choice, (sound) => {
                    fail("");
                    run(
                      "set",
                      { desktop: app.id, sound },
                      () => {
                        item.sound = sound;
                        set(sound);
                      },
                      undefined,
                      fail,
                    );
                  })}
                </AppRow>
              );
            })}
          </Group>
        );
      }}
    </>
  );
}
