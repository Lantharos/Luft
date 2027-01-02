import { locked, Managed, unavailable } from "../permissions/policy.tsx";
import { Listing, matched } from "./listing.tsx";
import { createEffect, createSignal, quit, tw, untrack, type AdlerNode } from "@lantharos/adler";
import { app, feed, post } from "@lantharos/adler/shell";
import { Button, bytes, colors, confirmsWithEnter, Dialog, Icon, Scroll, Selectable, Spinner, t, windowDrag, type IconName } from "@lantharos/kontur";
import { completed } from "../store/actions.ts";
import { confirm, remove } from "../store/review.tsx";
import { Formatted, type Block } from "../product/formatted.tsx";
import { accepted, FileProgress } from "./activity.tsx";
import { Open } from "./open.tsx";
import { Abilities } from "../permissions/abilities.tsx";
import { permissions, sensitiveAccess, type Access } from "../store/access.ts";
import { desktop, inventory, preview, type Installed, type Response } from "../store/data.ts";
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
  description?: Block[];
  size?: number;
  icon?: string;
  installable: boolean;
  runsHere?: boolean;
  verified?: boolean;
  url?: string;
  host?: string;
  origin?: string;
  unsandboxed?: string;
  permissions?: Access["access"];
  repository?: {
    added: boolean;
    described: {
      file: string;
      sources: { name: string; url: string }[];
      keys: { user: string; fingerprint: string }[];
    };
  };
  repositoryError?: string;
  flathub?: { id: string; name: string; icon?: string; summary?: string };
}

export const installer = feed<{ path: string; runError?: string } | null>("schelf.installer");
const inspected = feed<Response<Opened>>("schelf.parcel");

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
  return file.version && record?.version
    ? file.version.localeCompare(record.version, undefined, { numeric: true })
    : undefined;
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
      for (const key of source.described.keys)
        details.push(key.user + " · " + key.fingerprint.match(/.{1,4}/g)?.join(" "));
    }
  }
  if (file.kind === "deb") details.push(t("file-installs-to-ubuntu"));
  if (file.kind === "appFolder") {
    details.push(t("install-program-unsandboxed"));
    if (file.graphical === false) details.push(t("install-program-terminal"));
  }
  if (file.kind === "flatpakRepo" || file.kind === "flatpakRef") details.push(t("store-remote-trust"));
  if (file.url || file.origin) details.push(file.url || file.origin!);
  return details;
}

const installedFile = () => completed().some((job) => job === "file/local" || job.startsWith("file/local/"));

const outcome = feed<Response<null> & { key: string }>("schelf.program");
const [runError, fail] = createSignal<string | undefined>(undefined);
function Program({ id }: { id: string }) {
  const [busy, wait] = createSignal(false);
  const before = untrack(outcome);
  createEffect(() => {
    const reply = outcome();
    if (!reply || reply === before || reply.key !== id) return;
    wait(false);
    if (reply.error) fail(reply.error);
    else quit();
  });
  return (
    <Button
      primary
      label={t("install-run")}
      disabled={!!preview()}
      busy={busy}
      onClick={() => {
        if (busy() || preview() || locked(id)) return;
        wait(true);
        fail("");
        post("activate:schelf.program", { key: id });
      }}
    />
  );
}

function Actions({ file, name, record }: { file: Opened; name: string; record?: Installed }) {
  const key = "file/local";
  const source = file.kind === "flatpakRepo";
  const restricted = locked(key);
  if (file.kind === "program") return !file.runsHere ? null : restricted ? <Managed app /> : <Program id={key} />;
  const other = matched(file.listingKey);

  const previous = !!(record || file.installed);
  const order = compare(file, record);
  const update = order != null && order > 0;
  const reinstall = (file.kind === "appImage" || file.kind === "appFolder") && (order === undefined || order === 0);
  const unverified = file.kind === "package" && !file.repository && !file.verified;
  const adds = file.repository && !file.repository.added;
  const launchId =
    record && (record.desktop ? desktop(record) : (file.desktop?.replace(/\.desktop$/, "") ?? desktop(record)));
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
  const [starting, wait] = createSignal(false);
  createEffect(() => {
    const reply = accepted();
    if (!reply || !untrack(starting)) return;
    wait(false);
    fail(reply.error);
  });
  const install = () => {
    const questions = review(file);
    const access = { access: file.permissions, fullAccess: file.unsandboxed != null, reason: file.unsandboxed };
    if (!questions.length && !access.fullAccess && !permissions(access).length) {
      wait(true);
      fail("");
      return post("schelf.run", { key, title: name });
    }
    confirm({
      key,
      kind: update ? "update" : "install",
      name,
      ...access,
      details: questions,
      title: source ? t("source-trust-title", { name }) : unverified ? t("file-unverified-title", { name }) : undefined,
      label: file.unsandboxed != null ? t("file-full-access-confirm") : label,
    });
  };
  return (
    <view class="gap-2 items-center">
      {record?.removable &&
        (locked("remove/" + record.key) ? (
          <Managed />
        ) : (
          <Button label={t("app-remove")} disabled={!!preview()} onClick={() => remove(record)} />
        ))}
      {launchId && record.block?.action !== "block" && app(launchId).launchable && (
        <Open record={record} id={launchId} primary={!update} />
      )}
      {!installedFile() &&
        file.installable &&
        (!previous || update || reinstall) &&
        (restricted ? (
          <Managed app={file.kind !== "package"} />
        ) : (
          !(file.kind === "package" && unavailable()) && (
            <Button
              primary={
                (!record || update) &&
                (!other ||
                  !!(
                    other.version &&
                    file.version &&
                    file.version.localeCompare(other.version, undefined, { numeric: true }) > 0
                  ))
              }
              label={other && !previous ? t("install-file") : label}
              disabled={!!preview()}
              busy={starting}
              onClick={install}
            />
          )
        ))}
    </view>
  );
}
const [details, showDetails] = createSignal<Opened | null>(null);

export function FileDetails() {
  const file = details();
  if (!file) return null;
  const access = permissions({ access: file.permissions, fullAccess: file.unsandboxed != null });
  const fact = (title: string, value: string) => (
    <view class="items-center gap-5 py-2">
      <view class="w-[126px] shrink-0 text-body">{t(title)}</view>
      <view class="grow min-w-0 text-body text-muted">{value}</view>
    </view>
  );
  return (
    <Dialog title={t("install-details")} onClose={() => showDetails(null)}>
      <view class="flex-col h-[250px] min-h-0">
        <Scroll>
          <Selectable style={tw("gap-3")}>
            {file.summary && <view>{file.summary}</view>}
            {file.description && <Formatted blocks={file.description} />}
            {review(file)
              .filter((text) => text !== file.url && text !== file.origin)
              .map((text) => (
                <view class="text-body">{text}</view>
              ))}
            {file.unsandboxed && (
              <view class="text-body">{t("app-full-access-declared", { reason: file.unsandboxed })}</view>
            )}
            {access.length > 0 && <Abilities rows={access} />}
            <view class="flex-col">
              {fact("file-file", file.path)}
              {file.id && fact("store-app-id", file.id)}
              {file.branch && fact("store-branch", file.branch)}
              {file.url && fact("file-source", file.url)}
              {file.origin && fact("file-updates-from", file.origin)}
              {typeof file.runtime === "string" && fact("file-needs", file.runtime)}
              {file.kind !== "flatpakRepo" &&
                fact(
                  "file-installs-to",
                  t(
                    file.kind === "package"
                      ? "file-system"
                      : file.kind === "deb"
                        ? "store-ubuntu"
                        : "file-your-account",
                  ),
                )}
              {file.verified && fact("store-signature", t("install-signed"))}
              {file.license && fact("file-license", file.license)}
              {file.homepage && fact("app-website", file.homepage)}
            </view>
          </Selectable>
        </Scroll>
      </view>
    </Dialog>
  );
}

function line(icon: IconName, text: string, warning = false) {
  const color = warning ? { light: "#af322d", dark: "#ff9992" } : colors.muted;
  return (
    <view class="gap-2.5">
      <view class="pt-0.5">
        <Icon name={icon} size={16} color={color} />
      </view>
      <view class="min-w-0 grow text-body" style={{ color }}>
        {text}
      </view>
    </view>
  );
}

function facts(file: Opened) {
  if (file.runsHere === false) return line("cpu", t("install-wrong-computer"), true);
  const host = file.host ?? file.url ?? file.origin ?? "";
  const personal = () => line("user", t("install-for-you"));
  switch (file.kind) {
    case "program":
    case "appFolder":
      return [
        line("shield-alert", t("install-program-unsandboxed"), true),
        file.kind === "appFolder"
          ? [personal(), line("refresh-cw", t("install-folder-replaces"))]
          : file.origin
            ? line("globe", t("install-program-from", { host }))
            : line("circle-help", t("install-program-no-origin")),
        !file.graphical && line("square-terminal", t("install-program-terminal")),
      ];
    case "flatpakRepo":
    case "flatpakRef":
      return line(
        "globe",
        t(file.kind === "flatpakRef" ? "install-installs-from" : "install-adds-flatpak-source", { host }),
      );
    case "package": {
      const repo = file.repository;
      const source = repo?.described.sources.map((item) => item.name).join(", ");
      return [
        repo && source && line("refresh-cw", t(repo.added ? "install-from-source" : "install-adds-source", { source })),
        file.repositoryError && line("shield-alert", t("install-source-unusable"), true),
        !repo &&
          (file.verified
            ? line("shield-check", t("install-signed"))
            : line("shield-alert", t("install-unsigned"), true)),
        line("users", t("install-for-everyone")),
      ];
    }
    case "deb":
      return line("box", t("install-ubuntu"));
    case "flatpakBundle":
    case "appImage": {
      const count = file.permissions ? sensitiveAccess(file.permissions) : 0;
      const bundle = file.kind === "flatpakBundle";
      return [
        file.unsandboxed != null
          ? line("shield-alert", t("install-asks-full-access"), true)
          : bundle && count
            ? line("shield-alert", t("install-asks-more"), true)
            : line("shield", t("install-sandboxed")),
        !bundle && count > 0 && line("eye", t("install-sensitive", { count })),
        bundle
          ? line("refresh-cw", file.origin ? t("install-updates-from", { host }) : t("install-updates-by-file"))
          : personal(),
      ];
    }
  }
}

function version(file: Opened, record?: Installed) {
  if (!record && !file.installed) return null;
  const order = compare(file, record);
  return line(
    "history",
    order === undefined
      ? t("install-installed")
      : order === 0
        ? t("install-installed-same")
        : t(order < 0 ? "install-installed-newer" : "install-installed-older", { version: record!.version! }),
  );
}

function heading(name: string, file?: Opened) {
  const publisher = file?.developer || file?.vendor || file?.maintainer;
  const version = file?.version;
  const byline = version
    ? publisher
      ? t("install-byline", { publisher, version })
      : t("install-version", { version })
    : publisher;
  return (
    <view class="items-center gap-4 pr-8 shrink-0" onDrag={windowDrag()}>
      {file?.icon ? (
        <image src={file.icon} fit="contain" class="size-[72px]" />
      ) : (
        <view class="size-[72px] items-center justify-center bg-hover rounded-group">
          <Icon name="box" size={38} />
        </view>
      )}
      <view class="grow min-w-0 flex-col gap-1">
        <view class="text-title font-semibold truncate" accessibility={{ role: "heading" }}>
          {name}
        </view>
        {byline && <view class="text-muted text-caption truncate">{byline}</view>}
      </view>
    </view>
  );
}

function Page({ file, show }: { file: Opened; show: (item: Item) => void }) {
  const filename = file.path.split("/").at(-1)!;
  const name = file.title || file.name || file.package || filename;
  const record = installed(file);
  const alternate = file.flathub;
  const listing = matched(file.listingKey);
  return (
    <>
      {heading(name, file)}
      <Scroll>
        <view class="flex-col gap-2.5 pb-2">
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
                    })
                  }
                />
              </view>
            )
          )}

          {() => {
            if (installedFile())
              return line(
                "circle-check",
                t(file.kind === "flatpakRepo" ? "install-done-source" : "install-done", { app: name }),
              );
            const reason = file.kind === "package" && unavailable();
            return reason ? line("circle-alert", reason, true) : [version(file, record), facts(file)];
          }}
          {line("file", file.size ? t("install-file-size", { file: filename, size: bytes(file.size) }) : filename)}
          {() => {
            const error = runError() ?? installer()?.runError;
            return error && line("circle-alert", error, true);
          }}
        </view>
      </Scroll>
      <view class="items-center justify-between gap-2 shrink-0">
        <view>
          {file.kind !== "program" && file.kind !== "appFolder" && (
            <Button label={t("install-details")} onClick={() => showDetails(file)} />
          )}
        </view>
        <FileProgress idle={() => Actions({ file, name, record })} />
      </view>
    </>
  );
}

export function Parcel({ show }: { show: (item: Item) => void }) {
  const inspect = () => post("schelf.parcel", null);
  inspect();
  return confirmsWithEnter(
    (
      <view class="flex-col grow min-h-0 p-7 pb-6 gap-5">
        {() => {
          const state = inspected();
          if (!state)
            return (
              <view class="grow items-center justify-center">
                <Spinner />
              </view>
            );
          if (state.data) return Page({ file: state.data, show });
          return (
            <>
              {heading(installer()!.path.split("/").at(-1)!)}
              <Scroll>
                <Selectable>{line("circle-alert", state.error!, true)}</Selectable>
              </Scroll>
              <view class="justify-end">
                <Button primary label={t("install-try-again")} onClick={inspect} />
              </view>
            </>
          );
        }}
      </view>
    ) as AdlerNode,
  );
}
