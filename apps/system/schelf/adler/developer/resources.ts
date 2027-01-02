import { createEffect, createSignal, untrack, windowFocused } from "@lantharos/adler";
import { displaysOn, feed, post } from "@lantharos/adler/shell";
import { t } from "@lantharos/kontur";

export type Query = {
  view: string;
  id?: string;
  item?: string;
  channel?: string;
  days?: string;
  action?: object;
  change?: object;
};
type Answer = { request: number; data?: unknown; error?: string; state?: "offline" | "signed-out" };
const reply = feed<Answer>("schelf.dashboard");
let serial = 0;
export function send(query: Query) {
  post("schelf.dashboard", { ...query, request: ++serial });
  return serial;
}
export function listen(request: () => number, done: (data: unknown, error: string, state?: Answer["state"]) => void) {
  createEffect(() => {
    const result = reply();
    if (result?.request !== request()) return;
    if (result.state === "signed-out") post("schelf.account", null);
    untrack(() =>
      done(result.data, result.state ? t("developer-problem-" + result.state) : (result.error ?? ""), result.state),
    );
  });
}
export const [revision, reload] = createSignal(0);

const freshFor = 30_000;
type Entry = { data: unknown; time: number; revision: number };
const saved = new Map<string, Entry>();

export function clearDeveloperCache() {
  saved.clear();
}

export function resource({ view, id, item, channel, days }: Query) {
  const key = JSON.stringify([view, id, item, channel, days]);
  const [content, setContent] = createSignal(saved.get(key));
  const [problem, setProblem] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  let request = 0;
  let generation = 0;

  const refresh = () => {
    if (request) return;
    setLoading(true);
    setProblem("");
    generation = untrack(revision);
    request = send({ view, id, item, channel, days });
  };
  const check = () => {
    const entry = saved.get(key);
    if (!entry || entry.revision !== revision() || Date.now() - entry.time > freshFor) refresh();
  };
  createEffect(() => {
    revision();
    if (displaysOn()) check();
  });
  createEffect(() => {
    if (windowFocused()) untrack(check);
  });
  listen(
    () => request,
    (data, error, state) => {
      request = 0;
      setLoading(false);
      if (error) {
        if (state !== "offline") {
          saved.delete(key);
          setContent(undefined);
        }
        setProblem(error);
        return;
      }
      const result = { data, time: Date.now(), revision: generation };
      saved.set(key, result);
      setContent(result);
      if (generation !== revision()) refresh();
    },
  );
  return { content, problem, loading, refresh };
}
