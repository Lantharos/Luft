import { createSignal, createMemo, onKey } from "@lantharos/adler";
import { Button, Dialog, IconButton, TextField, t } from "@luft/kontur";
import { row, Group, Heading } from "../controls";
import { setDialog, jump } from "../sections/shared";
import { field, close, run, message } from "../connections/common";
import { type Binding, assign, bindings, collision, capture, editable, replace, shown } from "./bindings";

const report = (error: string) => message(t("settings-change-failed"), error);

function listen(title: string, initial: string[], back: () => void, accept: (v: string) => void, editing?: Binding) {
  setDialog(() => () => {
    const [invalid, warn] = createSignal(false);
    const [value, set] = createSignal<string | undefined>(undefined);
    const other = createMemo(() => collision(value() ?? "", editing));
    onKey((event) => {
      const key = capture(event);
      if (key === undefined) return;
      warn(key === null);
      set(key ?? undefined);
    });
    return (
      <Dialog
        title={title}
        size="medium"
        onClose={back}
        actions={
          <>
            <Button label={t("settings-shortcuts-cancel")} onClick={back} />
            {() => (
              <Button
                primary
                disabled={() => value() === undefined || (!!other() && !editable(other()!))}
                label={t(other() ? "settings-shortcuts-replace" : "settings-shortcuts-save")}
                onClick={() => accept(value()!)}
              />
            )}
          </>
        }
      >
        <view class="items-center justify-center h-[78px] rounded-group bg-recess text-title font-semibold">
          {() =>
            value() === undefined
              ? initial.length
                ? shown(initial)
                : t("settings-shortcuts-press-keys")
              : shown(value() ? [value()!] : [])
          }
        </view>
        <view class="text-muted text-body">
          {() =>
            invalid()
              ? t("settings-shortcuts-needs-modifier")
              : other()
                ? t("settings-shortcuts-record-taken", { name: other()!.name })
                : t("settings-shortcuts-record-description")
          }
        </view>
      </Dialog>
    );
  });
}

export function record(b: Binding, back: () => void = close) {
  listen(
    b.name,
    b.values,
    back,
    (value) => {
      const other = collision(value, b);
      replace(value, other, (fail) => assign(b, value ? [value] : [], back, fail), report);
    },
    b,
  );
}

function custom(b?: Binding) {
  const name = field("settings-shortcuts-custom-name", b?.custom?.name);
  const command = field("settings-shortcuts-custom-command", b?.custom?.command);
  const [binding, set] = createSignal(b?.custom?.binding ?? "");
  const present = () =>
    setDialog(() => () => {
      const other = createMemo(() => collision(binding(), b));
      const save = () => {
        const value = binding();
        const data = {
          kind: "custom",
          path: b?.custom?.path,
          name: name.get().trim(),
          command: command.get().trim(),
          binding: value,
        };
        replace(value, other(), (fail) => run("shortcut", data, close, undefined, fail), report);
      };
      return (
        <Dialog
          title={t(b ? "settings-shortcuts-edit" : "settings-shortcuts-add")}
          size="medium"
          onClose={close}
          actions={
            <>
              {b && (
                <Button
                  label={t("settings-shortcuts-remove")}
                  onClick={() => run("shortcut", { kind: "remove", path: b.id }, close)}
                />
              )}
              <Button label={t("settings-shortcuts-cancel")} onClick={close} />
              <Button
                primary
                label={t(b ? "settings-shortcuts-save" : "settings-shortcuts-add-button")}
                disabled={() => !name.get().trim() || !command.get().trim() || (!!other() && !editable(other()!))}
                onClick={save}
              />
            </>
          }
        >
          {name.render()}
          {command.render()}
          {jump(
            t("settings-shortcuts-custom-shortcut"),
            () =>
              listen(
                name.get() || t("settings-shortcuts-custom-shortcut"),
                binding() ? [binding()] : [],
                present,
                (v) => {
                  set(v);
                  present();
                },
                b,
              ),
            () => shown(binding() ? [binding()] : []),
          )}
          {() =>
            other() && (
              <view class="text-muted text-body">{t("settings-shortcuts-custom-taken", { name: other()!.name })}</view>
            )
          }
        </Dialog>
      );
    });
  present();
}

export function Shortcuts() {
  const [query, search] = createSignal("");
  const entries = createMemo(() =>
    bindings().sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name)),
  );
  return (
    <>
      <view class="items-center gap-3">
        <TextField label={t("settings-shortcuts-search")} value={query} onChange={search} />
        <Button label={t("settings-shortcuts-add-open")} onClick={() => custom()} />
      </view>
      {() => {
        const text = query().trim().toLocaleLowerCase();
        const groups = new Map<string, Binding[]>();
        for (const b of entries()) {
          if (
            text &&
            ![b.group, b.name, shown(b.values), b.custom?.command].join(" ").toLocaleLowerCase().includes(text)
          )
            continue;
          const items = groups.get(b.group);
          if (items) items.push(b);
          else groups.set(b.group, [b]);
        }
        if (!groups.size) return <view class="py-4 text-muted">{t("settings-shortcuts-no-match")}</view>;
        return Array.from(groups, ([title, items]) => (
          <>
            <Heading title={title} />
            <Group>
              {items.map((b) =>
                row(
                  b.name,
                  <view class="items-center gap-2" style={{ maxWidth: "62%" }}>
                    {b.changed && editable(b) && (
                      <IconButton
                        icon="rotate-ccw"
                        label={t("settings-shortcuts-reset")}
                        onClick={() => assign(b, null, () => {})}
                      />
                    )}
                    <Button
                      label={shown(b.values)}
                      disabled={!editable(b)}
                      onClick={() => (b.custom ? custom(b) : record(b))}
                    />
                  </view>,
                ),
              )}
            </Group>
          </>
        ));
      }}
    </>
  );
}
