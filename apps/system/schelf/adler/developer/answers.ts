import { createEffect, createSignal, createTask, untrack, windowFocused, windowShown } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import type { Answer } from "../commands.ts";

/** The store couldn’t be asked, which says nothing about what was there before. */
export class Unreachable extends Error {}

/** What the store said, or an error that says why it said nothing. */
export async function answered<T>(asked: Promise<Answer<T>>): Promise<T> {
  const answer = await asked;
  if (answer.state === "answered") return answer.data;
  if (answer.state === "offline") throw new Unreachable(t("developer-problem-offline"));
  throw new Error(t("developer-problem-signed-out"));
}

const [revision, count] = createSignal(0);
/** Has every page that’s open ask the store again. */
export const askAgain = () => void count((value) => value + 1);

const FRESH = 30_000;

interface Content<T> {
  data: T;
  time: number;
  revision: number;
}
let kept = new Map<string, Content<unknown>>();

/** Forgets what pages showed, such as when someone else signs in. */
export function forgetPages() {
  kept = new Map();
}

/**
 * What the store says for a page called `name`. What it said before is there at once, and stays while the store can’t be
 * reached. It’s asked again once that’s old and someone looks at the page.
 */
export function createPage<T>(name: string[], ask: () => Promise<Answer<T>>) {
  const pages = kept as Map<string, Content<T>>;
  const key = JSON.stringify(name);
  const [content, show] = createSignal(pages.get(key));
  const asking = createTask(async () => {
    let asked: number;
    do {
      asked = revision();
      try {
        const found = { data: await answered(ask()), time: Date.now(), revision: asked };
        pages.set(key, found);
        show(found);
      } catch (error) {
        if (!(error instanceof Unreachable)) {
          pages.delete(key);
          show(undefined);
        }
        throw error;
      }
    } while (asked !== revision());
  });
  const { busy: loading, error } = asking;
  const refresh = () => {
    if (!untrack(loading)) void untrack(asking.run);
  };
  const check = () => {
    const current = revision();
    const before = pages.get(key);
    if (before?.revision !== current || Date.now() - before.time > FRESH) refresh();
  };
  createEffect(() => {
    if (windowShown()) check();
  });
  createEffect(() => {
    if (windowFocused()) untrack(check);
  });
  return { content, problem: () => error()?.message, loading, refresh };
}
export type StorePage<T> = ReturnType<typeof createPage<T>>;
