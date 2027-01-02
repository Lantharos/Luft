import { batch, createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import type { Transition } from "@lantharos/kontur";
import type { Item, Page, Section } from "./catalog.ts";

const KEPT = 32;

/** Which page is open, and the ones before and after it. */
export function createNavigation(files: boolean) {
  const kept = feed<Page[]>("window.restored")() ?? [];
  const [page, setPage] = createSignal<Page>(kept.at(-1) ?? { section: files ? "files" : "discover" });
  const [previous, setPrevious] = createSignal<Page[]>(kept.slice(0, -1));
  const [next, setNext] = createSignal<Page[]>([]);
  let transition: Transition | undefined;
  let offset = 0;

  if (!files)
    createEffect(() => {
      const pages = [...previous(), page()].filter((item) => item.section !== "files");
      post("window.keep", pages.slice(-KEPT));
    });

  const left = (): Page => ({ ...page(), offset });
  const open = (destination: Page, how?: Transition) => {
    transition = how;
    offset = destination.offset ?? 0;
    setPage(destination);
  };
  const visit = (destination: Page) =>
    batch(() => {
      setPrevious([...previous(), left()]);
      setNext([]);
      open(destination, destination.product || destination.extension ? "forward" : "section");
    });
  const back = () =>
    batch(() => {
      const last = previous().at(-1);
      if (!last) return;
      setNext([...next(), left()]);
      setPrevious(previous().slice(0, -1));
      open(last, "back");
    });
  const forward = () =>
    batch(() => {
      const following = next().at(-1);
      if (!following) return;
      setPrevious([...previous(), left()]);
      setNext(next().slice(0, -1));
      open(following, "forward");
    });
  /** Changes with the page, but not with the words of a search. */
  const place = createMemo(() => {
    const { section, product, extension, subpage, query } = page();
    return JSON.stringify([section, product?.id, product?.record, extension, subpage, !!query]);
  });

  return {
    page,
    place,
    visit,
    back,
    forward,
    canBack: () => !!previous().length,
    canForward: () => !!next().length,
    transition: () => transition,
    scrolled: (to: number) => (offset = to),
    go(section: Section) {
      const { product, extension, query, section: current } = page();
      if (product || extension || query || current !== section) visit({ section });
    },
    show: (product: Item) => visit({ section: untrack(page).section, product }),
    configure: (extension: string) => visit({ section: "installed", extension }),
    search(query: string) {
      const { section, query: current } = page();
      if (!query.trim()) {
        if (current) back();
      } else if (current) {
        batch(() => {
          setNext([]);
          open({ section, query });
        });
      } else visit({ section, query });
    },
  };
}

export type Navigation = ReturnType<typeof createNavigation>;
