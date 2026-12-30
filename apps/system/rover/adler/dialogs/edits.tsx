import { createSignal } from "@lantharos/adler";
import { Button, Dialog, Icon, Switch, TextField, colors, t } from "@luft/kontur";
import type { Browser } from "../model.ts";
import type { DialogState } from "../files/state.ts";

type Props<T extends DialogState["type"]> = { app: Browser; edit: Extract<DialogState, { type: T }> };

export function Permissions({ app, edit }: Props<"permissions">) {
  const [mode, change] = createSignal(edit.mode);
  const rights = ["read", "write", edit.entry.directory ? "open" : "run"];
  const save = () => app.execute({ action: "permissions", uri: edit.entry.uri, mode: mode(), identity: edit.identity });
  return (
    <Dialog
      title={t("rover-properties-permissions")}
      onClose={app.close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={app.close} />
          <Button label={t("rover-apply-mode")} primary disabled={() => mode() === edit.mode} onClick={save} />
        </>
      }
    >
      <view class="text-body text-muted truncate-middle">{edit.entry.name}</view>
      <view class="flex-col gap-3">
        <view class="items-center justify-end">
          {rights.map((right) => (
            <view class="w-[78px] text-center text-caption text-muted">{t("rover-permissions-" + right)}</view>
          ))}
        </view>
        {["owner", "group", "everyone"].map((who, i) => (
          <view class="items-center">
            <view class="grow min-w-0 text-body truncate">{t("rover-permissions-" + who)}</view>
            {rights.map((right, j) => {
              const bit = 1 << (8 - i * 3 - j);
              return (
                <view class="w-[78px] justify-center">
                  <Switch
                    label={t("rover-permissions-can", { who, right })}
                    checked={() => !!(mode() & bit)}
                    onChange={(v) => change((n) => (v ? n | bit : n & ~bit))}
                  />
                </view>
              );
            })}
          </view>
        ))}
      </view>
    </Dialog>
  );
}

export function Compress({ app, edit }: Props<"compress">) {
  const [zip, setZip] = createSignal(true);
  const single = edit.entries.length === 1 ? edit.entries[0] : null;
  const original = single
    ? single.directory
      ? single.name
      : single.name.replace(/(?!^)\.[^.]+$/, "")
    : t("rover-compress-default-name");
  const [name, setName] = createSignal(original);
  const invalid = () => !name().trim() || name().includes("/");
  const submit = () => {
    if (!invalid())
      app.execute({
        action: "compress",
        uris: edit.entries.map((entry) => entry.uri),
        name: name().trim(),
        zip: zip(),
      });
  };
  return (
    <Dialog
      title={t("rover-compress-title", { count: edit.entries.length })}
      onClose={app.close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={app.close} />
          <Button primary label={t("rover-compress-confirm")} disabled={invalid} onClick={submit} />
        </>
      }
    >
      <view class="items-center gap-2">
        <TextField
          value={name}
          label={t("rover-compress-name")}
          onChange={setName}
          autoFocus
          selectAll
          onSubmit={submit}
          onCancel={app.close}
        />
        <view class="text-body text-muted">{() => (zip() ? ".zip" : ".tar.zst")}</view>
      </view>
      <view class="flex-col gap-1">
        {[true, false].map((value) => {
          const label = t(value ? "rover-archive-zip" : "rover-archive-tar");
          return (
            <view
              class="h-14 rounded-row items-center px-3 gap-3 hover:bg-hover"
              style={() => ({ background: value === zip() ? colors.selected : undefined })}
              accessibility={() => ({ role: "button", label, checked: zip() === value })}
              onClick={() => setZip(value)}
            >
              <Icon name="archive" size={19} />
              <view class="grow min-w-0 flex-col gap-1">
                <view class="text-body font-semibold">{label}</view>
                <view class="text-caption text-muted truncate">
                  {t(value ? "rover-compress-zip-hint" : "rover-compress-tar-hint")}
                </view>
              </view>
              {() => value === zip() && <Icon name="check" size={16} />}
            </view>
          );
        })}
      </view>
    </Dialog>
  );
}
