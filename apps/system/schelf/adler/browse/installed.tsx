import { apps, createEffect, createMemo, createSignal, post } from "@lantharos/adler";
import {
  createContextMenu,
  Empty,
  Failure,
  Loading,
  MenuButton,
  Segmented,
  Select,
  t,
  type MenuItem,
} from "@luft/kontur";
import { installedItems, type Collection, type Item } from "../catalog.ts";
import { extensionStatus, watchExtensions } from "../extensions/state.tsx";
import { ActivityFor } from "../management/activity.tsx";
import { InstalledExtensions } from "../management/extensions.tsx";
import { launcher } from "../management/launcher.ts";
import { chooseLibrary, createLibrary, format, librarySection, sections } from "../management/library.ts";
import { locked } from "../permissions/policy.tsx";
import { remove } from "../store/review.tsx";
import { inventory, preview } from "../store/data.ts";
import { shortcut } from "../updates/model.ts";
import { Columns } from "./columns.tsx";
import { Endless } from "./more.tsx";
import { Artwork, type ListingProps } from "./tiles.tsx";

const PAGE = 48;

function Tile({ item, show, plain }: { item: Item; show: (item: Item) => void; plain: boolean }) {
  const current = createMemo(() => launcher(item));
  const details = () => show(item);
  const actions = (): MenuItem[][] => {
    const { record, ready, start } = current();
    const first: MenuItem[] = [];
    if (ready) first.push({ label: t("installed-open"), run: start });
    first.push({ label: t("installed-details"), run: details });
    if (!record || preview()) return [first];
    const update = shortcut(record);
    if (update) first.push(update);
    return record.removable && !locked("remove/" + record.key)
      ? [first, [{ label: t("installed-remove"), destructive: true, run: () => remove(record, item.name) }]]
      : [first];
  };
  const { onMenu, menu } = createContextMenu(actions);
  const caption = () => {
    const { record } = current();
    const services = record?.services.filter((service) => service.on).map((service) => service.unit);
    return [record?.version, services?.length ? t("installed-runs", { services: services.join(", ") }) : record?.origin]
      .filter(Boolean)
      .join(" · ");
  };
  const more = () => <MenuButton icon="ellipsis" label={t("installed-more", { name: item.name })} groups={actions} />;
  return (
    <view
      class="grow items-center gap-3 pl-3 pr-1.5 py-2.5 rounded-group bg-raised hover:bg-hover active:bg-selected"
      accessibility={{ role: "button", label: item.name }}
      onClick={details}
      onMenu={onMenu}
    >
      <Artwork item={item} size={plain ? 32 : 42} />
      <view class="flex-col grow min-w-0 gap-0.5">
        <view class="text-label font-medium truncate">{item.name}</view>
        {plain && <view class="text-caption text-muted truncate">{caption}</view>}
      </view>
      {() => {
        const key = current().record?.key;
        return key ? <ActivityFor compact keys={[key]} idle={more} /> : more();
      }}
      {menu}
    </view>
  );
}

function Tiles({ items, show, plain }: ListingProps & { plain: boolean }) {
  const [shown, extend] = createSignal(PAGE);
  return (
    <Endless ready={() => items().length > shown()} load={() => extend((count) => count + PAGE)}>
      <Columns
        items={() => items().slice(0, shown())}
        by={(item) => item.record ?? item.id}
        most={plain ? 2 : 4}
        narrowest={plain ? 330 : 205}
        gap={8}
      >
        {(item) => <Tile item={item()} show={show} plain={plain} />}
      </Columns>
    </Endless>
  );
}

interface LibraryPageProps {
  collection: Collection;
  show: (item: Item) => void;
  configure: (extension: string) => void;
}

export function LibraryPage({ collection, show, configure }: LibraryPageProps) {
  const installed = createMemo(() => installedItems(apps(), collection.items, inventory() ?? []));
  const { items, formats, kind, filter, summary } = createLibrary(installed);
  const none = createMemo(() => !items().length);
  const inExtensions = createMemo(() => librarySection() === "extensions");
  createEffect(() => {
    if (inExtensions()) watchExtensions();
  });
  const loading = () => !inventory() || (inExtensions() && extensionStatus() === undefined);
  return (
    <view class="flex-col gap-4">
      <view class="items-center gap-3 justify-between flex-wrap">
        <Segmented
          label={t("title-installed")}
          current={librarySection}
          options={sections.map((key) => [key, t("installed-" + key)] as const)}
          choose={chooseLibrary}
        />
        <view class="items-center gap-3">
          <view class="text-muted text-body">{summary}</view>
          {() =>
            librarySection() === "apps" &&
            formats().length > 2 && (
              <Select
                label={t("installed-kind")}
                current={kind}
                options={formats().map((key) => [key, format(key)] as const)}
                choose={filter}
              />
            )
          }
        </view>
      </view>
      {() => {
        const section = librarySection();
        const reason = section === "extensions" && extensionStatus();
        if (reason)
          return (
            <Failure
              title={t("installed-extensions-failed")}
              reason={reason}
              retry={() => post("schelf.extensions", true)}
            />
          );
        if (none()) {
          if (loading()) return <Loading label={t("title-installed")} />;
          return section === "packages" ? (
            <Empty icon="package-open" title={t("store-no-packages")} detail={t("installed-empty-packages")} />
          ) : (
            <Empty
              icon={section === "apps" ? "hard-drive" : "puzzle"}
              title={t(section === "apps" ? "installed-empty" : "store-no-extensions")}
            />
          );
        }
        if (section === "extensions") return <InstalledExtensions items={items} show={show} configure={configure} />;
        return <Tiles items={items} show={show} plain={section === "packages"} />;
      }}
    </view>
  );
}
