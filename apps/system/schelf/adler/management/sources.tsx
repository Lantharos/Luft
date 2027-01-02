import { createEffect, createSignal, tw, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import {
  Button,
  Dialog,
  Empty,
  Failure,
  Loading,
  localized,
  NavTile,
  openDialog,
  Selectable,
  TextField,
  Tiles,
  t,
} from "@lantharos/kontur";
import { sourceLocked, Managed, unavailable } from "../permissions/policy.tsx";
import { ActivityFor } from "./activity.tsx";
import { confirm } from "../store/review.tsx";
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
const list = localized((formats) => new Intl.ListFormat(formats));
const added = feed<Response<Source[]>>("schelf.sources");
const inspected = feed<Response<Checked>>("schelf.inspected");
const trusted = feed<Response<null>>("schelf.trusted");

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

/** Where a source is, and what came from it. */
const inspect = ({ name, url, packages }: Source) =>
  openDialog((close) => (
    <Dialog title={name} onClose={close}>
      <Selectable style={tw("text-body text-muted")}>{url}</Selectable>
      <view class="text-body">{came(packages)}</view>
    </Dialog>
  ));

const came = (packages: string[]) =>
  packages.length ? t("sources-installed-from", { packages: list().format(packages) }) : t("sources-remove-nothing");

export function AddSource() {
  if (sourceLocked() || unavailable()) return null;
  return (
    <view class="mr-2">
      <Button
        primary
        label={t("sources-add-title")}
        disabled={!!preview()}
        onClick={() => openDialog((close) => <Adding leave={close} />)}
      />
    </view>
  );
}

export function Sources() {
  post("schelf.sources", null);
  return (
    <view class="flex-col gap-3">
      {() =>
        sourceLocked() ? <Managed /> : unavailable() && <view class="text-muted text-body">{unavailable()}</view>
      }
      {() => {
        const response = added();
        if (!response) return <Loading label={t("title-sources")} />;
        if (response.error)
          return (
            <Failure title={t("sources-failed")} reason={response.error} onRetry={() => post("schelf.sources", null)} />
          );
        if (!response.data?.length) return <Empty icon="layers" title={t("store-no-sources")} />;
        return (
          <Tiles columns={2} narrowest={330}>
            {response.data.map((source) => (
              <NavTile
                icon="layers"
                label={source.name}
                value={source.packages.length ? list().format(source.packages) : came([])}
                onClick={() => inspect(source)}
                trailing={
                  <ActivityFor
                    keys={["source/" + source.file]}
                    idle={() => (
                      <Button label={t("sources-remove")} disabled={!!preview()} onClick={() => remove(source)} />
                    )}
                  />
                }
              />
            ))}
          </Tiles>
        );
      }}
    </view>
  );
}

function Adding({ leave }: { leave: () => void }) {
  const [address, change] = createSignal("");
  const [error, fail] = createSignal("");
  const [pending, wait] = createSignal(false);
  const [review, select] = createSignal<Checked | null>(null);
  const close = () => {
    if (!pending()) leave();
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
    else leave();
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
        size={draft ? "medium" : "small"}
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
        <view class="flex-col gap-3 text-body">
          {sourceLocked() && <Managed />}
          {draft ? (
            <>
              <view class="text-muted">{t("source-trust-description")}</view>
              <Selectable style={tw("gap-2")}>
                {draft.sources.map((source) => (
                  <NavTile icon="layers" label={source.name} value={source.url} />
                ))}
              </Selectable>
              {!!draft.keys.length && (
                <Selectable style={tw("gap-2")}>
                  <view>{t("source-trust-keys", { count: draft.keys.length })}</view>
                  {draft.keys.map(({ user, fingerprint }) => {
                    const [, owner = user, email] = user.match(/^(.+?)\s*<(.+)>$/) ?? [];
                    const spaced = fingerprint.match(/.{1,4}/g)!.join(" ");
                    return (
                      <NavTile icon="key-round" label={owner} detail={[email, spaced].filter(Boolean).join("\n")} />
                    );
                  })}
                </Selectable>
              )}
            </>
          ) : (
            <>
              <TextField
                label={t("sources-source")}
                placeholder={t("sources-example")}
                autoFocus
                value={address}
                onChange={change}
                onSubmit={proceed}
                onCancel={close}
              />
            </>
          )}
          {() => error() && <view class="text-danger">{error()}</view>}
        </view>
      </Dialog>
    );
  };
}
