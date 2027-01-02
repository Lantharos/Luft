import { createEffect, createMemo, createSignal, type Child } from "@lantharos/adler";
import { post } from "@lantharos/adler/shell";
import { Failure, Icon, Loading, Section, Sections, t } from "@lantharos/kontur";
import { Pictures, Products } from "../browse/tiles.tsx";
import type { Item, Section as Place } from "../catalog.ts";
import { catalogAge, discovery, inventory } from "../store/data.ts";
import { Picks } from "./picks.tsx";
import { Spotlight } from "./spotlight.tsx";

/** How many suggestions fill their shelf. */
const SUGGESTIONS = 3;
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
  show: (item: Item) => void;
  go: (section: Place) => void;
}

export function Discover({ show, go }: DiscoverProps) {
  const ask = () => post("schelf.discover", null);
  const owned = createMemo(() =>
    inventory()
      ?.map(({ key }) => key)
      .sort()
      .join("\n"),
  );
  createEffect(() => {
    catalogAge();
    if (owned() !== undefined) ask();
  });
  const state = createMemo(() => {
    const reply = discovery();
    return !reply ? "loading" : reply.data ? "ready" : "failed";
  });
  const front = () => discovery()!.data!;
  return () => {
    if (state() === "loading") return <Loading label={t("title-discover")} />;
    if (state() === "failed")
      return <Failure title={t("discover-offline")} reason={discovery()?.error} onRetry={ask} />;
    return (
      <Sections>
        <Spotlight items={() => front().featured} show={show} selected={spotlight} select={select} />
        {() =>
          front().suggested.length === SUGGESTIONS && (
            <Shelf title={t("discover-suggested")} more={() => go("apps")}>
              <Picks items={front().suggested} show={show} />
            </Shelf>
          )
        }
        <Shelf title={t("title-popular")} more={() => go("popular")}>
          <Products items={() => front().popular} show={show} from={1} rows={1} />
        </Shelf>
        <Shelf title={t("discover-desktop")} more={() => go("extensions")}>
          <Pictures items={() => front().desktop} show={show} />
        </Shelf>
        <Shelf title={t("title-updated")} more={() => go("updated")}>
          <Products items={() => front().updated} show={show} rows={1} />
        </Shelf>
      </Sections>
    );
  };
}
