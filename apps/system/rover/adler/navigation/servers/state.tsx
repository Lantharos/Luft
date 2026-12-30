import { batch, createEffect, createSignal, feed, post, untrack } from "@lantharos/adler";
import { openDialog, t } from "@luft/kontur";
import type { Browser } from "../../model.ts";
import { ConnectDialog } from "./connect.tsx";
import { SignIn, type Prompt } from "./signIn.tsx";

export interface Server {
  name: string;
  uri: string;
}

/** The addresses connected to lately, and the servers kept in the sidebar. */
export const servers = feed<[string[] | null, Server[] | null]>("rover.servers");
export const nearby = feed<Server[]>("rover.nearby");

const [connecting, wait] = createSignal<string | null>(null);
const [problem, report] = createSignal("");
export { connecting, problem };

let closeConnect: (() => void) | undefined;

export function connect(uri: string, keep: boolean) {
  if (connecting()) return;
  batch(() => {
    report("");
    wait(uri);
  });
  post("rover.connect", [uri, keep]);
}

export function stopConnecting() {
  if (!connecting()) return;
  post("rover.stopConnecting", null);
  wait(null);
}

export const forget = (uri: string, kept: boolean) => post("rover.forget", [uri, kept]);

export function openServer() {
  report("");
  post("rover.nearby", null);
  closeConnect = openDialog((close) => {
    const leave = () => {
      stopConnecting();
      closeConnect = undefined;
      close();
    };
    return <ConnectDialog close={leave} />;
  });
}

/** Follows a connection as it asks for a password, works or fails. */
export function followServers(app: Browser) {
  const prompts = feed<Prompt>("rover.prompt");
  const connected = feed<[string, boolean]>("rover.connected");
  const failed = feed<[string]>("rover.connectFailed");
  let closePrompt: (() => void) | undefined;
  createEffect(() => {
    const server = connected();
    if (!server) return;
    untrack(() => {
      wait(null);
      closeConnect?.();
      closeConnect = undefined;
      post("rover.remember", server);
    });
  });
  createEffect(() => {
    const failure = failed();
    if (!failure) return;
    untrack(() => {
      wait(null);
      const message = failure[0] || t("rover-connect-invalid-address");
      if (closeConnect) report(message);
      else app.ask({ type: "error", message });
    });
  });
  createEffect(() => {
    const prompt = prompts();
    if (!prompt) return;
    untrack(() => {
      closePrompt?.();
      closePrompt =
        prompt.kind === "done" ? undefined : openDialog((close) => <SignIn prompt={prompt} close={close} />);
    });
  });
}
