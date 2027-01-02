import { createSignal, createTask } from "@lantharos/adler";
import { openDialog, t } from "@lantharos/kontur";
import { connect, onServerAsks, resolve, servers, stopConnecting } from "../../commands.ts";
import type { Browser } from "../../model.ts";
import { ConnectDialog } from "./connect.tsx";
import { SignIn } from "./signIn.tsx";

/** A server by its address: the folder it leads to, and the computer that’s on. */
export function name(uri: string) {
  const [, host, folders] = /^[^:]+:\/\/(?:[^@/]*@)?([^/]+)(.*)$/.exec(uri)!;
  const folder = folders!.split("/").filter(Boolean).at(-1);
  return folder ? t("rover-address-name", { folder: decodeURIComponent(folder), host: host! }) : host!;
}

/** Whether two addresses lead to the same place. */
const same = (a: string, b: string) => a.replace(/\/+$/, "") === b.replace(/\/+$/, "");
/** The server kept in the sidebar that has this address. */
export const keptAt = (uri: string) => servers().saved.find((server) => same(server.uri, uri));

/** Connects to servers one at a time, and shows what’s on them. */
export function createConnection(app: Browser, connected: () => void) {
  const [address, wait] = createSignal<string | null>(null);
  const task = createTask(async (uri: string, keep: boolean) => {
    wait(uri);
    try {
      const folder = await connect(uri, keep);
      if (!folder) return;
      connected();
      app.visit(folder);
    } finally {
      wait(null);
    }
  });
  return {
    /** The server being connected to. */
    address,
    problem: () => task.error()?.message,
    connect: (uri: string, keep: boolean) => void (address() || task.run(uri, keep)),
    stop: () => void (address() && stopConnecting()),
  };
}

export type Connection = ReturnType<typeof createConnection>;

export const openServer = (app: Browser) =>
  openDialog((close) => <ConnectDialog connection={createConnection(app, close)} close={close} />);

/** Goes where an address typed in the location bar leads. */
export async function goTo(app: Browser, address: string) {
  const folder = await resolve(app.location()!, address);
  if (folder) app.visit(folder);
}

/** Asks for whatever a server wants to know before it lets anyone in. */
export function answerServers() {
  let closePrompt: (() => void) | undefined;
  onServerAsks((ask) => {
    closePrompt?.();
    closePrompt = ask.kind === "done" ? undefined : openDialog((close) => <SignIn ask={ask} close={close} />);
  });
}
