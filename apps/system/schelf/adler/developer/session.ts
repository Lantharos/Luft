import { batch, createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { focusSearch } from "@lantharos/kontur";
import { profile, publishers as readPublishers, type Publisher } from "../commands.ts";
import { createPage, forgetPages, type StorePage } from "./answers.ts";
import { forgetChanges } from "./change.tsx";
import type { DashboardPage } from "./dashboard.tsx";

/** Which page of a publisher is open, and the ones before and after it. */
function createHistory() {
  const [pages, replace] = createSignal<DashboardPage[]>([]);
  const [index, move] = createSignal(0);
  const page = createMemo(() => pages()[index()]);
  const canBack = () => index() > 0;
  const canForward = () => index() + 1 < pages().length;
  return {
    page,
    canBack,
    canForward,
    back() {
      if (canBack()) move(index() - 1);
    },
    forward() {
      if (canForward()) move(index() + 1);
    },
    visit: (next: DashboardPage) =>
      batch(() => {
        if (JSON.stringify(page()) === JSON.stringify(next)) return;
        const stack = pages().slice(0, index() + 1);
        replace([...stack, next]);
        move(stack.length);
      }),
    reset() {
      replace([]);
      move(0);
    },
  };
}

/** The pages for people who publish in the store, for whoever is signed in. */
export function developerSession() {
  const [active, setActive] = createSignal(false);
  const [accountOpen, setAccountOpen] = createSignal(false);
  const [selected, select] = createSignal<string | undefined>(undefined);
  const [checking, check] = createSignal(false);
  const [lookup, setLookup] = createSignal<StorePage<Publisher[]> | undefined>(undefined);
  const owner = createMemo(() => profile()?.account?.email);
  const publishers = createMemo(() => lookup()?.content()?.data ?? []);
  const publisher = createMemo(() => publishers().find(({ id }) => id === selected()) ?? publishers()[0]);
  const { reset, ...history } = createHistory();
  createEffect(() => {
    const email = owner();
    forgetPages();
    forgetChanges();
    if (!email) setAccountOpen(false);
    reset();
    select(undefined);
    setActive(false);
    setLookup(email ? createPage(["publishers"], readPublishers) : undefined);
  });
  createEffect(() => {
    if (active() && !publisher()) {
      reset();
      setActive(false);
    }
  });
  const close = () => setAccountOpen(false);
  const account = () => setAccountOpen(true);
  const choose = (next: Publisher) =>
    batch(() => {
      if (publisher()?.id !== next.id) reset();
      select(next.id);
      close();
      focusSearch(false);
      setActive(true);
    });
  createEffect(() => {
    if (!checking() || lookup()?.loading()) return;
    check(false);
    const target = publisher();
    if (target) untrack(() => choose(target));
    else account();
  });
  return {
    ...history,
    active,
    checking,
    enter: () => check(true),
    leave: () => setActive(false),
    accountOpen,
    account,
    close,
    lookup,
    publisher,
    publishers,
    choose,
  };
}
export type DeveloperSession = ReturnType<typeof developerSession>;
