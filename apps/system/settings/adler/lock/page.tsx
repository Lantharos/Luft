import { createEffect, post, onCleanup, createMemo, createSignal, motion, type Accessor } from "@lantharos/adler";
import { Button, Icon, Spinner, colors, enter, percent, t } from "@luft/porcelain";
import {
  faces,
  materials,
  parts,
  places,
  type Face,
  type Part,
  type Place,
} from "../../src/lib/panels/personalization/appearance/lock/options";
import { Group, change, read, row, segments, select, toggle } from "../controls";
import { Slider } from "../devices/brightness";
import { run } from "../connections/common";
import { computer } from "../sections/shared";
import { optionTiles } from "../visual/navigation";
import { picture, LockPicture, placement, placeKey } from "./preview";
import { Widgets } from "./widgets";
import { chooseColor } from "./color";

const sections = ["clock", "picture", "widgets", "layout"] as const;
const label = (key: string) => t("settings-lock-" + key);

export function LockScreen() {
  const [tab, selectTab] = createSignal<string>("clock");
  const [signIn, showSignIn] = createSignal(false);
  const [width, resize] = createSignal(432);
  const content = () => {
    switch (tab()) {
      case "clock":
        return <Clock />;
      case "picture":
        return <Picture />;
      case "widgets":
        return <Widgets />;
      case "layout":
        return <Layout showSignIn={showSignIn} />;
    }
  };
  return (
    <view class="flex-col gap-4">
      <view class="flex-col gap-4 items-center">
        <view
          class="w-full overflow-hidden rounded-[20px] bg-recess"
          onLayout={(w) => resize(w)}
          style={() => ({ maxWidth: 432, height: (width() * 9) / 16 })}
        >
          <LockPicture signIn={() => tab() === "layout" && signIn()} />
        </view>
        {segments(
          t("settings-page-lock"),
          tab,
          sections.map((id) => [id, label(id)]),
          (value) => selectTab(String(value)),
        )}
      </view>
      {() => (
        <view class="flex-col" style={enter(0, 5, 1, 170)}>
          {content()}
        </view>
      )}
    </view>
  );
}

function Clock() {
  const names = Object.keys(faces) as Face[];
  const size = () => read<number>("luft.lock-screen-clock-size");
  const color = () => read<string>("luft.lock-screen-clock-color");
  const setColor = (next: string) => change({ "luft.lock-screen-clock-color": next });
  return (
    <>
      {optionTiles(
        names.map((value) => ({ value, label: label(value) })),
        () => read<Face>("luft.lock-screen-clock"),
        (value) => change({ "luft.lock-screen-clock": value }),
        (face) => (
          <view class="h-12 items-center justify-center">
            <view
              class="text-center tabular-nums"
              style={{
                fontFamily: faces[face].family,
                fontSize: faces[face].height * 0.84,
                fontWeight: faces[face].weight,
                tracking: faces[face].tracking,
              }}
            >
              {face === "stacked" ? "10\n24" : "10:24"}
            </view>
          </view>
        ),
      )}
      <Group spaced>
        <view class="items-center h-[56px] gap-4">
          <view class="text-[15px] font-medium">{label("size")}</view>
          <Slider
            label={label("size")}
            current={size}
            min={0.3}
            max={1}
            step={0.05}
            apply={(n) => change({ "luft.lock-screen-clock-size": n })}
          />
          <view class="tabular-nums text-sm text-muted w-[56px] text-right">{() => percent(size())}</view>
        </view>
        {row(
          label("color"),
          <view class="items-center gap-2">
            <Button label={label("auto")} disabled={() => !color()} onClick={() => setColor("")} />
            <view
              class="items-center gap-2 px-3.5 h-9 bg-raised hover:bg-hover rounded-[11px]"
              onClick={() => chooseColor(color() || "#f8f5eb", setColor)}
              accessibility={{ role: "button", label: label("custom") }}
            >
              <view class="size-4 rounded-full" style={() => ({ background: color() || colors.text })} />
              <view class="text-sm font-medium">{label("custom")}</view>
            </view>
          </view>,
        )}
        {select("luft.lock-screen-date", "settings-lock-date", ["above", "below"], "settings-lock")}
      </Group>
    </>
  );
}

type PictureChoice = { uri: string; shown: string };
function Picture() {
  const path = createMemo(picture);
  const dark = createMemo(() => read("interface.color-scheme") === "prefer-dark");
  createEffect(() => post("settings.lock.samples", path() ? { picture: path(), dark: dark() } : null));
  onCleanup(() => post("settings.lock.samples", null));
  const [busy, setBusy] = createSignal("");
  const selected = () => read<string>("luft.lock-screen-picture");
  const save = ({ uri, shown }: PictureChoice) =>
    change({ "luft.lock-screen-picture-shown": shown, "luft.lock-screen-picture": uri });
  const source = (kind: string, title: string, icon: string, active: Accessor<boolean>) => {
    const disabled = () => !!busy() || (kind !== "desktop" && computer().preview);
    return (
      <view
        class="grow min-w-0 items-center justify-center px-3 gap-2 h-10 rounded-xl"
        style={() => ({
          background: active() ? colors.selected : colors.raised,
          hover: { background: colors.hover },
          opacity: disabled() ? 0.55 : 1,
        })}
        accessibility={() => ({ role: "button", label: title, checked: active(), disabled: disabled() })}
        onClick={() => {
          if (disabled()) return;
          if (kind === "desktop") return save({ uri: "", shown: "" });
          setBusy(kind);
          run<PictureChoice | null>(
            "picture",
            { kind },
            (result) => {
              if (result) save(result);
            },
            () => setBusy(""),
          );
        }}
      >
        {() => (busy() === kind ? <Spinner /> : <Icon name={active() ? "check" : icon} size={17} />)}
        <view class="text-sm font-medium truncate">{title}</view>
      </view>
    );
  };
  const material = () => read<string>("luft.lock-screen-material");
  return (
    <view class="flex-col gap-3">
      <view class="gap-2 flex-wrap">
        {source("desktop", label("wallpaper"), "monitor", () => !selected())}
        {source("picture", label("photo"), "image", () => !!selected() && !selected().endsWith("/"))}
        {source("folder", label("folder"), "folder", () => selected().endsWith("/"))}
      </view>
      {optionTiles(
        materials.map((value) => ({
          value,
          label: ["luca", "maris", "rina"].includes(value) ? t("settings-appearance-glass-" + value) : label(value),
        })),
        material,
        (value) => change({ "luft.lock-screen-material": value }),
        (value) => (
          <image class="w-full h-12 rounded-[9px]" src={"frame:settings.lock." + value} fit="cover" />
        ),
        3,
      )}
      {() =>
        material() !== "clear" && (
          <Group>
            {select("luft.lock-screen-transition", "settings-lock-transition", ["fade", "slide"], "settings-lock")}
          </Group>
        )
      }
    </view>
  );
}

function Layout({ showSignIn }: { showSignIn: (show: boolean) => void }) {
  const move = (part: Part, place: Place) => {
    showSignIn(part === "sign-in");
    const displaced = parts.find((item) => placement(item) === place);
    if (displaced === part) return;
    const changes: Record<string, string> = { [placeKey(part)]: place };
    if (displaced) changes[placeKey(displaced)] = placement(part);
    change(changes);
  };
  return (
    <>
      <view class="gap-3 mb-3">
        {parts.map((part) => {
          const current = createMemo(() => placement(part));
          return (
            <view
              class="grow w-0 flex-col gap-3 rounded-[18px] bg-raised p-4 items-center"
              accessibility={{ role: "group", label: label(part) }}
            >
              <view class="flex-col gap-1 w-full" style={{ maxWidth: 150 }}>
                {[0, 3, 5].map((first, i) => (
                  <view class="gap-1">
                    {places.slice(first, first + (i === 0 ? 3 : 2)).map((place) => {
                      const active = () => current() === place;
                      return (
                        <view
                          class="grow w-0 h-[26px] rounded-[7px] justify-center items-center"
                          style={() => ({
                            background: active() ? colors.accent : colors.hover,
                            hover: active() ? undefined : { background: colors.selected },
                            settle: "snappy",
                          })}
                          accessibility={() => ({ role: "button", label: label(place), checked: active() })}
                          onClick={() => move(part, place)}
                        >
                          {() =>
                            active() && (
                              <view
                                class="size-1.5 rounded-full"
                                style={{
                                  background: colors.accentText,
                                  layoutId: motion() === "full" ? "lock-position-" + part : undefined,
                                }}
                              />
                            )
                          }
                        </view>
                      );
                    })}
                    {i > 0 && <view class="grow w-0" />}
                  </view>
                ))}
              </view>
              <view class="text-sm font-medium">{label(part)}</view>
            </view>
          );
        })}
      </view>
      <Group>
        {toggle("notifications.show-in-lock-screen", "settings-lock-show-notifications")}
        {() =>
          read("notifications.show-in-lock-screen") && toggle("luft.lock-screen-content", "settings-lock-show-content")
        }
      </Group>
    </>
  );
}
