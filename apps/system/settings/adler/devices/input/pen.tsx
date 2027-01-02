import { createMemo, createSignal, onKey, tone } from "@lantharos/adler";
import { app } from "@lantharos/adler/shell";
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
import { displays, power, setTabletDisplay, setTabletProportions, tablets, type Tablet } from "../../commands";
import { pictures } from "../../shared/controls";
import type { Ending } from "../../shared/messages";
import { change, read } from "../../shared/settings";
import { accelerator, keys } from "../keyboard/bindings";

const FIRMEST = 6;
const MIDDLE = 3;
const HEFT = "com.lantharos.heft";

const feels = Array.from({ length: FIRMEST + 1 }, (_, i) => [
  Math.max(0, i - MIDDLE) * 25,
  Math.max(0, MIDDLE - i) * 25,
  Math.min(100, 25 * (i + 1)),
  Math.min(100, 25 * (FIRMEST + 1 - i)),
]);

function feel(name: "pen.pressure-curve" | "pen.eraser-pressure-curve", label: string) {
  const current = () => {
    const curve = read(name);
    const index = feels.findIndex((feel) => feel.every((value, i) => value === curve[i]));
    return index < 0 ? MIDDLE : index;
  };
  const format = (value: number) => {
    if (value === 0) return t("settings-pen-feel-soft");
    return value === FIRMEST ? t("settings-pen-feel-firm") : String(value + 1);
  };
  return (
    <SliderTile
      label={label}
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

/** What a button of the pen can do. */
type Press = Ending<"settings-pen-action-"> | "erase" | "keybinding";

interface PenButtonProps {
  name: "button" | "secondary-button" | "eraser-button";
  title: string;
  icon: IconName;
}

function PenButton({ name, title, icon }: PenButtonProps) {
  const binding = `pen.${name}-keybinding` as const;
  const chosen = `pen.${name}-action` as const;
  const eraser = name === "eraser-button";
  const action = () => (eraser && read("pen.eraser-button-mode") !== "button" ? "erase" : read(chosen)) as Press;
  const label = (id: Press) => {
    if (id === "erase") return t("settings-pen-eraser-erases");
    if (id !== "keybinding") return t(`settings-pen-action-${id}`);
    return read(binding) ? keys(read(binding)) : t("settings-pen-action-keys-unset");
  };
  const save = (id: Press, shortcut?: string) =>
    change({
      ...(eraser ? { "pen.eraser-button-mode": id === "erase" ? "default" : "button" } : {}),
      ...(id === "erase" ? {} : { [chosen]: id }),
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
        <Dialog title={title} onClose={close} actions={<Button label={t("settings-pen-cancel")} onClick={close} />}>
          <view class="text-body text-muted">{t("settings-pen-keys-description")}</view>
        </Dialog>
      );
    });
  return () => {
    const offered: (Press | false)[] = [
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
    ];
    const actions = offered.filter((id) => id !== false);
    return (
      <SelectTile
        icon={icon}
        label={title}
        value={action}
        options={[...actions.map((id) => [id, label(id)] as const), ["record", t("settings-pen-action-keys")]]}
        onChange={(id) => (id === "record" ? record() : save(id))}
      />
    );
  };
}

function Drawing({ tablet: { id, name, display, proportions } }: { tablet: Tablet }) {
  const monitors = (displays()?.displays ?? []).map(({ key, name }) => [key, name] as const);
  return (
    <Section title={name}>
      <Tiles narrowest={260}>
        <SelectTile
          icon="monitor"
          label={t("settings-pen-tablet-display")}
          value={() => (monitors.some(([key]) => key === display) ? display : "")}
          options={[["", t("settings-pen-tablet-all-displays")], ...monitors]}
          onChange={(key) => void setTabletDisplay(id, key || null)}
        />
        <ToggleTile
          icon="circle"
          label={t("settings-pen-tablet-proportions")}
          detail={t("settings-pen-tablet-proportions-description")}
          checked={() => proportions}
          onChange={(keep) => void setTabletProportions(id, keep)}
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
          {feel("pen.pressure-curve", t("settings-pen-tip-feel"))}
          {feel("pen.eraser-pressure-curve", t("settings-pen-eraser-feel"))}
        </Tiles>
      </view>
      <Section title={t("settings-pen-buttons")}>
        <Tiles fill columns={3} narrowest={200}>
          <PenButton name="secondary-button" title={t("settings-pen-upper-button")} icon="chevron-up" />
          <PenButton name="button" title={t("settings-pen-lower-button")} icon="chevron-down" />
          <PenButton name="eraser-button" title={t("settings-pen-eraser")} icon="eraser" />
        </Tiles>
      </Section>
      {() => tablets()?.map((tablet) => <Drawing tablet={tablet} />)}
    </Sections>
  );
}
