import { createEffect, createSignal, feed, post, untrack } from "@lantharos/adler";
import { Button, Dialog, Icon, Spinner, TextField, Scroll, t } from "@luft/porcelain";
import { sourceLocked, Managed, unavailable } from "../permissions/policy.tsx";
import { ActivityFor } from "./activity.tsx";
import { confirm } from "../store/actions.tsx";
import { preview, type Response } from "../store/data.ts";

interface Source {
  file: string;
  name: string;
  url: string;
  packages: string[];
}
interface Checked {
  revision: number;
  added: boolean;
  described: { file: string; sources: { name: string; url: string }[]; keys: { fingerprint: string; user: string }[] };
}
const list = feed<Response<Source[]>>("schelf.sources");
const inspected = feed<Response<Checked>>("schelf.inspected");
const trusted = feed<Response<null>>("schelf.trusted");
const [adding, show] = createSignal(false);

function remove(source: Source) {
  const count = source.packages.length;
  confirm({
    kind: "remove",
    key: "source/" + source.file,
    name: source.name,
    message: count
      ? t("sources-remove-packages", { count, packages: source.packages.join(", ") })
      : t("sources-remove-nothing"),
  });
}

export function Sources() {
  const response = list();
  return (
    <view class="flex-col gap-3">
      <view class="items-center gap-3 p-4 bg-raised rounded-[16px] flex-wrap">
        <view class="grow min-w-[190px] w-0 text-sm">{t("sources-intro")}</view>
        {sourceLocked() ? (
          <Managed />
        ) : unavailable() ? (
          <view class="text-muted text-sm min-w-0">{unavailable()}</view>
        ) : (
          <Button primary label={t("sources-add-title")} disabled={!!preview()} onClick={() => show(true)} />
        )}
      </view>
      {!response ? (
        <view class="justify-center">
          <Spinner />
        </view>
      ) : response.error ? (
        <view class="gap-3 items-center">
          <view class="grow min-w-0 text-muted text-sm">{response.error}</view>
          <Button label={t("discover-try-again")} onClick={() => post("schelf.sources", null)} />
        </view>
      ) : response.data?.length ? (
        response.data.map((source) => (
          <view class="gap-3 items-center bg-raised rounded-[16px] p-4">
            <Icon name="layers" size={24} />
            <view class="flex-col grow min-w-0 gap-1">
              <view class="font-semibold truncate">{source.name}</view>
              <view class="text-muted text-sm truncate">{source.url}</view>
              {!!source.packages.length && (
                <view class="text-sm text-muted">
                  {t("sources-installed-from", { packages: source.packages.join(", ") })}
                </view>
              )}
            </view>
            <ActivityFor
              keys={["source/" + source.file]}
              idle={() => <Button label={t("sources-remove")} disabled={!!preview()} onClick={() => remove(source)} />}
            />
          </view>
        ))
      ) : (
        <view class="items-center justify-center h-[210px] gap-4 flex-col">
          <Icon name="layers" size={36} />
          <view class="text-muted">{t("store-no-sources")}</view>
        </view>
      )}
    </view>
  );
}

export function SourceDialog() {
  if (!adding()) return null;
  const [address, change] = createSignal("");
  const [error, fail] = createSignal("");
  const [pending, wait] = createSignal(false);
  const [review, select] = createSignal<Checked | null>(null);
  const close = () => {
    if (!pending()) show(false);
  };
  const initial = untrack(inspected);
  const previous = untrack(trusted);
  createEffect(() => {
    const result = inspected();
    if (!result || result === initial) return;
    wait(false);
    const checked = result.data;
    if (result.error) fail(result.error);
    else if (checked?.added)
      fail(t("sources-already-added", { name: checked.described.sources[0]?.name ?? checked.described.file }));
    else if (checked) select(checked);
  });
  createEffect(() => {
    const result = trusted();
    if (!result || result === previous) return;
    wait(false);
    if (result.error) fail(result.error);
    else show(false);
  });
  const proceed = () => {
    if (sourceLocked() || pending() || !address().trim()) return;
    wait(true);
    fail("");
    const draft = review();
    if (draft) post("schelf.trust", draft.revision);
    else post("schelf.inspect", address().trim());
  };
  return () => {
    const draft = review()?.described;
    const name = draft?.sources[0]?.name ?? draft?.file ?? "";
    return (
      <Dialog
        title={draft ? t("source-trust-title", { name }) : t("sources-add-title")}
        onClose={close}
        actions={
          <>
            <Button label={t("ui-dialog-cancel")} onClick={close} disabled={pending} />
            <Button
              label={t(draft ? "source-trust-add" : "store-review-source")}
              onClick={proceed}
              busy={pending}
              primary
              disabled={() => sourceLocked() || !address().trim()}
            />
          </>
        }
      >
        <view class="flex-col gap-3 text-sm">
          {sourceLocked() && <Managed />}
          {draft ? (
            <>
              <view>{t("source-trust-description")}</view>
              <view class="h-[170px]">
                <Scroll>
                  <view class="flex-col gap-3">
                    {draft.sources.map((source) => (
                      <view class="flex-col gap-1">
                        <view class="font-semibold">{source.name}</view>
                        <view class="text-muted">{source.url}</view>
                      </view>
                    ))}
                    {!!draft.keys.length && <view>{t("source-trust-keys", { count: draft.keys.length })}</view>}
                    {draft.keys.map((key) => (
                      <view class="flex-col gap-1">
                        <view>{key.user}</view>
                        <view class="text-muted">{key.fingerprint.match(/.{1,4}/g)?.join(" ")}</view>
                      </view>
                    ))}
                  </view>
                </Scroll>
              </view>
            </>
          ) : (
            <>
              <view class="text-muted">{t("sources-add-description")}</view>
              <TextField
                label={t("sources-source")}
                autoFocus
                value={address}
                onChange={change}
                onSubmit={proceed}
                onCancel={close}
              />
              <view class="text-muted">{t("sources-copr-description")}</view>
            </>
          )}
          {() => error() && <view>{error()}</view>}
        </view>
      </Dialog>
    );
  };
}
