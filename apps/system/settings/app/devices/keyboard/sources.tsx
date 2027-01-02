import { createMemo, createSignal, open } from "@lantharos/adler";
import { app } from "@lantharos/adler/shell";
import {
  Button,
  colors,
  Group,
  Icon,
  LinkRow,
  MenuButton,
  openDialog,
  PickerDialog,
  Row,
  Section,
  Showcase,
  t,
  TextField,
  type IconName,
  type MenuGroups,
} from "@lantharos/kontur";
import { computer, inputMethods, keyboardLayouts } from "../../commands";
import { change, read } from "../../shared/settings";
import { allowedPath } from "../../shell/visibility";
import { Keycaps } from "../input/drawings";
import { bindings, shown } from "./bindings";
import { record } from "./shortcuts";
import { fromLayout, fromMethod, type Source } from "./source";

const SWITCH = "org.gnome.desktop.wm.keybindings/switch-input-source";

const sources = () => read("sources.sources");
const save = (next: [string, string][]) => change({ "sources.sources": next });
const keyOf = (type: string, id: string) => type + ":" + id;
const editorInstalled = () => !computer().preview && app("com.lantharos.keyboards").launchable;

function add(options: Source[]) {
  openDialog((close) => (
    <PickerDialog
      title={t("settings-keyboard-add-source")}
      value={() => null}
      options={options.map(({ name }, i) => [i, name] as const)}
      leading={(i) => (
        <Icon name={options[i]!.type === "ibus" ? "languages" : "keyboard"} size={18} color={colors.muted} />
      )}
      onChange={(i) => save([...sources(), [options[i]!.type, options[i]!.id]])}
      onClose={close}
    />
  ));
}

export function InputSources() {
  const [test, type] = createSignal("");
  const catalog = createMemo(() => {
    const known = [...(keyboardLayouts() ?? []).map(fromLayout), ...(inputMethods() ?? []).map(fromMethod)];
    return new Map(known.map((source) => [keyOf(source.type, source.id), source]));
  });
  const available = createMemo(() => {
    const used = new Set(sources().map(([type, id]) => keyOf(type, id)));
    return [...catalog().values()].filter(({ type, id }) => !used.has(keyOf(type, id)));
  });
  const actions = (index: number, link?: string | null): MenuGroups => {
    const items = sources();
    const move = (by: number) => {
      const next = [...items];
      [next[index], next[index + by]] = [next[index + by]!, next[index]!];
      save(next);
    };
    return [
      link && editorInstalled()
        ? [{ label: t("settings-keyboard-source-edit"), icon: "pencil", onClick: () => open(link) }]
        : [],
      items.length > 1
        ? [
            {
              label: t("settings-keyboard-source-up"),
              icon: "arrow-up",
              disabled: index === 0,
              onClick: () => move(-1),
            },
            {
              label: t("settings-keyboard-source-down"),
              icon: "arrow-down",
              disabled: index === items.length - 1,
              onClick: () => move(1),
            },
            {
              label: t("settings-keyboard-source-remove"),
              icon: "trash-2",
              destructive: true,
              onClick: () => save(items.filter((_, i) => i !== index)),
            },
          ]
        : [],
    ];
  };
  const switching = () => {
    const binding =
      sources().length > 1 && allowedPath("input/shortcuts") && bindings().find(({ id }) => id === SWITCH);
    return (
      binding && (
        <LinkRow
          label={t("settings-keyboard-switch-source")}
          value={shown(binding.values)}
          onClick={() => record(binding)}
        />
      )
    );
  };
  return (
    <Section
      title={t("settings-keyboard-sources")}
      action={() =>
        available().length > 0 && (
          <Button icon="plus" label={t("settings-keyboard-add-source-button")} onClick={() => add(available())} />
        )
      }
    >
      <Showcase picture={<Keycaps size={1.4} />}>
        {() =>
          sources().map(([type, id], index) => {
            const source = catalog().get(keyOf(type, id));
            const name = source?.name ?? id;
            const changeable = sources().length > 1 || (source?.link && editorInstalled());
            return (
              <Row icon={type === "ibus" ? "languages" : "keyboard"} label={name}>
                {changeable && <MenuButton icon="ellipsis" label={name} groups={() => actions(index, source?.link)} />}
              </Row>
            );
          })
        }
        {switching}
        <view class="px-3.5 py-2">
          <TextField
            label={t("settings-test-typing")}
            placeholder={t("settings-test-typing")}
            value={test}
            onChange={type}
          />
        </view>
      </Showcase>
    </Section>
  );
}

export function OwnLayouts() {
  const layout = () => sources().find(([type]) => type === "xkb")?.[1] ?? "us";
  const row = (id: "layout" | "method" | "open", icon: IconName, link: () => string) => (
    <LinkRow icon={icon} label={t(`settings-keyboard-own-${id}`)} onClick={() => open(link())} />
  );
  return () =>
    editorInstalled() && (
      <Section title={t("settings-keyboard-own")}>
        <Group>
          {row("layout", "keyboard", () => "luft-keyboards:layout/new?from=" + encodeURIComponent(layout()))}
          {row("method", "languages", () => "luft-keyboards:method/new")}
          {row("open", "type", () => "luft-keyboards:")}
        </Group>
      </Section>
    );
}
