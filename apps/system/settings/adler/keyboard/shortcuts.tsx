import { createSignal, createMemo, onKey } from "@lantharos/adler";
import { Button, Dialog, IconButton, TextField, t } from "@luft/porcelain";
import { row } from "../controls";
import { setDialog, jump } from "../sections/shared";
import { field, close, run, scroll, message } from "../connections/common";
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
        width={512}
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
        <view class="items-center justify-center h-[78px] rounded-[14px] bg-recess text-xl font-semibold">
          {() =>
            value() === undefined
              ? initial.length
                ? shown(initial)
                : t("settings-shortcuts-press-keys")
              : shown(value() ? [value()!] : [])
          }
        </view>
        <view class="text-muted text-sm">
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

export function record(b: Binding, back: () => void = shortcuts) {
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
        replace(value, other(), (fail) => run("shortcut", data, shortcuts, undefined, fail), report);
      };
      return (
        <Dialog
          title={t(b ? "settings-shortcuts-edit" : "settings-shortcuts-add")}
          width={525}
          onClose={shortcuts}
          actions={
            <>
              {b && (
                <Button
                  label={t("settings-shortcuts-remove")}
                  onClick={() => run("shortcut", { kind: "remove", path: b.id }, shortcuts)}
                />
              )}
              <Button label={t("settings-shortcuts-cancel")} onClick={shortcuts} />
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
            "keyboard",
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
            other() && <view class="text-muted text-sm">{t("settings-shortcuts-custom-taken", { name: other()!.name })}</view>
          }
        </Dialog>
      );
    });
  present();
}

export function shortcuts() {
  setDialog(() => () => {
    const [query, search] = createSignal("");
    const [page, setPage] = createSignal(0);
    const entries = createMemo(bindings);
    const results = createMemo(() => {
      const text = query().trim().toLocaleLowerCase();
      return entries()
        .filter(
          (b) => !text || [b.group, b.name, shown(b.values), b.custom?.command].join(" ").toLocaleLowerCase().includes(text),
        )
        .sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
    });
    const limit = 28;
    const pages = () => Math.ceil(results().length / limit);
    return (
      <Dialog
        title={t("settings-shortcuts-title")}
        width={650}
        onClose={close}
        actions={
          <>
            {() =>
              pages() > 1 && (
                <view class="items-center gap-3">
                  <IconButton
                    icon="chevron-left"
                    label={t("settings-cursors-previous")}
                    disabled={() => page() === 0}
                    onClick={() => setPage((n) => n - 1)}
                  />
                  <view class="text-sm text-muted">{() => page() + 1 + " / " + pages()}</view>
                  <IconButton
                    icon="chevron-right"
                    label={t("settings-cursors-next")}
                    disabled={() => page() + 1 >= pages()}
                    onClick={() => setPage((n) => n + 1)}
                  />
                </view>
              )
            }
            <Button primary label={t("settings-shortcuts-add-open")} onClick={() => custom()} />
          </>
        }
      >
        <TextField
          label={t("settings-shortcuts-search")}
          placeholder={t("settings-shortcuts-search")}
          value={query}
          onChange={(text) => {
            setPage(0);
            search(text);
          }}
          autoFocus
        />
        {() => {
          const list = results().slice(page() * limit, (page() + 1) * limit);
          if (!list.length) return <view class="py-4 text-muted">{t("settings-shortcuts-no-match")}</view>;
          return scroll(
            list.map((b, i) => (
              <view class="flex-col shrink-0">
                {b.group !== list[i - 1]?.group && <view class="pt-2 font-semibold">{b.group}</view>}
                {row(
                  b.name,
                  <view class="items-center gap-2">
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
                )}
              </view>
            )),
            305,
          );
        }}
      </Dialog>
    );
  });
}
