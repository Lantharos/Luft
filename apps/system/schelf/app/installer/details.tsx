import { tw } from "@lantharos/adler";
import { Dialog, openDialog, Scroll, Selectable, t, type PlainMessageId } from "@lantharos/kontur";
import type { FileKind, Opened } from "../commands.ts";
import { Abilities } from "../permissions/abilities.tsx";
import { Formatted } from "../product/formatted.tsx";
import { permissions } from "../store/access.ts";

const spaced = (fingerprint: string) => fingerprint.match(/.{1,4}/g)!.join(" ");

function packageConcerns({ verified, repository, repositoryError }: Opened) {
  const concerns = [t("file-for-everyone-fact"), t("file-administrator-fact")];
  if (!verified && !repository) concerns.push(t("file-unverified-description"));
  if (repositoryError) concerns.push(t("file-source-unusable"));
  if (!repository) return concerns;
  const { added, described } = repository;
  concerns.push(t(added ? "file-source-added" : "file-source-adds"));
  if (!added) concerns.push(t("source-trust-description"));
  for (const { name, url } of described.sources) concerns.push(name + " · " + url);
  for (const { user, fingerprint } of described.keys) concerns.push(user + " · " + spaced(fingerprint));
  return concerns;
}

/** What to know before installing a file, without the address it’s from. */
function concerns(file: Opened) {
  switch (file.kind) {
    case "package":
      return packageConcerns(file);
    case "deb":
      return [t("file-installs-to-ubuntu")];
    case "appFolder": {
      const unsandboxed = t("install-program-unsandboxed");
      return file.graphical ? [unsandboxed] : [unsandboxed, t("install-program-terminal")];
    }
    case "flatpakRepo":
    case "flatpakRef":
      return [t("store-remote-trust")];
    default:
      return [];
  }
}

/** What to ask about before installing a file. */
export function questions(file: Opened) {
  const address = file.url ?? file.origin;
  return address ? [...concerns(file), address] : concerns(file);
}

const DESTINATIONS: Partial<Record<FileKind, PlainMessageId>> = { package: "file-system", deb: "store-ubuntu" };

function Details({ file, close }: { file: Opened; close: () => void }) {
  const access = permissions({ access: file.permissions, fullAccess: file.unsandboxed !== null });
  const fact = (title: PlainMessageId, value: string | null | false) =>
    value && (
      <view class="items-center gap-5 py-2">
        <view class="w-[126px] shrink-0 text-body">{t(title)}</view>
        <view class="grow min-w-0 text-body text-muted">{value}</view>
      </view>
    );
  return (
    <Dialog title={t("install-details")} onClose={close}>
      <view class="flex-col h-[250px] min-h-0">
        <Scroll>
          <Selectable style={tw("gap-3")}>
            {file.summary && <view>{file.summary}</view>}
            {!!file.description.length && <Formatted blocks={file.description} />}
            {concerns(file).map((text) => (
              <view class="text-body">{text}</view>
            ))}
            {file.unsandboxed && (
              <view class="text-body">{t("app-full-access-declared", { reason: file.unsandboxed })}</view>
            )}
            {access.length > 0 && <Abilities rows={access} />}
            <view class="flex-col">
              {fact("file-file", file.path)}
              {fact("store-app-id", file.id)}
              {fact("store-branch", file.branch)}
              {fact("file-source", file.url)}
              {fact("file-updates-from", file.origin)}
              {fact("file-needs", file.runtime)}
              {fact(
                "file-installs-to",
                file.kind !== "flatpakRepo" && t(DESTINATIONS[file.kind] ?? "file-your-account"),
              )}
              {fact("store-signature", file.verified && t("install-signed"))}
              {fact("file-license", file.license)}
              {fact("app-website", file.homepage)}
            </view>
          </Selectable>
        </Scroll>
      </view>
    </Dialog>
  );
}

/** Everything there is to know about a file. */
export const showDetails = (file: Opened) => openDialog((close) => <Details file={file} close={close} />);
