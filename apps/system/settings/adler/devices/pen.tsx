import { app, feed, onKey, post } from "@lantharos/adler";
import { Button, Dialog, percentPoints, t } from "@luft/porcelain";
import { close } from "../connections/common";
import { change, Group, heading, read, row } from "../controls";
import { accelerator, keys } from "../keyboard/bindings";
import type { DisplayState } from "../sections/displays";
import { chooseOption, jump, setDialog } from "../sections/shared";
import { toggleTile } from "../visual/choices";
import { power } from "./power";
import { valueCard } from "./tiles";

interface Tablet {
  id: string;
  name: string;
  output: string[];
  proportions: boolean;
}

const tablets = feed<Tablet[]>("settings.tablets");
const displays = feed<DisplayState | null>("settings.display");

function mapping({ id, name, output, proportions }: Tablet) {
  const monitors = (displays()?.[2] ?? []).map(([[connector, ...identity]]) => ({
    id: identity.join(":"),
    label: identity.slice(0, 2).join(" ").trim() || connector,
    identity,
  }));
  const all = { id: "", label: t("settings-pen-tablet-all-displays"), identity: ["", "", ""] };
  const current = monitors.find((monitor) => monitor.id === output.join(":")) ?? all;
  const options = [all, ...monitors];
  const title = t("settings-pen-tablet-choose", { name });
  const choose = () =>
    chooseOption(
      title,
      options,
      () => current.id,
      (selected) => {
        const value = options.find((option) => option.id === selected)!.identity;
        post("settings.tablet", { id, action: "output", value });
      },
    );
  return (
    <view class="gap-3 flex-wrap mb-3">
      <view class="grow w-0 min-w-[180px] flex-col rounded-[18px] px-4 bg-raised justify-center">
        {jump(title, choose, current.label)}
      </view>
      {toggleTile(
        "settings-pen-tablet-proportions",
        "frame",
        () => proportions,
        (value) => post("settings.tablet", { id, action: "proportions", value }),
        "settings-pen-tablet-proportions-description",
      )}
    </view>
  );
}

export function PenDevices() {
  return (
    <>
      {() => {
        const pens = power()?.devices.filter((item) => item.kind === "pen");
        return (
          !!pens?.length && (
            <Group spaced>
              {pens.map((item) =>
                row(
                  item.name || t("settings-pen-battery"),
                  [item.charging && t("settings-pen-battery-charging"), percentPoints(item.level)]
                    .filter(Boolean)
                    .join(" · "),
                ),
              )}
            </Group>
          )
        );
      }}
      {() => {
        const items = tablets();
        return !!items?.length && [heading("settings-pen-tablets"), items.map(mapping)];
      }}
    </>
  );
}

function penButton(name: string, title: string, icon: string) {
  const key = "pen." + name;
  const binding = key + "-keybinding";
  const eraser = name === "eraser-button";
  const action = () => (eraser && read("pen.eraser-button-mode") !== "button" ? "erase" : read<string>(key + "-action"));
  const label = (id: string) =>
    id === "erase" ? t("settings-pen-eraser-erases") : t("settings-pen-action-" + (id === "keybinding" ? "keys" : id));
  const current = () =>
    action() === "keybinding"
      ? read<string>(binding)
        ? keys(read(binding))
        : t("settings-pen-action-keys-unset")
      : label(action());
  const save = (id: string, shortcut?: string) => {
    change({
      ...(eraser ? { "pen.eraser-button-mode": id === "erase" ? "default" : "button" } : {}),
      ...(id === "erase" ? {} : { [key + "-action"]: id }),
      ...(shortcut ? { [binding]: shortcut } : {}),
    });
  };
  const record = () =>
    setDialog(() => () => {
      onKey((event) => {
        const shortcut = accelerator(event);
        if (shortcut) {
          save("keybinding", shortcut);
          close();
        }
      });
      return (
        <Dialog title={t(title)} onClose={choose} actions={<Button label={t("settings-pen-back")} onClick={choose} />}>
          <view>{t("settings-pen-keys-description")}</view>
        </Dialog>
      );
    });
  const choose = () => {
    const options = [
      ...(eraser ? ["erase"] : []),
      "right",
      "middle",
      ...(!eraser ? ["eraser"] : []),
      "screenshot",
      ...(app("com.lantharos.heft").launchable ? ["notes"] : []),
      "gust",
      "back",
      "forward",
      ...(tablets()?.length ? ["switch-monitor"] : []),
      "keybinding",
      "nothing",
    ];
    chooseOption(
      t(title),
      options.map((id) => ({ id, label: label(id) })),
      () => (action() === "keybinding" ? null : action()),
      (id) => (id === "keybinding" ? record() : save(id)),
    );
  };
  return valueCard(title, icon, current, choose);
}

export function PenButtons() {
  return (
    <>
      {heading("settings-pen-buttons")}
      <view class="flex-wrap gap-3">
        {penButton("secondary-button", "settings-pen-upper-button", "pen-line")}
        {penButton("button", "settings-pen-lower-button", "pen-line")}
        {penButton("eraser-button", "settings-pen-eraser", "eraser")}
      </view>
    </>
  );
}
