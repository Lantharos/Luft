import { createEffect, createSignal, displaysOn, untrack } from "@lantharos/adler";
import { profile } from "../store/account.tsx";
import { listen, revision, send, type Query } from "./change.tsx";

const freshFor = 30_000;
type Entry = { data: unknown; time: number; revision: number };
const saved = new Map<string, Entry>();

export function observeAccount(reset: () => void) {
  let owner: string | undefined;
  createEffect(() => {
    const account = profile()?.data?.account?.email;
    if (owner && account !== owner) {
      saved.clear();
      untrack(reset);
    }
    owner = account;
  });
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
