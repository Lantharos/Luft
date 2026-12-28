import { app, createSignal, launch, open, post, scheme } from "@lantharos/adler";
import { Button, colors, Icon, IconButton, Spinner, t } from "@luft/porcelain";
import { categories, type Item, type Section } from "./catalog.ts";
import { desktop, details, inventory, path, preview, size as bytes } from "./store/data.ts";
import { Preferences } from "./management/preferences.tsx";
import { ExtensionControl } from "./management/extensions.tsx";
import { locked, Managed, unavailable } from "./permissions/policy.tsx";
import { Release } from "./store/release.tsx";
import { Channels } from "./store/channel.tsx";
import { AvailableUpdate, confirm, remove } from "./store/actions.tsx";
import { Artwork } from "./browse/tiles.tsx";

function Screenshots({ images }: { images: string[] }) {
  const theme = scheme();
  const [index, select] = createSignal(
    Math.max(
      0,
      images.findIndex((url) => url.endsWith(`/${theme}.webp`)),
    ),
  );
  const [count, setCount] = createSignal(4);
  const [height, setHeight] = createSignal(368);
  const thumbnails = () => {
    const shown = count();
    const start = images.length <= shown ? 0 : Math.min(images.length - shown, Math.max(0, index() - Math.floor(shown / 2)));
    return images.slice(start, start + shown).map((image, offset) => {
      const i = start + offset;
      return (
        <view
          class="rounded-lg p-[3px] hover:bg-hover"
          style={() => ({ background: i === index() ? colors.accent : "#00000000" })}
          accessibility={() => ({
            role: "button",
            label: t("screenshots-numbered", { number: i + 1 }),
            checked: i === index(),
          })}
          onClick={() => select(i)}
        >
          <image class="w-[68px] h-10 rounded-md" src={path(image)} />
        </view>
      );
    });
  };
  return (
    <view class="flex-col gap-3" onLayout={(width) => setHeight(Math.min(440, Math.round(width * 0.52)))}>
      <image
        src={() => path(images[index()]!)()}
        class="w-full rounded-xl"
        style={() => ({ height: height() })}
        fit="contain"
        accessibility={() => ({ role: "image", label: t("screenshots-numbered", { number: index() + 1 }) })}
      />
      {images.length > 1 && (
        <view
          class="flex-row items-center justify-center gap-2"
          onLayout={(width) => setCount(Math.max(1, Math.floor((width - 82) / 82)))}
        >
          <IconButton
            icon="go-previous"
            label={t("screenshots-previous")}
            onClick={() => select((n) => (n + images.length - 1) % images.length)}
          />
          {thumbnails}
          <IconButton icon="go-next" label={t("screenshots-next")} onClick={() => select((n) => (n + 1) % images.length)} />
        </view>
      )}
    </view>
  );
}

function plain(text: string) {
  return text
    .replace(/<\/(p|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}
export function Details({ item, go, show }: { item: Item; show: (item: Item) => void; go: (section: Section) => void }) {
  const response = item.kind !== "installed" && details()?.id === item.id ? details() : undefined;
  const page = response?.data;
  const list = inventory();
  const record = list?.find((row) =>
    item.record
      ? row.key === item.record
      : row.listing === item.id ||
        row.id === item.id ||
        desktop(row) === item.id ||
        (item.origin === "fedora" && row.source === "system" && row.id === item.package),
  );
  const launchId = record ? desktop(record) : item.id;
  const block = record?.block;
  const pulled = block?.action === "block";
  const ready = !!list && !pulled && app(launchId).launchable;
  const source =
    record?.origin ??
    (item.origin === "flathub"
      ? "Flathub"
      : item.origin === "fedora"
        ? page?.added
          ? t("installed-sources")
          : "Fedora"
        : item.kind === "installed"
          ? undefined
          : "schelf.store");
  const route = item.kind === "extension" ? "extensions" : "apps";
  const install = () =>
    confirm({
      kind: "install",
      name: item.name,
      key: page!.plan,
      source,
      size: page?.size,
      access: page?.access,
      extension: page?.extension,
      inShell: page?.inShell,
      fullAccess: item.origin === "fedora" || (!!page?.installer && !page.access && !page.extension),
    });
  const gallery = item.screenshots?.length
    ? item.screenshots
    : page?.screenshots?.map((shot) => shot.url).filter((url) => url.startsWith("https://"));
  const description = plain(page?.description || item.description || "");
  const size = record?.size ?? page?.size;
  const developer = page?.developer ?? page?.listing?.developer ?? item.developer;
  const summary = item.summary !== item.name && item.summary !== source ? item.summary : "";
  const facts = [
    ["source", summary || developer ? source : undefined],
    ["channel", page?.choices?.length && page.choices.length > 1 ? undefined : page?.channel],
    ["version", record?.version ?? page?.version],
    [
      "size",
      !record && page?.disk && size
        ? t("app-size-download-and-disk", { download: bytes(size), installed: bytes(page.disk) })
        : size
          ? bytes(size)
          : null,
    ],
    ["license", page?.license ?? item.licence],
  ].filter(([, value]) => value);
  const groups = item.categories
    .map((key) => key.toLowerCase())
    .filter((key): key is keyof typeof categories => Object.hasOwn(categories, key));
  return (
    <view class="flex-col gap-6">
      <view class="flex-row items-center gap-4">
        <Artwork item={item} size={84} />
        <view class="flex-col w-0 grow gap-2">
          {summary && <view class="text-[17px] font-medium text-text">{summary}</view>}
          {developer && (
            <view class="items-center gap-2">
              <view class="min-w-0 text-sm text-muted">{t("product-by", { developer })}</view>
              {page?.verified && (
                <view accessibility={{ role: "image", label: t("store-verified") }}>
                  <Icon name="shield-check" size={16} color={colors.muted} />
                </view>
              )}
            </view>
          )}
          {!summary && !developer && <view class="text-[15px] text-muted">{source || item.id}</view>}
        </view>
        {record?.removable &&
          (locked("remove/" + record.key) ? (
            <Managed />
          ) : (
            <Button label={t("app-remove")} disabled={!!preview()} onClick={() => remove(record)} />
          ))}
        {ready ? (
          <Button
            primary
            label={t("app-open")}
            onClick={() => (record?.desktop && !preview() ? post("schelf.launch", record.key) : launch(launchId))}
          />
        ) : !record && item.kind !== "installed" ? (
          !response || !list ? (
            <Spinner />
          ) : page?.plan ? (
            locked(page.plan) ? (
              <Managed app={item.origin !== "fedora"} />
            ) : item.origin === "fedora" && unavailable() ? (
              <view class="text-sm text-muted min-w-0">{unavailable()}</view>
            ) : (
              <Button primary disabled={!!preview()} label={t("app-install")} onClick={install} />
            )
          ) : page?.download?.url.startsWith("https://") ? (
            <Button primary label={t("app-download")} onClick={() => open(page.download!.url)} />
          ) : (
            !page?.withdrawn &&
            !page?.needsLuft &&
            source === "schelf.store" && (
              <Button primary label={t("product-store")} onClick={() => open(`https://schelf.store/${route}/${item.id}`)} />
            )
          )
        ) : null}
      </view>
      {!!record?.commands.length && (
        <view class="flex-col gap-2">
          <view class="font-semibold">{t("app-commands")}</view>
          <view class="text-sm text-muted">{record.commands.join(" · ")}</view>
        </view>
      )}
      {block && (
        <view class="flex-col gap-1">
          <view class="font-semibold">{t(pulled ? "app-pulled" : "app-warning", { name: item.name })}</view>
          <view class="text-muted text-sm">
            {pulled ? t("app-pulled-description", { reason: block.note ?? block.reason }) : (block.note ?? block.reason)}
          </view>
        </view>
      )}
      {!pulled && record && <AvailableUpdate record={record} />}
      {!pulled && record?.source === "extension" && <ExtensionControl id={record.id} />}
      {response?.error && (
        <view class="gap-3 items-center">
          <view class="grow min-w-0 text-muted text-sm">{response.error}</view>
          <Button label={t("discover-try-again")} onClick={() => post("schelf.product", item.id)} />
        </view>
      )}
      {gallery?.length ? <Screenshots images={gallery} /> : null}
      {description && description !== item.summary && <view class="text-text text-[15px] leading-[1.5]">{description}</view>}
      {page && <Release page={page} show={show} />}
      <view class="flex-col">
        <Preferences name={item.name} record={record} desktop={ready ? launchId : undefined} />
        {groups.map((key) => (
          <view
            class="flex-row items-center gap-3 px-3 h-11 rounded-xl hover:bg-hover"
            accessibility={{ role: "button", label: t(`category-${key}`) }}
            onClick={() => go(key)}
          >
            <Icon name={categories[key]} color={colors.muted} />
            <view class="grow text-text text-[15px]">{t(`category-${key}`)}</view>
            <Icon name="go-next" size={16} color={colors.muted} />
          </view>
        ))}
        {page?.choices && page.choices.length > 1 && <Channels id={item.id} page={page} />}
      </view>
      {!!facts.length && (
        <view class="flex-col">
          <view class="text-lg font-semibold text-text mb-2" accessibility={{ role: "heading" }}>
            {t("app-details")}
          </view>
          {facts.map(([key, value]) => (
            <view class="items-center gap-6 py-2">
              <view class="text-muted text-[15px]">{t("app-" + key)}</view>
              <view class="text-text text-sm w-0 grow text-right">{value}</view>
            </view>
          ))}
        </view>
      )}
      {page?.homepage?.startsWith("https://") && (
        <view>
          <Button label={t("app-website")} onClick={() => open(page.homepage!)} />
        </view>
      )}
    </view>
  );
}
