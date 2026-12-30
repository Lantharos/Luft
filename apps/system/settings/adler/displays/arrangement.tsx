import { createMemo, createSignal, post, type Accessor } from "@lantharos/adler";
import {
  Button,
  Group,
  IconButton,
  openDialog,
  OptionTile,
  PickerDialog,
  percent,
  Section,
  SelectRow,
  SwitchRow,
  t,
  Tiles,
} from "@luft/kontur";
import { change, read } from "../shared/controls";
import { computer } from "../shared/system";
import { closest, parse, resolution, scales, tidy, type Display, type DisplayState, type Mode } from "./model";
import { Stage } from "./stage";

const SCALES_SHOWN = 6;
const turns = ["landscape", "portrait-right", "landscape-flipped", "portrait-left"];

function Scale({ values, current, choose }: { values: number[]; current: number; choose: (scale: number) => void }) {
  const start = Math.min(Math.max(values.indexOf(current) - 2, 0), Math.max(0, values.length - SCALES_SHOWN));
  const shown = values.slice(start, start + SCALES_SHOWN);
  const span = Math.max(0.01, shown.at(-1)! - shown[0]!);
  const all = () =>
    openDialog((close) => (
      <PickerDialog
        title={t("settings-display-scale")}
        options={values.map((scale) => [scale, percent(scale)] as const)}
        current={() => current}
        choose={choose}
        onClose={close}
      />
    ));
  return (
    <Section
      title={t("settings-display-scale")}
      action={
        values.length > SCALES_SHOWN && <IconButton icon="ellipsis" label={t("settings-apps-choose")} onClick={all} />
      }
    >
      <Tiles columns={SCALES_SHOWN} narrowest={110}>
        {shown.map((scale) => (
          <OptionTile label={percent(scale)} selected={() => scale === current} onClick={() => choose(scale)}>
            <view class="font-semibold" style={{ fontSize: 13 + (13 * (scale - shown[0]!)) / span }}>
              Aa
            </view>
          </OptionTile>
        ))}
      </Tiles>
    </Section>
  );
}

function TouchTaskbar({ head }: { head: Display }) {
  const off = () => read<string[]>("luft.touch-taskbar-off");
  return (
    <SwitchRow
      label={t("settings-display-touch-taskbar")}
      detail={t("settings-display-touch-taskbar-description")}
      checked={() => !off().includes(head.key)}
      onChange={(on) => {
        const others = off().filter((key) => key !== head.key);
        change({ "luft.touch-taskbar-off": on ? others : [...others, head.key] });
      }}
    />
  );
}

/** Changes stay a draft until they’re applied, since a wrong one can leave the screen dark. */
export function Arrangement({ state: [serial, rotatesItself, heads] }: { state: DisplayState }) {
  const original = heads.map(parse);
  const [draft, setDraft] = createSignal(original);
  const [selected, select] = createSignal(original.find((head) => head.enabled)!.id);
  const active = createMemo(() => draft().filter((head) => head.enabled));
  const mirrored = createMemo(
    () => active().length > 1 && active().every(({ x, y }) => x === active()[0]!.x && y === active()[0]!.y),
  );
  const common = original[0]!.modes.filter((mode) =>
    original.every((head) => head.modes.some((other) => resolution(other) === resolution(mode) && !other.variable)),
  );
  const stage = (id: string, patch: Partial<Display>) =>
    setDraft(tidy(draft().map((head) => (head.id === id ? { ...head, ...patch } : head))));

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
      draft().map((head, i) => ({ ...head, enabled: true, x: 0, y: 0, scale, mode: modes[i]!, transform: lead.transform })),
    );
  }

  function apply() {
    const lead = active()[0]!;
    const groups = mirrored()
      ? [[0, 0, lead.scale, lead.transform, active().map(({ id, mode }) => [id, mode.key])]]
      : active().map(({ id, mode, x, y, scale, transform }) => [x, y, scale, transform, [[id, mode.key]]]);
    post("settings.displays.apply", { serial, groups });
  }

  const pending = () =>
    draft() !== original && (
      <view class="items-center gap-2">
        <Button label={t("settings-display-reset")} onClick={() => setDraft(original)} />
        {!computer().preview && <Button label={t("settings-display-apply")} primary onClick={apply} />}
      </view>
    );

  return (
    <>
      <Stage displays={active} mirrored={mirrored} selected={selected} select={select} move={(id, x, y) => stage(id, { x, y })} />
      {() => {
        const head = mirrored() ? active()[0]! : draft().find(({ id }) => id === selected())!;
        const everyone = (patch: Partial<Display>) =>
          mirrored() ? setDraft(draft().map((other) => ({ ...other, ...patch }))) : stage(head.id, patch);
        const values = [...new Set([...scales(head.mode), head.scale])].sort((a, b) => a - b);
        return (
          <>
            <Section title={mirrored() ? t("settings-display-mirrored") : head.name} action={pending}>
              <Group>
                {original.length > 1 && (common.length > 0 || mirrored()) && (
                  <SwitchRow
                    label={t("settings-display-mirror")}
                    checked={mirrored}
                    onChange={(on) =>
                      on
                        ? mirror(common.find((mode) => resolution(mode) === resolution(active()[0]!.mode)) ?? common[0]!)
                        : setDraft(tidy(draft()))
                    }
                  />
                )}
                <Options {...{ original, draft, setDraft, active, mirrored, selected, select, head, common, stage, mirror }} />
                {head.enabled && !(rotatesItself && head.builtin) && (
                  <SelectRow
                    label={t("settings-display-orientation")}
                    current={() => head.transform}
                    options={turns.map((name, turn) => [turn, t("settings-display-orientation-" + name)] as const)}
                    choose={(transform) => everyone({ transform })}
                  />
                )}
                {head.enabled && !mirrored() && !head.builtin && head.direct && <TouchTaskbar head={head} />}
              </Group>
            </Section>
            {head.enabled && values.length > 1 && (
              <Scale values={values} current={head.scale} choose={(scale) => everyone({ scale })} />
            )}
          </>
        );
      }}
    </>
  );
}

interface OptionsProps {
  original: Display[];
  draft: Accessor<Display[]>;
  setDraft: (heads: Display[]) => void;
  active: Accessor<Display[]>;
  mirrored: Accessor<boolean>;
  selected: Accessor<string>;
  select: (id: string) => void;
  head: Display;
  common: Mode[];
  stage: (id: string, patch: Partial<Display>) => void;
  mirror: (mode: Mode) => void;
}

function Options({ original, draft, setDraft, active, mirrored, selected, select, head, common, stage, mirror }: OptionsProps) {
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
    if (variable) change({ "luft.variable-refresh": choice });
    if (variable !== mode.variable) use(variants.find((other) => other.hz === mode.hz && other.variable === variable)!);
  };
  return (
    <>
      {original.length > 1 && alone && (
        <SelectRow
          label={t("settings-page-display")}
          current={selected}
          options={original.map(({ id, name }) => [id, name + " · " + id] as const)}
          choose={select}
        />
      )}
      {alone && (active().length > 1 || !head.enabled) && (
        <SwitchRow
          label={t("settings-display-use")}
          checked={() => head.enabled}
          onChange={(enabled) => stage(head.id, { enabled })}
        />
      )}
      {head.enabled && active().length > 1 && alone && (
        <SelectRow
          label={t("settings-display-main")}
          current={() => active()[0]!.id}
          options={active().map(({ id, name }) => [id, name] as const)}
          choose={(id) => setDraft([draft().find((d) => d.id === id)!, ...draft().filter((d) => d.id !== id)])}
        />
      )}
      {head.enabled && (
        <SelectRow
          label={t("settings-display-resolution-title")}
          current={() => resolution(mode)}
          options={resolutions.map((size) => [size, size] as const)}
          choose={chooseResolution}
        />
      )}
      {head.enabled && alone && (
        <SelectRow
          label={t("settings-display-refresh-rate-title")}
          current={() => mode.hz}
          options={rates.map((rate) => [rate, t("settings-display-refresh-rate", { rate })] as const)}
          choose={(rate) =>
            use(
              variants.find((other) => other.hz === rate && other.variable === mode.variable) ??
                variants.find((other) => other.hz === rate)!,
            )
          }
        />
      )}
      {head.enabled && alone && variants.some((other) => other.hz === mode.hz && other.variable !== mode.variable) && (
        <SelectRow
          label={t("settings-display-variable-refresh")}
          current={() => (mode.variable ? read<string>("luft.variable-refresh") : "off")}
          options={["off", "games", "fullscreen"].map((id) => [id, t("settings-display-variable-refresh-" + id)] as const)}
          choose={chooseVariable}
        />
      )}
    </>
  );
}
