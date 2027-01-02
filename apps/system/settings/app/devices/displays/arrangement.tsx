import { createMemo, createSignal, type Accessor, createTask } from "@lantharos/adler";
import {
  Button,
  colors,
  IconButton,
  openDialog,
  PickerDialog,
  PictureTile,
  percent,
  Section,
  SelectTile,
  t,
  Tiles,
  ToggleTile,
} from "@lantharos/kontur";
import { arrangeDisplays, computer, type Displays, type Mode, type VariableRefresh } from "../../commands";
import { change, read } from "../../shared/settings";
import { apart, closest, place, reshape, resolution, scales, turnOn, type Placement } from "./model";
import { Stage } from "./stage";

const SCALES_SHOWN = 6;
const turns = ["landscape", "portrait-right", "landscape-flipped", "portrait-left"] as const;

function Scale({ values, current, choose }: { values: number[]; current: number; choose: (scale: number) => void }) {
  const start = Math.min(Math.max(values.indexOf(current) - 2, 0), Math.max(0, values.length - SCALES_SHOWN));
  const shown = values.slice(start, start + SCALES_SHOWN);
  const span = Math.max(0.01, shown.at(-1)! - shown[0]!);
  const all = () =>
    openDialog((close) => (
      <PickerDialog
        title={t("settings-display-scale")}
        options={values.map((scale) => [scale, percent(scale)] as const)}
        value={() => current}
        onChange={choose}
        onClose={close}
      />
    ));
  return (
    <PictureTile
      label={t("settings-display-scale")}
      action={
        values.length > SCALES_SHOWN && <IconButton icon="ellipsis" label={t("settings-apps-choose")} onClick={all} />
      }
      value={() => current}
      options={shown.map((scale) => [scale, percent(scale)] as const)}
      onChange={choose}
      picture={(scale, selected) => (
        <view
          class="font-semibold"
          style={() => ({
            fontSize: 14 + (18 * (scale - shown[0]!)) / span,
            color: selected() ? colors.accent : colors.text,
          })}
        >
          Aa
        </view>
      )}
    />
  );
}

function Orientation({ current, choose }: { current: number; choose: (turn: number) => void }) {
  return (
    <PictureTile
      label={t("settings-display-orientation")}
      value={() => current}
      options={turns.map((name, turn) => [turn, t(`settings-display-orientation-${name}`)] as const)}
      onChange={choose}
      picture={(turn, selected) => (
        <view class="size-12 items-center justify-center">
          <view
            class="items-center justify-end flex-col pb-1"
            style={() => ({
              width: 46,
              height: 30,
              radius: 6,
              rotate: turn * 90,
              borderWidth: 2.5,
              borderColor: selected() ? colors.accent : colors.text,
            })}
          >
            <view
              class="w-5 rounded-full"
              style={() => ({ height: 3, background: selected() ? colors.accent : colors.text })}
            />
          </view>
        </view>
      )}
    />
  );
}

function TouchTaskbar({ head }: { head: Placement }) {
  const off = () => read("luft.touch-taskbar-off");
  return (
    <ToggleTile
      icon="hand"
      label={t("settings-display-touch-taskbar")}
      checked={() => !off().includes(head.key)}
      onChange={(on) => {
        const others = off().filter((key) => key !== head.key);
        change({ "luft.touch-taskbar-off": on ? others : [...others, head.key] });
      }}
    />
  );
}

/** Changes stay a draft until they’re applied, since a wrong one can leave the screen dark. */
export function Arrangement({ state: { serial, rotatesItself, displays } }: { state: Displays }) {
  const original = displays.map(place);
  const [draft, setDraft] = createSignal(original);
  const [selected, select] = createSignal(original.find((head) => head.enabled)!.id);
  const active = createMemo(() => draft().filter((head) => head.enabled));
  const mirrored = createMemo(
    () => active().length > 1 && active().every(({ x, y }) => x === active()[0]!.x && y === active()[0]!.y),
  );
  const common = original[0]!.modes.filter((mode) =>
    original.every((head) => head.modes.some((other) => resolution(other) === resolution(mode) && !other.variable)),
  );
  const stage = (id: string, patch: Partial<Placement>) => setDraft(reshape(draft(), id, patch));

  function mirror(wanted: Mode) {
    const lead = active()[0]!;
    const modes = draft().map(
      (head) =>
        head.modes
          .filter((mode) => resolution(mode) === resolution(wanted) && !mode.variable)
          .sort((a, b) => b.hz - a.hz)[0]!,
    );
    const scale = closest(scales(modes[0]!), lead.scale);
    setDraft(
      draft().map((head, i) => ({
        ...head,
        enabled: true,
        x: 0,
        y: 0,
        scale,
        mode: modes[i]!,
        transform: lead.transform,
      })),
    );
  }

  const applying = createTask(() => {
    const chosen = ({ id, mode }: Placement) => ({ id, mode: mode.key });
    const placed = ({ x, y, scale, transform }: Placement, displays: Placement[]) => ({
      x,
      y,
      scale,
      transform,
      displays: displays.map(chosen),
    });
    return arrangeDisplays(
      serial,
      mirrored() ? [{ ...placed(active()[0]!, active()), x: 0, y: 0 }] : active().map((head) => placed(head, [head])),
    );
  });

  const pending = () =>
    draft() !== original && (
      <view class="items-center gap-2">
        <Button label={t("settings-display-reset")} onClick={() => setDraft(original)} />
        {!computer().preview && (
          <Button
            label={t("settings-display-apply")}
            primary
            busy={applying.busy}
            onClick={() => void applying.run()}
          />
        )}
      </view>
    );

  return (
    <>
      <Stage
        displays={active}
        mirrored={mirrored}
        selected={selected}
        select={select}
        move={(id, x, y) => stage(id, { x, y })}
      />
      {() => {
        const head = mirrored() ? active()[0]! : draft().find(({ id }) => id === selected())!;
        const everyone = (patch: Partial<Placement>) =>
          mirrored() ? setDraft(draft().map((other) => ({ ...other, ...patch }))) : stage(head.id, patch);
        const values = [...new Set([...scales(head.mode), head.scale])].sort((a, b) => a - b);
        return (
          <Section title={mirrored() ? t("settings-display-mirrored") : head.name} action={pending}>
            <Options {...{ original, draft, setDraft, active, mirrored, select, head, common, stage, mirror }} />
            {values.length > 1 && (
              <Scale values={values} current={head.scale} choose={(scale) => everyone({ scale })} />
            )}
            {!(rotatesItself && head.builtin) && (
              <Orientation current={head.transform} choose={(transform) => everyone({ transform })} />
            )}
          </Section>
        );
      }}
    </>
  );
}

interface OptionsProps {
  original: Placement[];
  draft: Accessor<Placement[]>;
  setDraft: (heads: Placement[]) => void;
  active: Accessor<Placement[]>;
  mirrored: Accessor<boolean>;
  select: (id: string) => void;
  head: Placement;
  common: Mode[];
  stage: (id: string, patch: Partial<Placement>) => void;
  mirror: (mode: Mode) => void;
}

function Options({ original, draft, setDraft, active, mirrored, select, head, common, stage, mirror }: OptionsProps) {
  const { mode } = head;
  const alone = !mirrored();
  const variants = head.modes.filter((other) => resolution(other) === resolution(mode));
  const resolutions = [...new Set((alone ? head.modes : common).map(resolution))];
  const rates = [...new Set(variants.map(({ hz }) => hz))].sort((a, b) => b - a);
  const use = (next: Mode) =>
    stage(head.id, { mode: next, scale: closest(scales(next), (head.scale * next.width) / mode.width) });
  const chooseResolution = (wanted: string) => {
    if (!alone) return mirror(common.find((other) => resolution(other) === wanted)!);
    const matches = head.modes.filter((other) => resolution(other) === wanted).sort((a, b) => b.hz - a.hz);
    use(matches.find((other) => other.hz === mode.hz && other.variable === mode.variable) ?? matches[0]!);
  };
  const chooseVariable = (choice: string) => {
    const variable = choice !== "off";
    if (variable) change({ "luft.variable-refresh": choice as VariableRefresh });
    if (variable !== mode.variable) use(variants.find((other) => other.hz === mode.hz && other.variable === variable)!);
  };
  const turnOff = () => {
    stage(head.id, { enabled: false });
    select(active()[0]!.id);
  };
  const enable = (id: string) => {
    setDraft(turnOn(draft(), id));
    select(id);
  };
  return (
    <Tiles columns={3} narrowest={190} fill>
      <SelectTile
        icon="maximize"
        label={t("settings-display-resolution-title")}
        value={() => resolution(mode)}
        options={resolutions.map((size) => [size, size] as const)}
        onChange={chooseResolution}
      />
      {alone && (
        <SelectTile
          icon="gauge"
          label={t("settings-display-refresh-rate-title")}
          value={() => mode.hz}
          options={rates.map((rate) => [rate, t("settings-display-refresh-rate", { rate })] as const)}
          onChange={(rate) =>
            use(
              variants.find((other) => other.hz === rate && other.variable === mode.variable) ??
                variants.find((other) => other.hz === rate)!,
            )
          }
        />
      )}
      {alone && variants.some((other) => other.hz === mode.hz && other.variable !== mode.variable) && (
        <SelectTile
          icon="audio-waveform"
          label={t("settings-display-variable-refresh")}
          value={() => (mode.variable ? read("luft.variable-refresh") : "off")}
          options={(["off", "games", "fullscreen"] as const).map(
            (id) => [id, t(`settings-display-variable-refresh-${id}`)] as const,
          )}
          onChange={chooseVariable}
        />
      )}
      {active().length > 1 && alone && (
        <SelectTile
          icon="monitor"
          label={t("settings-display-main")}
          value={() => active()[0]!.id}
          options={active().map(({ id, name }) => [id, name] as const)}
          onChange={(id) => setDraft([draft().find((d) => d.id === id)!, ...draft().filter((d) => d.id !== id)])}
        />
      )}
      {original.length > 1 && (common.length > 0 || !alone) && (
        <ToggleTile
          icon="copy"
          label={t("settings-display-mirror")}
          checked={mirrored}
          onChange={(on) =>
            on
              ? mirror(common.find((mode) => resolution(mode) === resolution(active()[0]!.mode)) ?? common[0]!)
              : setDraft(apart(draft(), original))
          }
        />
      )}
      {alone && active().length > 1 && (
        <ToggleTile icon="power" label={t("settings-display-use")} checked={() => true} onChange={turnOff} />
      )}
      {alone && !head.builtin && head.direct && <TouchTaskbar head={head} />}
      {alone &&
        draft()
          .filter(({ enabled }) => !enabled)
          .map(({ id, name }) => (
            <ToggleTile icon="monitor-x" label={name} checked={() => false} onChange={() => enable(id)} />
          ))}
    </Tiles>
  );
}
