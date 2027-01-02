import type { AdlerNode } from "@lantharos/adler";
import { Button, bytes, confirmsWithEnter, Icon, Scroll, Selectable, Spinner, t, windowDrag } from "@lantharos/kontur";
import type { Item } from "../catalog.ts";
import { unavailable, type Opened } from "../commands.ts";
import { InlineProgress } from "../management/activity.tsx";
import { latestWork } from "../management/operations.ts";
import { Actions } from "./actions.tsx";
import { showDetails } from "./details.tsx";
import { facts, installedVersion, line } from "./facts.tsx";
import { Listing } from "./listing.tsx";
import { createInstaller, type Installer } from "./model.ts";

const fileName = (path: string) => path.split("/").at(-1)!;

function byline({ version, publisher }: Opened) {
  if (!version) return publisher;
  return publisher ? t("install-byline", { publisher, version }) : t("install-version", { version });
}

function heading(name: string, file?: Opened) {
  const by = file && byline(file);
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
        {by && <view class="text-muted text-caption truncate">{by}</view>}
      </view>
    </view>
  );
}

interface PageProps {
  installer: Installer;
  file: Opened;
  show: (item: Item) => void;
}

/** The same app where it’s kept up to date, if there is such a place. */
function Elsewhere({ installer, file, show }: PageProps) {
  return () => {
    const offer = installer.offer();
    const { flathub } = file;
    if (offer) return !installer.record() && <Listing offer={offer} version={file.version} show={show} />;
    return (
      flathub && (
        <view>
          <Button
            label={t("install-listed", { source: "Flathub" })}
            onClick={() => show({ ...flathub, kind: "app", origin: "flathub", summary: flathub.summary ?? "" })}
          />
        </view>
      )
    );
  };
}

function Standing({ installer, file }: Omit<PageProps, "show">) {
  return () => {
    if (installer.done())
      return line(
        "circle-check",
        t(file.kind === "flatpakRepo" ? "install-done-source" : "install-done", { app: file.name }),
      );
    const reason = file.kind === "package" && unavailable();
    return reason ? line("circle-alert", reason, true) : [installedVersion(file, installer.record()), facts(file)];
  };
}

function Page({ installer, file, show }: PageProps) {
  const name = fileName(file.path);
  return (
    <>
      {heading(file.name, file)}
      <Scroll>
        <view class="flex-col gap-2.5 pb-2">
          <Elsewhere installer={installer} file={file} show={show} />
          <Standing installer={installer} file={file} />
          {line("file", file.size ? t("install-file-size", { file: name, size: bytes(file.size) }) : name)}
          {() => {
            const problem = installer.problem();
            return problem && line("circle-alert", problem, true);
          }}
        </view>
      </Scroll>
      <view class="items-center justify-between gap-2 shrink-0">
        <view>
          {file.kind !== "program" && file.kind !== "appFolder" && (
            <Button label={t("install-details")} onClick={() => showDetails(file)} />
          )}
        </view>
        <InlineProgress current={latestWork} idle={() => <Actions installer={installer} file={file} />} />
      </view>
    </>
  );
}

/** The window for a file, which installs or runs what’s in it. */
export function InstallerPage({ show }: { show: (item: Item) => void }) {
  const installer = createInstaller();
  const { path, file } = installer;
  const unreadable = file.error;
  const content = () => {
    const problem = unreadable();
    const opened = file();
    if (opened) return <Page installer={installer} file={opened} show={show} />;
    if (!problem)
      return (
        <view class="grow items-center justify-center">
          <Spinner />
        </view>
      );
    return (
      <>
        {heading(fileName(path))}
        <Scroll>
          <Selectable>{line("circle-alert", problem.message, true)}</Selectable>
        </Scroll>
        <view class="justify-end">
          <Button primary label={t("install-try-again")} onClick={file.reload} />
        </view>
      </>
    );
  };
  return confirmsWithEnter((<view class="flex-col grow min-h-0 p-7 pb-6 gap-5">{content}</view>) as AdlerNode);
}
