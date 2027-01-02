import { createMemo, createSignal, inhibitShortcuts, onKey, createTask } from "@lantharos/adler";
import {
  Button,
  Dialog,
  Empty,
  Group,
  IconButton,
  LinkRow,
  openDialog,
  Row,
  SearchField,
  Section,
  Sections,
  t,
} from "@lantharos/kontur";
import { removeCustomShortcut, saveCustomShortcut } from "../../commands";
import { Action } from "../../shared/dialogs";
import { field } from "../../shared/form";
import { bindings, capture, collision, editable, replace, shown, type Binding } from "./bindings";

interface ListenOptions {
  title: string;
  initial: string[];
  /** What’s being changed, which may keep its own shortcut. */
  editing?: Binding;
  accept: (keys: string) => void | Promise<void>;
}

/** Waits for keys to be pressed. Escape closes it without a change. */
function listen({ title, initial, editing, accept }: ListenOptions) {
  openDialog((close) => {
    const [invalid, warn] = createSignal(false);
    const [value, set] = createSignal<string | undefined>(undefined);
    const other = createMemo(() => collision(value() ?? "", editing));
    const accepting = createTask(async () => {
      await accept(value()!);
      close();
    });
    inhibitShortcuts();
    onKey((event) => {
      const keys = capture(event);
      if (keys === undefined) return;
      warn(keys === null);
      set(keys ?? undefined);
    });
    const picture = () => {
      const keys = value();
      if (keys !== undefined) return shown(keys ? [keys] : []);
      return initial.length ? shown(initial) : t("settings-shortcuts-press-keys");
    };
    const help = () => {
      if (invalid()) return t("settings-shortcuts-needs-modifier");
      const taken = other();
      return taken
        ? t("settings-shortcuts-record-taken", { name: taken.name })
        : t("settings-shortcuts-record-description");
    };
    return (
      <Dialog
        title={title}
        size="medium"
        onClose={close}
        actions={
          <>
            <Button label={t("settings-shortcuts-cancel")} onClick={close} />
            {() => {
              const taken = other();
              return (
                <Button
                  primary
                  disabled={() => value() === undefined || (!!taken && !editable(taken))}
                  label={t(taken ? "settings-shortcuts-replace" : "settings-shortcuts-save")}
                  busy={accepting.busy}
                  onClick={() => void accepting.run()}
                />
              );
            }}
          </>
        }
      >
        <view class="items-center justify-center h-20 rounded-group bg-recess text-title font-semibold">{picture}</view>
        <view class="text-body text-muted">{help}</view>
      </Dialog>
    );
  });
}

export function record(binding: Binding) {
  listen({
    title: binding.name,
    initial: binding.values,
    editing: binding,
    accept: (keys) => replace(keys, collision(keys, binding), () => binding.assign(keys ? [keys] : [])),
  });
}

function editCustom(existing?: Binding) {
  openDialog((close) => {
    const custom = existing?.custom;
    const name = field(t("settings-shortcuts-custom-name"), custom?.name);
    const command = field(t("settings-shortcuts-custom-command"), custom?.command);
    const [keys, set] = createSignal(custom?.accelerator ?? "");
    const other = createMemo(() => collision(keys(), existing));
    const ready = () => !!name.get() && !!command.get() && (!other() || editable(other()!));
    const save = async () => {
      await replace(keys(), other(), () => saveCustomShortcut(custom?.path ?? null, name.get(), command.get(), keys()));
      close();
    };
    const choose = () =>
      listen({
        title: name.get() || t("settings-shortcuts-custom-shortcut"),
        initial: keys() ? [keys()] : [],
        editing: existing,
        accept: set,
      });
    return (
      <Dialog
        title={t(existing ? "settings-shortcuts-edit" : "settings-shortcuts-add")}
        size="medium"
        onClose={close}
        actions={
          <>
            {existing && (
              <Action
                destructive
                label={t("settings-shortcuts-remove")}
                onClick={() => removeCustomShortcut(existing.id).then(close)}
              />
            )}
            <Button label={t("settings-shortcuts-cancel")} onClick={close} />
            <Action
              primary
              label={t(existing ? "settings-shortcuts-save" : "settings-shortcuts-add-button")}
              disabled={() => !ready()}
              onClick={save}
            />
          </>
        }
      >
        {name.render(undefined, true)}
        {command.render()}
        <Group>
          <LinkRow
            label={t("settings-shortcuts-custom-shortcut")}
            detail={() => {
              const taken = other();
              return taken && t("settings-shortcuts-custom-taken", { name: taken.name });
            }}
            value={() => shown(keys() ? [keys()] : [])}
            onClick={choose}
          />
        </Group>
      </Dialog>
    );
  });
}

function BindingRow({ binding }: { binding: Binding }) {
  const { name, changed, values, custom } = binding;
  const allowed = editable(binding);
  return (
    <Row label={name}>
      {changed && allowed && (
        <IconButton icon="rotate-ccw" label={t("settings-shortcuts-reset")} onClick={() => void binding.assign(null)} />
      )}
      <Button
        label={shown(values)}
        disabled={!allowed}
        onClick={() => (custom ? editCustom(binding) : record(binding))}
      />
    </Row>
  );
}

export function Shortcuts() {
  const [query, search] = createSignal("");
  const entries = createMemo(() =>
    bindings()
      .sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name))
      .map((binding) => ({
        binding,
        text: [binding.group, binding.name, shown(binding.values), binding.custom?.command]
          .join(" ")
          .toLocaleLowerCase(),
      })),
  );
  const groups = createMemo(() => {
    const term = query().trim().toLocaleLowerCase();
    const found = entries().filter(({ text }) => text.includes(term));
    return Map.groupBy(found, ({ binding }) => binding.group);
  });
  return (
    <view class="flex-col gap-5">
      <view class="items-center gap-2">
        <SearchField label={t("settings-shortcuts-search")} value={query} onChange={search} />
        <Button icon="plus" label={t("settings-shortcuts-add-open")} onClick={() => editCustom()} />
      </view>
      {() =>
        groups().size ? (
          <Sections>
            {Array.from(groups(), ([title, found]) => (
              <Section title={title}>
                <Group>
                  {found.map(({ binding }) => (
                    <BindingRow binding={binding} />
                  ))}
                </Group>
              </Section>
            ))}
          </Sections>
        ) : (
          <Empty icon="search" title={t("settings-shortcuts-no-match", { query: query() })} />
        )
      }
    </view>
  );
}
