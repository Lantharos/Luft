import { allowedPath } from "../visibility";
import { app, createMemo, createSignal, feed, open } from "@lantharos/adler";
import { Button, Icon, IconButton, TextField, t } from "@luft/porcelain";
import type { InputMethod, Layout } from "../../src/lib/bindings";
import { fromLayout, fromMethod, type Source } from "../../src/lib/panels/devices/input/keyboard/sources";
import { change, Group, heading, read, row } from "../controls";
import { chooseOption, jump, computer } from "../sections/shared";
import { NavTile } from "../visual/navigation";
import { close } from "../connections/common";
import { bindings, shown } from "./bindings";
import { record } from "./shortcuts";

const sources = () => read<[string, string][]>("sources.sources");
const installed = () => !computer().preview && app("com.lantharos.keyboards").launchable;
const launch = (link: string) => () => open(link);

function add(options: Source[]) {
  chooseOption(
    t("settings-keyboard-add-source"),
    options.map(({ name }, id) => ({ id, label: name })),
    () => null,
    (index) => {
      const { type, id } = options[index];
      change({ "sources.sources": [...sources(), [type, id]] });
    },
    {
      icon: (id) => <Icon name={options[id].type === "ibus" ? "languages" : "keyboard"} size={18} />,
      search: t("settings-keyboard-add-source-search"),
    },
  );
}

export function InputSources() {
  const [test, type] = createSignal("");
  const label = t("settings-test-typing");
  return (
    <>
      <Inputs />
      <view class="mt-3 mb-2">
        <TextField
          value={test}
          onChange={type}
          label={label}
          placeholder={label}
          leading={<Icon name="keyboard" size={18} />}
          trailing={() => test() && <IconButton label={t("settings-clear-typing")} icon="x" onClick={() => type("")} />}
        />
      </view>
    </>
  );
}

function Inputs() {
  const layouts = feed<[Layout[], InputMethod[]]>("settings.layouts");
  const catalog = createMemo(() => {
    const [layoutsList, methods] = layouts() ?? [[], []];
    return [...layoutsList.map(fromLayout), ...methods.map(fromMethod)];
  });
  const move = (index: number, direction: number) => {
    const next = [...sources()];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    change({ "sources.sources": next });
  };
  return () => {
    const items = sources();
    const active = new Set(items.map(([type, id]) => type + ":" + id));
    const options = catalog().filter((item) => !active.has(item.type + ":" + item.id));
    const canEdit = installed();
    return (
      <>
        {heading(
          "settings-keyboard-sources",
          options.length > 0 && (
            <Button label={t("settings-keyboard-add-source-button")} onClick={() => add(options)} />
          ),
        )}
        {items.length > 0 && (
          <Group>
            {items.map(([type, id], i) => {
              const item = catalog().find((item) => item.id === id && item.type === type);
              return row(
                item?.name ?? id,
                <view class="gap-1 items-center">
                  {canEdit && item?.link && (
                    <IconButton icon="pencil" label={t("settings-keyboard-source-edit")} onClick={launch(item.link)} />
                  )}
                  {items.length > 1 && (
                    <>
                      <IconButton
                        icon="arrow-up"
                        label={t("settings-keyboard-source-up")}
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                      />
                      <IconButton
                        icon="arrow-down"
                        label={t("settings-keyboard-source-down")}
                        disabled={i === items.length - 1}
                        onClick={() => move(i, 1)}
                      />
                      <IconButton
                        icon="x"
                        label={t("settings-keyboard-source-remove")}
                        onClick={() => change({ "sources.sources": items.filter((_, n) => n !== i) })}
                      />
                    </>
                  )}
                </view>,
              );
            })}
            {items.length > 1 &&
              allowedPath("input/shortcuts") &&
              (() => {
                const binding = bindings().find(
                  (item) => item.id === "org.gnome.desktop.wm.keybindings/switch-input-source",
                );
                return (
                  binding &&
                  jump(t("settings-keyboard-switch-source"), () => record(binding, close), shown(binding.values))
                );
              })}
          </Group>
        )}
      </>
    );
  };
}

export function OwnLayouts() {
  const layout = () => sources().find(([type]) => type === "xkb")?.[1] ?? "us";
  return () =>
    installed() && (
      <>
        {heading("settings-keyboard-own")}
        <view class="gap-2 flex-wrap">
          <NavTile
            icon="keyboard"
            title={t("settings-keyboard-own-layout")}
            onClick={() => open("luft-keyboards:layout/new?from=" + encodeURIComponent(layout()))}
          />
          <NavTile
            icon="languages"
            title={t("settings-keyboard-own-method")}
            onClick={launch("luft-keyboards:method/new")}
          />
          <NavTile icon="type" title={t("settings-keyboard-own-open")} onClick={launch("luft-keyboards:")} />
        </view>
      </>
    );
}
