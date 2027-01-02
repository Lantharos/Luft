import { createMemo, createSignal, onKey, tone } from "@lantharos/adler";
import { app, feed, post } from "@lantharos/adler/shell";
import {
  Button,
  colors,
  Dialog,
  FigureTile,
  Icon,
  IconButton,
  openDialog,
  percentPoints,
  Section,
  Sections,
  SelectTile,
  SliderTile,
  Spread,
  t,
  Tiles,
  ToggleTile,
  type IconName,
} from "@lantharos/kontur";
import { change, pictures, read } from "../../shared/controls";
import type { DisplayState } from "../displays/model";
import { accelerator, keys } from "../keyboard/bindings";
import { power } from "../power/page";

interface Tablet {
  id: string;
  name: string;
  output: string[];
  proportions: boolean;
}

const FIRMEST = 6;
const MIDDLE = 3;
const HEFT = "com.lantharos.heft";
const tablets = feed<Tablet[]>("settings.tablets");
const displays = feed<DisplayState | null>("settings.display");

const feels = Array.from({ length: FIRMEST + 1 }, (_, i) => [
  Math.max(0, i - MIDDLE) * 25,
  Math.max(0, MIDDLE - i) * 25,
  Math.min(100, 25 * (i + 1)),
  Math.min(100, 25 * (FIRMEST + 1 - i)),
]);

function feel(name: string, id: string) {
  const current = () => {
    const curve = read<number[]>(name);
    const index = feels.findIndex((feel) => feel.every((value, i) => value === curve[i]));
    return index < 0 ? MIDDLE : index;
  };
  const format = (value: number) => {
    if (value === 0) return t("settings-pen-feel-soft");
    return value === FIRMEST ? t("settings-pen-feel-firm") : String(value + 1);
  };
  return (
    <SliderTile
      label={t(id)}
      value={current}
      onChange={(index) => change({ [name]: feels[index]! })}
      min={0}
      max={FIRMEST}
      step={1}
      format={format}
    />
  );
}

function Paper() {
  const [sheet, turn] = createSignal(0);
  const [marked, mark] = createSignal(false);
  return (
    <view
      class="relative grow min-h-[176px] rounded-group overflow-hidden items-center justify-center bg-recess"
      accessibility={{ role: "group", label: t("settings-pen-test") }}
    >
      {() =>
        !marked() && (
          <view class="text-body text-muted gap-2 items-center">
            <Icon name="pen-line" color={colors.muted} size={17} />
            {t("settings-pen-test")}
          </view>
        )
      }
      {() => {
        sheet();
        return (
          <ink
            class="absolute inset-0"
            tool={() => ({ color: tone(colors.text), width: 5, pressure: true })}
            eraser={14}
            onDrawn={() => mark(true)}
          />
        );
      }}
      {() =>
        marked() && (
          <view class="absolute top-2 right-2">
            <IconButton
              icon="eraser"
              label={t("settings-pen-clear")}
              onClick={() => {
                turn((n) => n + 1);
                mark(false);
              }}
            />
          </view>
        )
      }
    </view>
  );
}

function PenButton({ name, title, icon }: { name: string; title: string; icon: IconName }) {
  const key = "pen." + name;
  const binding = key + "-keybinding";
  const eraser = name === "eraser-button";
  const action = () => (eraser && read("pen.eraser-button-mode") !== "button" ? "erase" : read<string>(key + "-action"));
  const label = (id: string) => {
    if (id === "erase") return t("settings-pen-eraser-erases");
    if (id !== "keybinding") return t("settings-pen-action-" + id);
    return read(binding) ? keys(read(binding)) : t("settings-pen-action-keys-unset");
  };
  const save = (id: string, shortcut?: string) =>
    change({
      ...(eraser ? { "pen.eraser-button-mode": id === "erase" ? "default" : "button" } : {}),
      ...(id === "erase" ? {} : { [key + "-action"]: id }),
      ...(shortcut ? { [binding]: shortcut } : {}),
    });
  const record = () =>
    openDialog((close) => {
      onKey((event) => {
        const shortcut = accelerator(event);
        if (!shortcut) return;
        save("keybinding", shortcut);
        close();
      });
      return (
        <Dialog title={t(title)} onClose={close} actions={<Button label={t("settings-pen-cancel")} onClick={close} />}>
          <view class="text-body text-muted">{t("settings-pen-keys-description")}</view>
        </Dialog>
      );
    });
  return () => {
    const actions = [
      eraser && "erase",
      "right",
      "middle",
      !eraser && "eraser",
      "screenshot",
      app(HEFT).launchable && "notes",
      "gust",
      "back",
      "forward",
      !!tablets()?.length && "switch-monitor",
      "nothing",
      action() === "keybinding" && "keybinding",
    ].filter((id) => id !== false);
    return (
      <SelectTile
        icon={icon}
        label={t(title)}
        value={action}
        options={[...actions.map((id) => [id, label(id)] as const), ["record", t("settings-pen-action-keys")]]}
        onChange={(id) => (id === "record" ? record() : save(id))}
      />
    );
  };
}

function Drawing({ tablet: { id, name, output, proportions } }: { tablet: Tablet }) {
  const monitors = (displays()?.[2] ?? []).map(([[connector, ...identity]]) => ({
    key: identity.join(":"),
    label: identity.slice(0, 2).join(" ").trim() || connector,
    identity,
  }));
  const chosen = output.join(":");
  const all = { key: "", label: t("settings-pen-tablet-all-displays"), identity: ["", "", ""] };
  const options = [all, ...monitors];
  return (
    <Section title={name}>
      <Tiles narrowest={260}>
        <SelectTile
          icon="monitor"
          label={t("settings-pen-tablet-display")}
          value={() => (monitors.some(({ key }) => key === chosen) ? chosen : "")}
          options={options.map(({ key, label }) => [key, label] as const)}
          onChange={(key) =>
            post("settings.tablet", { id, action: "output", value: options.find((option) => option.key === key)!.identity })
          }
        />
        <ToggleTile
          icon="circle"
          label={t("settings-pen-tablet-proportions")}
          detail={t("settings-pen-tablet-proportions-description")}
          checked={() => proportions}
          onChange={(value) => post("settings.tablet", { id, action: "proportions", value })}
        />
      </Tiles>
    </Section>
  );
}

/** How the pen lies in either hand. */
function Held({ left, selected }: { left: boolean; selected: () => boolean }) {
  return (
    <view class="h-11 items-center" style={{ rotate: left ? -90 : 0 }}>
      <Icon name="pencil" size={32} color={() => (selected() ? colors.accent : colors.text)} />
    </view>
  );
}

export function Pen() {
  const pens = createMemo(() => power()?.devices.filter(({ kind }) => kind === "pen") ?? []);
  return (
    <Sections>
      <view class="flex-col gap-2">
        <Spread share={0.62}>
          <Paper />
          {pictures("pen.hand", "settings-pen-hand", ["left", "right"], (hand, selected) => (
            <Held left={hand === "left"} selected={selected} />
          ))}
          {() =>
            pens().map(({ name, charging, level }) => (
              <FigureTile
                label={name || t("settings-pen-battery")}
                value={percentPoints(level)}
                detail={charging && t("settings-pen-battery-charging")}
                fraction={() => level / 100}
                low={() => !charging && level <= 20}
              />
            ))
          }
        </Spread>
        <Tiles>
          {feel("pen.pressure-curve", "settings-pen-tip-feel")}
          {feel("pen.eraser-pressure-curve", "settings-pen-eraser-feel")}
        </Tiles>
      </view>
      <Section title={t("settings-pen-buttons")}>
        <Tiles fill columns={3} narrowest={200}>
          <PenButton name="secondary-button" title="settings-pen-upper-button" icon="chevron-up" />
          <PenButton name="button" title="settings-pen-lower-button" icon="chevron-down" />
          <PenButton name="eraser-button" title="settings-pen-eraser" icon="eraser" />
        </Tiles>
      </Section>
      {() => tablets()?.map((tablet) => <Drawing tablet={tablet} />)}
    </Sections>
  );
}
