import { batch, createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { focusSearch } from "@lantharos/kontur";
import type { Account, DashboardPublisher } from "./types.ts";
import { profile } from "../store/account.tsx";
import { forgetChanges } from "./change.tsx";
import { clearDeveloperCache, resource } from "./resources.ts";
import type { DashboardPage } from "./dashboard.tsx";

export function developerSession() {
  const [active, setActive] = createSignal(false);
  const [accountOpen, setAccountOpen] = createSignal(false);
  const [selected, select] = createSignal<string | undefined>(undefined);
  const [checking, check] = createSignal(false);
  const [lookup, setLookup] = createSignal<ReturnType<typeof resource> | undefined>(undefined);
  const owner = createMemo(() => profile()?.data?.account?.email);
  const publishers = createMemo(() => (lookup()?.content()?.data as Account | undefined)?.publishers ?? []);
  const publisher = createMemo(() => publishers().find((p) => p.id === selected()) ?? publishers()[0]);
  const [history, replace] = createSignal<DashboardPage[]>([]);
  const [index, move] = createSignal(0);
  const page = createMemo(() => history()[index()]);
  const reset = () => {
    replace([]);
    move(0);
  };
  createEffect(() => {
    const email = owner();
    clearDeveloperCache();
    forgetChanges();
    if (!email) setAccountOpen(false);
    reset();
    select(undefined);
    setActive(false);
    setLookup(email ? resource({ view: "publishers" }) : undefined);
  });
  createEffect(() => {
    if (active() && !publisher()) {
      reset();
      setActive(false);
    }
  });
  const leave = () => setActive(false);
  const close = () => setAccountOpen(false);
  const account = () => setAccountOpen(true);
  const choose = (next: DashboardPublisher) =>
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
  const enter = () => check(true);
  const visit = (next: DashboardPage) =>
    batch(() => {
      const current = page();
      if (
        current &&
        current.view === next.view &&
        current.id === next.id &&
        current.tab === next.tab &&
        current.channel === next.channel &&
        current.item === next.item
      )
        return;
      const stack = history().slice(0, index() + 1);
      replace([...stack, next]);
      move(stack.length);
    });
  const canBack = () => index() > 0;
  const canForward = () => index() + 1 < history().length;
  const back = () => {
    if (canBack()) move(index() - 1);
  };
  const forward = () => {
    if (canForward()) move(index() + 1);
  };
  return {
    active,
    enter,
    leave,
    checking,
    accountOpen,
    account,
    close,
    lookup,
    publisher,
    publishers,
    choose,
    page,
    visit,
    canBack,
    canForward,
    back,
    forward,
  };
}
export type DeveloperSession = ReturnType<typeof developerSession>;
