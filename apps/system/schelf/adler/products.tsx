import { launcher } from "./management/launcher.ts";
import { ActivityFor } from "./management/activity.tsx";
import { copyText, createSignal, onKey, open, post, scheme, textScale, type Child } from "@lantharos/adler";
import { Button, colors, Dialog, DialogLayer, DialogSurface, Icon, IconButton, Scroll, Spinner, t } from "@luft/kontur";
import { categories, type Item, type Section } from "./catalog.ts";
import { day, details, inventory, path, preview, size as bytes, sourceName } from "./store/data.ts";
import { Preferences } from "./management/preferences.tsx";
import { ExtensionControl } from "./management/extensions.tsx";
import { locked, Managed, unavailable } from "./permissions/policy.tsx";
import { AccessDialog } from "./permissions/abilities.tsx";
import { Availability, Release } from "./store/release.tsx";
import { Channels } from "./store/channel.tsx";
import { confirm, remove } from "./store/actions.tsx";
import { AvailableUpdate } from "./store/updates.tsx";
import { Artwork } from "./browse/tiles.tsx";

const [reading, read] = createSignal<(() => Child) | null>(null);
const close = () => read(null);

export function ProductDialog() {
  return <DialogLayer current={reading} />;
}

function readText(title: string, text: string) {
  read(() => () => (
    <Dialog title={title} onClose={close} size="large">
      <view class="min-h-0 h-[320px]">
        <Scroll>
          <view class="text-label leading-[1.5]">{text}</view>
        </Scroll>
      </view>
    </Dialog>
  ));
}

function Description({ name, text }: { name: string; text: string }) {
  const paragraph = text.split("\n")[0]!;
  const intro = paragraph.length <= 210 ? paragraph : paragraph.slice(0, 210).replace(/\s+\S*$/, "") + "…";
  return (
    <view class="flex-col items-start gap-3 bg-raised rounded-group p-4">
      <view class="text-text text-label leading-[1.5]">{intro}</view>
      {intro !== text && <Button label={t("store-more")} onClick={() => readText(name, text)} />}
    </view>
  );
}

function Screenshots({ images }: { images: string[] }) {
  const theme = scheme();
  const [index, select] = createSignal(
    Math.max(
      0,
      images.findIndex((url) => url.endsWith(`/${theme}.webp`)),
    ),
  );
  const [count, setCount] = createSignal(4);
  const [height, setHeight] = createSignal(308);
  const step = (by: number) => select((n) => (n + by + images.length) % images.length);
  const arrow = (next: boolean) =>
    images.length > 1 && (
      <IconButton
        icon={next ? "go-next" : "go-previous"}
        label={t(next ? "screenshots-next" : "screenshots-previous")}
        onClick={() => step(next ? 1 : -1)}
      />
    );
  const expand = () =>
    read(() => () => {
      onKey((key) => {
        if (key.key === "Left") step(-1);
        if (key.key === "Right") step(1);
      });
      return (
        <DialogSurface title={t("screenshots-one")} width={1120} height={740} onClose={close}>
          <view class="items-center shrink-0 h-[60px] pl-5 pr-3">
            <view class="grow min-w-0 truncate text-label font-semibold">{t("screenshots-one")}</view>
            <IconButton icon="x" size={16} label={t("ui-dialog-close")} onClick={close} />
          </view>
          <view class="grow items-center gap-2 min-h-0 px-3 pb-5">
            {arrow(false)}
            <view class="grow min-w-0 h-full items-center justify-center">
              {() => {
                const src = path(images[index()]!)();
                return src ? (
                  <image
                    class="w-full h-full"
                    src={src}
                    fit="contain"
                    accessibility={{ role: "image", label: t("screenshots-numbered", { number: index() + 1 }) }}
                  />
                ) : (
                  <Spinner />
                );
              }}
            </view>
            {arrow(true)}
          </view>
        </DialogSurface>
      );
    });
  const thumbnails = () => {
    const shown = count();
    const start =
      images.length <= shown ? 0 : Math.min(images.length - shown, Math.max(0, index() - Math.floor(shown / 2)));
    return images.slice(start, start + shown).map((image, offset) => {
      const i = start + offset;
      return (
        <view
          class="rounded-small p-[3px] hover:bg-hover"
          style={() => ({ background: i === index() ? colors.accent : "#00000000" })}
          accessibility={() => ({
            role: "button",
            label: t("screenshots-numbered", { number: i + 1 }),
            checked: i === index(),
          })}
          onClick={() => select(i)}
        >
          <image class="w-[68px] h-10 rounded-small" src={path(image)} />
        </view>
      );
    });
  };
  return (
    <view class="flex-col gap-3" onLayout={(width) => setHeight(Math.min(368, Math.round(width * 0.46)))}>
      <view
        class="w-full items-center justify-center"
        style={() => ({ height: height() })}
        onClick={expand}
        accessibility={() => ({ role: "button", label: t("screenshots-numbered", { number: index() + 1 }) })}
      >
        {() => {
          const src = path(images[index()]!)();
          return src ? (
            <image src={src} class="w-full h-full" fit="contain" />
          ) : (
            <Icon name="image" size={40} color={colors.muted} />
          );
        }}
      </view>
      {images.length > 1 && (
        <view
          class="flex-row items-center justify-center gap-2"
          onLayout={(width) => setCount(Math.max(1, Math.floor((width - 82) / 82)))}
        >
          {arrow(false)}
          {thumbnails}
          {arrow(true)}
        </view>
      )}
    </view>
  );
}

function ProductHeader({
  item,
  publisher,
  verified,
  summary,
  children,
}: {
  item: Item;
  publisher?: string;
  verified: boolean;
  summary: string;
  children: Child;
}) {
  const [narrow, resize] = createSignal(false);
  return (
    <view class="flex-col gap-3.5" onLayout={(width) => resize(width < 510 * textScale())}>
      <view class="items-center gap-4" style={() => ({ wrap: narrow() })}>
        <view class="items-center grow gap-4" style={() => ({ width: narrow() ? "100%" : 0 })}>
          <Artwork item={item} size={88} />
          <view class="flex-col gap-1 grow min-w-0">
            <view class="text-page font-semibold text-text" accessibility={{ role: "heading" }}>
              {item.name}
            </view>
            {publisher && (
              <view class="items-center gap-1.5">
                <view class="min-w-0 text-label text-muted">{publisher}</view>
                {verified && (
                  <view accessibility={{ role: "image", label: t("store-verified") }}>
                    <Icon name="shield-check" size={16} color={colors.muted} />
                  </view>
                )}
              </view>
            )}
          </view>
        </view>
        {children}
      </view>
      {summary && <view class="text-label text-text">{summary}</view>}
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
export function Details({
  configure,
  item,
  go,
  show,
}: {
  item: Item;
  configure: (id: string) => void;
  show: (item: Item) => void;
  go: (section: Section) => void;
}) {
  const response = item.kind !== "installed" && details()?.id === item.id ? details() : undefined;
  const page = response?.data;
  const list = inventory();
  const { record, launchId, ready, start } = launcher(item);
  const block = record?.block;
  const pulled = block?.action === "block";

  const source = record
    ? sourceName(record)
    : item.origin === "flathub"
      ? "Flathub"
      : item.origin === "fedora"
        ? page?.added
          ? t("installed-sources")
          : "Fedora"
        : item.kind === "installed"
          ? undefined
          : "schelf.store";
  const access = {
    access: page?.access,
    extension: page?.extension,
    inShell: page?.inShell,
    fullAccess: item.origin === "fedora" || (!!page?.installer && !page.access && !page.extension),
    reason: page?.declared?.unsandboxed,
  };
  const inspect =
    page &&
    record?.source !== "flatpak" &&
    record?.source !== "appImage" &&
    (access.access || access.extension || access.fullAccess);
  const install = (key: string) =>
    confirm({
      kind: "install",
      name: item.name,
      key,
      source,
      size: page?.size,
      ...access,
    });
  const plan = page?.plan;
  const restricted = page?.withdrawn || page?.replacedBy || page?.needsLuft || page?.needsReview?.length;
  const download = !restricted && page?.download?.url.startsWith("https://") ? page.download.url : undefined;
  const noRelease = page && !ready && !record && !plan && !download && !restricted;
  const chooseChannel = page?.choices && page.choices.length > 1;
  const gallery = item.screenshots?.length
    ? item.screenshots
    : page?.screenshots?.map((shot) => shot.url).filter((url) => url.startsWith("https://"));
  const description = plain(page?.description || item.description || "");
  const disk = record ? record.size : page?.disk;
  const downloadSize = !record && page?.size;
  const size =
    downloadSize && disk
      ? t("app-size-download-and-disk", { download: bytes(downloadSize), installed: bytes(disk) })
      : disk
        ? t("app-size-on-disk", { size: bytes(disk) })
        : downloadSize
          ? t("app-size-download", { size: bytes(downloadSize) })
          : null;
  const version = record?.version ?? page?.version;
  const released =
    page?.published && page.version === version ? t("app-released", { date: day(page.published) }) : undefined;
  const origin =
    source && record?.source === "flatpak" && record.installation
      ? t(record.installation === "user" ? "app-source-for-you" : "app-source-for-everyone", { source })
      : source;
  const developer = page?.developer ?? page?.listing?.developer ?? item.developer;
  const summary =
    item.summary !== item.name && item.summary !== source && item.summary !== record?.origin ? item.summary : "";
  const publisher = developer || (record && summary ? undefined : origin);
  const body = description.startsWith(summary + "\n") ? description.slice(summary.length).trim() : description;
  const facts = [
    ["app-source", origin !== publisher ? origin : undefined],
    ["store-install-location", record?.path],
    ["store-app-id", !publisher && !source && item.id !== item.name ? item.id : undefined],
    ["app-channel", chooseChannel ? undefined : page?.channel],
    ["app-version", version, released],
    ["app-size", size],
    ["app-license", page?.license ?? item.licence],
  ].filter(([, value]) => value);
  const groups = item.categories
    .map((key) => key.toLowerCase())
    .filter((key): key is keyof typeof categories => Object.hasOwn(categories, key));
  return (
    <view class="flex-col gap-4">
      <ProductHeader
        item={item}
        publisher={publisher || summary}
        verified={!!developer && !!page?.verified}
        summary={publisher ? summary : ""}
      >
        <ActivityFor
          keys={
            record
              ? [record.key]
              : ["schelf:" + item.id, "flathub:" + item.id, ...(item.package ? ["system/" + item.package] : [])]
          }
          idle={() => (
            <>
              {record?.removable &&
                (locked("remove/" + record.key) ? (
                  <Managed />
                ) : (
                  <Button label={t("app-remove")} disabled={!!preview()} onClick={() => remove(record, item.name)} />
                ))}
              {ready ? (
                <Button primary label={t("app-open")} onClick={start} />
              ) : !record && item.kind !== "installed" ? (
                !response || !list ? (
                  <Spinner />
                ) : plan ? (
                  locked(plan) ? (
                    <Managed app={item.origin !== "fedora"} />
                  ) : item.origin === "fedora" && unavailable() ? (
                    <view class="text-body text-muted min-w-0">{unavailable()}</view>
                  ) : (
                    <Button primary disabled={!!preview()} label={t("app-install")} onClick={() => install(plan)} />
                  )
                ) : download ? (
                  <Button label={t("app-download")} onClick={() => open(download)} />
                ) : null
              ) : null}
            </>
          )}
        />
      </ProductHeader>
      {page && <Availability page={page} show={show} installed={!!record} />}
      {noRelease &&
        (chooseChannel ? (
          <Channels id={item.id} page={page} unavailable installed={false} />
        ) : (
          <view class="text-muted">{t("product-unavailable")}</view>
        ))}
      {!!record?.commands.length && (
        <view class="flex-col gap-2">
          <view class="font-semibold">{t("app-commands")}</view>
          <view class="text-body text-muted">{record.commands.join(" · ")}</view>
        </view>
      )}
      {block && (
        <view class="flex-col gap-1">
          <view class="font-semibold">{t(pulled ? "app-pulled" : "app-warning", { name: item.name })}</view>
          <view class="text-muted text-body">
            {pulled
              ? t("app-pulled-description", { reason: block.note ?? block.reason })
              : (block.note ?? block.reason)}
          </view>
        </view>
      )}
      {!pulled && record && <AvailableUpdate record={record} />}
      {!pulled && record?.source === "extension" && <ExtensionControl id={record.id} configure={configure} />}
      <Preferences name={item.name} record={record} desktop={ready ? launchId : undefined} />
      {(inspect || (chooseChannel && !noRelease)) && (
        <view class="flex-col bg-raised rounded-group p-1">
          {inspect && (
            <view
              class="items-center gap-3 rounded-row px-3 h-11 hover:bg-hover active:bg-selected"
              accessibility={{ role: "button", label: t("store-permissions") }}
              onClick={() => read(() => () => <AccessDialog access={access} close={close} />)}
            >
              <view class="grow">{t("store-permissions")}</view>
              {access.fullAccess && <view class="text-muted text-body">{t("app-full-access")}</view>}
              <Icon name="go-next" size={16} />
            </view>
          )}
          {chooseChannel && !noRelease && <Channels id={item.id} page={page} installed={!!record} />}
        </view>
      )}
      {response?.error && (
        <view class="gap-3 items-center">
          <view class="grow min-w-0 text-muted text-body">{response.error}</view>
          <Button label={t("discover-try-again")} onClick={() => post("schelf.product", item.id)} />
        </view>
      )}
      {gallery?.length ? <Screenshots images={gallery} /> : null}
      {body && body !== item.summary && body !== item.name && <Description name={item.name} text={body} />}
      {page && <Release page={page} readText={readText} />}
      {!!groups.length && (
        <view class="flex-col rounded-group bg-raised p-1">
          {groups.map((key) => (
            <view
              class="items-center gap-3 px-3 h-12 rounded-row hover:bg-hover active:bg-selected"
              accessibility={{ role: "button", label: t(`category-${key}`) }}
              onClick={() => go(key)}
            >
              <Icon name={categories[key]} color={colors.muted} />
              <view class="grow text-text text-label">{t(`category-${key}`)}</view>
              <Icon name="chevron-right" size={15} color={colors.muted} />
            </view>
          ))}
        </view>
      )}
      {!!facts.length && (
        <view class="flex-col gap-2.5">
          {facts.length > 1 && (
            <view class="text-label font-semibold text-text pl-1.5" accessibility={{ role: "heading" }}>
              {t("app-details")}
            </view>
          )}
          <view class="flex-col rounded-group bg-raised p-1">
            {facts.map(([key, value, detail]) => (
              <view class="items-center gap-3 py-3 px-3">
                <view class="text-muted text-label">{t(key!)}</view>
                <view class="flex-col w-0 grow min-w-0 gap-1">
                  <view class="text-text text-body text-right">{value}</view>
                  {detail && <view class="text-muted text-body text-right">{detail}</view>}
                </view>
                {key === "store-install-location" && (
                  <IconButton icon="copy" label={t("store-copy-path")} onClick={() => copyText(value!)} />
                )}
              </view>
            ))}
          </view>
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
