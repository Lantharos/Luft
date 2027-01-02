import { quit } from "@lantharos/adler";
import { app } from "@lantharos/adler/shell";
import { Button, t } from "@lantharos/kontur";
import { preview, runProgram, unavailable, type Entry, type Opened } from "../commands.ts";
import { start } from "../management/operations.ts";
import { locked, Managed } from "../permissions/policy.tsx";
import { permissions } from "../store/access.ts";
import { desktop, entryName } from "../store/data.ts";
import { confirm, remove } from "../store/review.tsx";
import { questions } from "./details.tsx";
import { compare, OPENED, type Installer } from "./model.ts";
import { Open } from "./open.tsx";

function Program({ installer: { act, busy } }: { installer: Installer }) {
  const run = () =>
    void act(async () => {
      await runProgram();
      quit();
    });
  return <Button primary label={t("install-run")} disabled={preview} busy={busy} onClick={run} />;
}

/** What the button that installs a file says. */
function installs(file: Opened, record: Entry | undefined, update: boolean) {
  if (file.kind === "flatpakRepo") return t("install-add-source");
  if (file.repository && !file.repository.added) return t("file-add-and-install");
  if (isUnverified(file)) return t("file-install-anyway");
  return t(update ? "install-update" : record ? "install-reinstall" : "install-install");
}

const isUnverified = ({ kind, repository, verified }: Opened) => kind === "package" && !repository && !verified;

/** Asks about what the file could do first, if there’s anything to ask about. */
function install(file: Opened, label: string, update: boolean, { act }: Installer) {
  const { name, unsandboxed } = file;
  const details = questions(file);
  const access = { access: file.permissions, fullAccess: unsandboxed !== null, reason: unsandboxed };
  if (!details.length && !permissions(access).length) return void act(() => start(OPENED, name));
  confirm({
    key: OPENED,
    kind: update ? "update" : "install",
    name,
    ...access,
    details,
    title:
      file.kind === "flatpakRepo"
        ? t("source-trust-title", { name })
        : isUnverified(file)
          ? t("file-unverified-title", { name })
          : undefined,
    label: unsandboxed === null ? label : t("file-full-access-confirm"),
  });
}

function Install({ installer, file }: { installer: Installer; file: Opened }) {
  return () => {
    const record = installer.record();
    const offer = installer.offer();
    const order = compare(file.version, record?.version);
    const update = !!order && order > 0;
    const previous = !!record || file.installed;
    const reinstall = (file.kind === "appImage" || file.kind === "appFolder") && !order;
    if (installer.done() || !file.installable || (previous && !update && !reinstall)) return null;
    if (locked(OPENED)) return <Managed app={file.kind !== "package"} />;
    if (file.kind === "package" && unavailable()) return null;
    const label = installs(file, record, update);
    const newest = !offer || (compare(file.version, offer.version) ?? 0) > 0;
    return (
      <Button
        primary={(!record || update) && newest}
        label={offer && !previous ? t("install-file") : label}
        disabled={preview}
        busy={installer.busy}
        onClick={() => install(file, label, update, installer)}
      />
    );
  };
}

/** What can be done with the file, and with the app in it when that’s installed. */
export function Actions({ installer, file }: { installer: Installer; file: Opened }) {
  return () => {
    if (file.kind === "program") {
      if (!file.runsHere) return null;
      return locked(OPENED) ? <Managed app /> : <Program installer={installer} />;
    }
    const record = installer.record();
    const id = record && (!record.desktop && file.desktop ? entryName(file.desktop) : desktop(record));
    const update = (compare(file.version, record?.version) ?? 0) > 0;
    return (
      <view class="gap-2 items-center">
        {record?.removable &&
          (locked("remove/" + record.key) ? (
            <Managed />
          ) : (
            <Button label={t("app-remove")} disabled={preview()} onClick={() => remove(record)} />
          ))}
        {id && record.block?.action !== "block" && app(id).launchable && (
          <Open record={record} id={id} primary={!update} />
        )}
        <Install installer={installer} file={file} />
      </view>
    );
  };
}
