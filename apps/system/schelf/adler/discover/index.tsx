import { createEffect, createMemo, createSignal, post, type Child } from "@lantharos/adler";
import { Failure, Icon, Loading, Section, Sections, t } from "@luft/kontur";
import { Pictures, Products } from "../browse/tiles.tsx";
import { combined, type Collection, type Item, type Section as Place } from "../catalog.ts";
import { catalogAge, discovery } from "../store/data.ts";
import { Picks } from "./picks.tsx";
import { Spotlight } from "./spotlight.tsx";

const SHOWN = 5;
const PICKS = ["easel", "heft", "mailman"];
const DESKTOP = ["Seasons", "Phosphor", "NowPlaying"];
const [spotlight, select] = createSignal(0);

interface ShelfProps {
  title: string;
  more: () => void;
  children: Child;
}

function Shelf({ title, more, children }: ShelfProps) {
  const all = (
    <view
      class="items-center gap-1 h-8 pl-3 pr-2 rounded-full hover:bg-hover active:bg-selected"
      accessibility={{ role: "button", label: t("shelf-see-all") }}
      onClick={more}
    >
      <view class="text-body text-muted font-medium">{t("shelf-see-all")}</view>
      <Icon name="chevron-right" size={14} />
    </view>
  );
  return (
    <Section title={title} action={all}>
      {children}
    </Section>
  );
}

interface DiscoverProps {
  collection: Collection;
  show: (item: Item) => void;
  go: (section: Place) => void;
}

export function Discover({ collection, show, go }: DiscoverProps) {
  const named = (names: string[]) =>
    names.flatMap((name) => collection.items.filter((item) => item.id === "com.lantharos." + name));
  const picks = named(PICKS);
  const desktop = named(DESKTOP);
  const ask = () => post("schelf.discover", null);
  createEffect(() => {
    catalogAge();
    ask();
  });
  const popular = createMemo(() => combined([], discovery()?.data?.popular.slice(0, SHOWN) ?? []));
  const updated = createMemo(() => {
    const seen = new Set([...picks, ...desktop, ...popular()].map((item) => item.id));
    const fresh = discovery()?.data?.updated.filter((item) => !seen.has(item.id)) ?? [];
    return combined([], fresh.slice(0, SHOWN));
  });
  const state = createMemo(() => {
    const reply = discovery();
    return !reply ? "loading" : reply.data ? "ready" : "failed";
  });
  return (
    <Sections>
      <Spotlight data={collection} show={show} selected={spotlight} select={select} />
      <Shelf title={t("discover-picks")} more={() => go("apps")}>
        <Picks items={picks} show={show} />
      </Shelf>
      {() =>
        state() === "ready" ? (
          <Shelf title={t("title-popular")} more={() => go("popular")}>
            <Products items={popular} show={show} from={1} rows={1} />
          </Shelf>
        ) : state() === "loading" ? (
          <Loading label={t("title-popular")} />
        ) : (
          <Failure title={t("discover-offline")} reason={discovery()?.error} retry={ask} />
        )
      }
      <Shelf title={t("discover-desktop")} more={() => go("extensions")}>
        <Pictures items={() => desktop} show={show} />
      </Shelf>
      {() =>
        state() === "ready" && (
          <Shelf title={t("title-updated")} more={() => go("updated")}>
            <Products items={updated} show={show} rows={1} />
          </Shelf>
        )
      }
    </Sections>
  );
}
