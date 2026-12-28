import { locked, Managed, unavailable } from "../permissions/policy.tsx";
import { Listing, matched } from "./listing.tsx";
import { app, createEffect, createSignal, feed, launch, post, quit, untrack } from "@lantharos/adler";
import { Button, Icon, IconButton, Spinner, t } from "@luft/porcelain";
import { completed, confirm, remove } from "../store/actions.tsx";
import { permissions, type Access } from "../store/access.ts";
import { desktop, inventory, preview, size, type Installed, type Response } from "../store/data.ts";
import type { Item } from "../catalog.ts";

interface Opened {
  kind: "flatpakRef" | "flatpakBundle" | "flatpakRepo" | "deb" | "appImage" | "appFolder" | "package" | "program";
  name?: string;
  title?: string;
  path: string;
  desktop?: string;
  homepage?: string;
  graphical?: boolean;
  listingKey?: string;
  package?: string;
  id?: string;
  version?: string;
  branch?: string;
  runtime?: string | boolean;
  license?: string;
  developer?: string;
  vendor?: string;
  maintainer?: string;
  installed?: boolean;
  summary?: string;
  description?: string;
  size?: number;
  icon?: string;
  installable: boolean;
  runsHere?: boolean;
  verified?: boolean;
  url?: string;
  origin?: string;
  unsandboxed?: string;
  permissions?: Access["access"];
  repository?: {
    added: boolean;
    described: { file: string; sources: { name: string; url: string }[]; keys: { user: string; fingerprint: string }[] };
  };
  repositoryError?: string;
  flathub?: { id: string; name: string; icon?: string; summary?: string };
}

export const files = feed<string[]>("schelf.files");
const inspected = feed<Response<Opened> & { index: number }>("schelf.parcel");

function installed(file: Opened) {
  return inventory()?.find((record) => {
    switch (file.kind) {
      case "flatpakRef":
      case "flatpakBundle":
        return record.source === "flatpak" && record.id === file.id;
      case "package":
        return record.source === "system" && record.id === file.package;
      case "deb":
        return record.source === "debian" && record.package === file.package;
      case "appImage":
        return record.source === "appImage" && record.name === file.name;
      case "appFolder":
        return record.source === "folder" && record.name === file.name;
      default:
        return false;
    }
  });
}

function compare(file: Opened, record?: Installed) {
  return file.version && record?.version ? file.version.localeCompare(record.version, undefined, { numeric: true }) : undefined;
}

function review(file: Opened) {
  const source = file.repository;
  const details: string[] = [];
  if (file.kind === "package") {
    details.push(t("file-for-everyone-fact"), t("file-administrator-fact"));
    if (!file.verified && !source) details.push(t("file-unverified-description"));
    if (file.repositoryError) details.push(t("file-source-unusable"));
    if (source) {
      details.push(t(source.added ? "file-source-added" : "file-source-adds"));
      if (!source.added) details.push(t("source-trust-description"));
      for (const repo of source.described.sources) details.push(repo.name + " · " + repo.url);
      for (const key of source.described.keys) details.push(key.user + " · " + key.fingerprint.match(/.{1,4}/g)?.join(" "));
    }
  }
  if (file.kind === "deb") details.push(t("file-installs-to-ubuntu"));
  if (file.kind === "program" || file.kind === "appFolder") {
    details.push(t("install-program-unsandboxed"));
    if (file.graphical === false) details.push(t("install-program-terminal"));
    if (file.kind === "program" && !file.origin) details.push(t("install-program-no-origin"));
  }
  if (file.kind === "flatpakRepo" || file.kind === "flatpakRef") details.push(t("store-remote-trust"));
  if (file.url || file.origin) details.push(file.url || file.origin!);
  if (file.unsandboxed) details.push(t("app-full-access-asks", { reason: file.unsandboxed }));
  return details;
}

const outcome = feed<Response<null> & { key: string }>("schelf.program");
function Program({ id }: { id: string }) {
  const [busy, wait] = createSignal(false);
  const [error, fail] = createSignal("");
  const before = untrack(outcome);
  createEffect(() => {
    const reply = outcome();
    if (!reply || reply === before || reply.key !== id) return;
    wait(false);
    if (reply.error) fail(reply.error);
    else if (untrack(files)?.length === 1) quit();
  });
  return (
    <view class="flex-col gap-2 min-w-0">
      <Button
        primary
        label={t("install-run")}
        disabled={!!preview()}
        busy={busy}
        onClick={() => {
          if (busy() || preview() || locked(id)) return;
          wait(true);
          fail("");
          post("schelf.program", id);
        }}
      />
      {() => error() && <view class="text-sm text-muted">{error()}</view>}
    </view>
  );
}

function Actions({ file, name, record, index }: { file: Opened; name: string; record?: Installed; index: number }) {
  const key = "file/" + index;
  const source = file.kind === "flatpakRepo";
  const restricted = locked(key);
  if (file.kind === "program") return !file.runsHere ? null : restricted ? <Managed app /> : <Program id={key} />;
  const other = matched(file.listingKey);
  const finished = completed().some((job) => job === key || job.startsWith(key + "/"));
  const previous = !!(record || file.installed);
  const order = compare(file, record);
  const update = order != null && order > 0;
  const reinstall = (file.kind === "appImage" || file.kind === "appFolder") && (order === undefined || order === 0);
  const unverified = file.kind === "package" && !file.repository && !file.verified;
  const adds = file.repository && !file.repository.added;
  const launchId = record && (record.desktop ? desktop(record) : (file.desktop?.replace(/\.desktop$/, "") ?? desktop(record)));
  const label = t(
    source
      ? "install-add-source"
      : adds
        ? "file-add-and-install"
        : unverified
          ? "file-install-anyway"
          : update
            ? "install-update"
            : record
              ? "install-reinstall"
              : "install-install",
  );
  const install = () =>
    confirm({
      key,
      kind: update ? "update" : "install",
      name,
      access: file.permissions,
      fullAccess: !!file.unsandboxed,
      details: review(file),
      title: source ? t("source-trust-title", { name }) : unverified ? t("file-unverified-title", { name }) : undefined,
      label: file.unsandboxed ? t("file-full-access-confirm") : label,
    });
  return (
    <view class="gap-2 items-center">
      {record?.removable &&
        (locked("remove/" + record.key) ? (
          <Managed />
        ) : (
          <Button label={t("app-remove")} disabled={!!preview()} onClick={() => remove(record)} />
        ))}
      {launchId && record?.block?.action !== "block" && app(launchId).launchable && (
        <Button
          label={t("app-open")}
          onClick={() => (record?.desktop && !preview() ? post("schelf.launch", record.key) : launch(launchId))}
        />
      )}
      {finished ? (
        <view class="text-muted text-sm">{source ? t("install-done-source") : t("install-done", { app: name })}</view>
      ) : file.installable && (!previous || update || reinstall) ? (
        restricted ? (
          <Managed app={file.kind !== "package"} />
        ) : file.kind === "package" && unavailable() ? (
          <view class="text-muted text-sm min-w-0">{unavailable()}</view>
        ) : (
          <Button
            primary={
              !other ||
              !!(other.version && file.version && file.version.localeCompare(other.version, undefined, { numeric: true }) > 0)
            }
            label={other && !previous ? t("install-file") : label}
            disabled={!!preview()}
            onClick={install}
          />
        )
      ) : (
        previous && !record?.version && <view class="text-sm text-muted">{t("install-installed")}</view>
      )}
    </view>
  );
}
function Page({ file, index, show }: { file: Opened; index: number; show: (item: Item) => void }) {
  const name = file.title ?? file.name ?? file.package!;
  const record = installed(file);
  const byline = [
    file.developer ?? file.vendor ?? file.maintainer,
    file.version ?? file.branch,
    file.size ? size(file.size) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const access = file.permissions ? permissions({ access: file.permissions }) : [];
  const alternate = file.flathub;
  const listing = matched(file.listingKey);
  const order = compare(file, record);
  const fact = (title: string, value: string) => (
    <view class="items-center gap-5 py-2">
      <view class="w-[126px] shrink-0 text-sm">{t(title)}</view>
      <view class="grow min-w-0 text-sm text-muted">{value}</view>
    </view>
  );
  const problem =
    file.runsHere === false
      ? "install-wrong-computer"
      : file.kind === "program"
        ? "store-program"
        : !file.installable
          ? "store-not-allowed"
          : null;
  return (
    <view class="flex-col gap-5 py-2">
      <view class="items-center gap-4">
        {file.icon ? (
          <image src={file.icon} fit="contain" class="size-[68px]" />
        ) : (
          <view class="size-[68px] items-center justify-center bg-hover rounded-xl">
            <Icon name="box" size={35} />
          </view>
        )}
        <view class="grow min-w-0 flex-col gap-1">
          <view class="text-xl font-semibold truncate">{name}</view>
          {byline && <view class="text-muted text-sm truncate">{byline}</view>}
          {record?.version && (
            <view class="text-sm text-muted">
              {t(
                order === 0
                  ? "install-installed-same"
                  : order != null && order < 0
                    ? "install-installed-newer"
                    : "install-installed-older",
                { version: record.version },
              )}
            </view>
          )}
        </view>
        {() => Actions({ file, name, record, index })}
      </view>
      {file.summary && <view class="text-base">{file.summary}</view>}
      <view class="flex-col gap-3">
        {problem && <view>{t(problem)}</view>}

        {review(file)
          .filter((text) => text !== file.url && text !== file.origin)
          .map((text) => (
            <view class="text-sm">{text}</view>
          ))}
        {access.length > 0 && <view class="text-sm">{access.join(" · ")}</view>}
        <view class="flex-col">
          {fact("file-file", file.path)}
          {file.id && fact("store-app-id", file.id)}
          {file.url && fact("file-source", file.url)}
          {file.origin && fact(file.kind === "program" ? "file-source" : "file-updates-from", file.origin)}
          {typeof file.runtime === "string" && fact("file-needs", file.runtime)}
          {file.kind !== "flatpakRepo" &&
            file.kind !== "program" &&
            fact(
              "file-installs-to",
              t(file.kind === "package" ? "file-system" : file.kind === "deb" ? "store-ubuntu" : "file-your-account"),
            )}
          {file.verified && fact("store-signature", t("install-signed"))}
          {file.license && fact("file-license", file.license)}
          {file.homepage && fact("app-website", file.homepage)}
        </view>
      </view>
      {!record && listing ? (
        <Listing page={listing} version={file.version} show={show} />
      ) : (
        !listing &&
        alternate && (
          <view>
            <Button
              label={t("install-listed", { source: "Flathub" })}
              onClick={() =>
                show({
                  id: alternate.id,
                  kind: "app",
                  origin: "flathub",
                  name: alternate.name,
                  summary: alternate.summary ?? "",
                  icon: alternate.icon ?? "",
                  description: "",
                  keywords: [],
                  categories: [],
                })
              }
            />
          </view>
        )
      )}
      {file.description && file.description !== file.summary && (
        <view class="text-muted text-sm leading-[1.5]">{file.description}</view>
      )}
    </view>
  );
}
export function Parcels({ show }: { show: (item: Item) => void }) {
  const [index, select] = createSignal(0);
  const paths = files() ?? [];
  createEffect(() => post("schelf.parcel", index()));
  return (
    <view class="flex-col gap-4">
      {paths.length > 1 && (
        <view class="items-center gap-2">
          <IconButton
            icon="go-previous"
            label={t("store-back-file")}
            disabled={() => index() === 0}
            onClick={() => select((i) => i - 1)}
          />
          <view class="grow min-w-0 truncate">{() => paths[index()]!.split("/").at(-1)}</view>
          <IconButton
            icon="go-next"
            label={t("store-next-file")}
            disabled={() => index() + 1 === paths.length}
            onClick={() => select((i) => i + 1)}
          />
        </view>
      )}
      {() => {
        const state = inspected();
        if (!state || state.index !== index())
          return (
            <view class="h-40 items-center justify-center">
              <Spinner />
            </view>
          );
        if (state.data) return Page({ file: state.data, index: index(), show });
        return (
          <view class="flex-col gap-4 items-center py-8">
            <Icon name="box" size={40} />
            <view>{paths[index()]}</view>
            <view class="text-sm text-muted">{state.error}</view>
            <Button label={t("install-try-again")} onClick={() => post("schelf.parcel", index())} />
          </view>
        );
      }}
    </view>
  );
}
