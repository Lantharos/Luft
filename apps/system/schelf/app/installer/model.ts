import { createMemo, createResource, createSignal, createTask } from "@lantharos/adler";
import {
  file as opening,
  inventory,
  offeredElsewhere,
  onFinished,
  readFile,
  type CatalogApp,
  type Entry,
  type Opened,
  type Product,
} from "../commands.ts";

/** What installs the opened file. */
export const OPENED = "file/local";

/** The same app in a store that can install it. */
export type Offer = Product & { listing: CatalogApp; plan: string };

/** Less than 0 for an older version and more for a newer one, or undefined when one isn’t known. */
export const compare = (version?: string | null, other?: string | null) =>
  version && other ? version.localeCompare(other, undefined, { numeric: true }) : undefined;

function isSame(file: Opened, record: Entry) {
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
    case "flatpakRepo":
    case "program":
      return false;
  }
}

/** The file this window is for, and what came of it. */
export function createInstaller() {
  const { path, runError } = opening()!;
  const file = createResource(() => path, readFile);
  const product = createResource(() => file()?.listing, offeredElsewhere);
  const offer = createMemo((): Offer | undefined => {
    const found = product();
    return found?.listing && found.plan ? { ...found, listing: found.listing, plan: found.plan } : undefined;
  });
  const [done, finish] = createSignal(false);
  onFinished((finished) => {
    if (finished.kind !== "ran") return;
    const { plan } = finished;
    if (plan === OPENED || plan === offer()?.plan) finish(true);
    else if (plan.startsWith("remove/")) finish(false);
  });
  const [refusal, refuse] = createSignal(runError);
  const acting = createTask((act: () => Promise<void>) => {
    refuse(null);
    return act();
  });
  const { busy, error } = acting;
  return {
    path,
    file,
    offer,
    record: createMemo(() => {
      const opened = file();
      return opened && inventory()?.find((record) => isSame(opened, record));
    }),
    /** Whether the file was installed here just now. */
    done,
    /** Installs or runs it right away, without asking first. */
    act: acting.run,
    busy,
    /** Why that didn’t work, or why it didn’t when the file was opened. */
    problem: () => error()?.message ?? refusal(),
  };
}
export type Installer = ReturnType<typeof createInstaller>;
