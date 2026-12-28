import { createSignal, launch, open } from "@lantharos/adler";
import { colors, Icon, IconButton, t } from "@luft/porcelain";
import { categories, type Item, type Section } from "./catalog.ts";

const captions = new Map(
  ["easel", "draft", "mailman", "magpie", "heft", "Strays", "Focus", "NowPlaying", "Seasons"].map((name) => [
    `com.lantharos.${name}`,
    `product-${name.toLowerCase()}`,
  ]),
);

function Artwork({ item, size }: { item: Item; size: number }) {
  return item.icon ? (
    <image style={{ width: size, height: size, shrink: 0 }} src={item.icon} fit="contain" />
  ) : (
    <Icon name="application-x-executable" size={size} />
  );
}

export function Products({ items, show }: { items: Item[]; show: (item: Item) => void }) {
  const [columns, setColumns] = createSignal(3);
  return (
    <view class="flex-row flex-wrap" onLayout={(width) => setColumns(width < 405 ? 1 : width < 608 ? 2 : 3)}>
      {items.map((item) => {
        const caption = captions.get(item.id);
        const summary = caption ? t(caption) : item.summary;
        return (
          <view
            class="flex-row items-center rounded-xl gap-[11px] px-2 py-2.5 hover:bg-hover active:bg-selected"
            style={() => ({ width: `${100 / columns()}%` })}
            accessibility={{ role: "button", label: item.name }}
            onClick={() => show(item)}
          >
            <Artwork size={49} item={item} />
            <view class="flex-col w-0 grow gap-1">
              <view class="text-text text-base font-semibold truncate">{item.name}</view>
              {summary && <view class="text-muted text-[13px] truncate">{summary}</view>}
            </view>
          </view>
        );
      })}
    </view>
  );
}

function Screenshots({ images }: { images: string[] }) {
  const [index, select] = createSignal(0);
  return (
    <view class="flex-col gap-3">
      <image
        src={() => images[index()]!}
        class="w-full h-[336px] rounded-xl"
        fit="contain"
        accessibility={() => ({ role: "image", label: t("screenshots-numbered", { number: index() + 1 }) })}
      />
      {images.length > 1 && (
        <view class="flex-row items-center justify-center gap-2">
          <IconButton
            icon="go-previous"
            label={t("screenshots-previous")}
            onClick={() => select((n) => (n + images.length - 1) % images.length)}
          />
          {images.map((image, i) => (
            <view
              class="rounded-lg p-[3px] hover:bg-hover"
              style={() => ({ background: i === index() ? colors.accent : "#00000000" })}
              accessibility={{ role: "button", label: t("screenshots-numbered", { number: i + 1 }) }}
              onClick={() => select(i)}
            >
              <image class="w-[68px] h-10 rounded-md" src={image} />
            </view>
          ))}
          <IconButton icon="go-next" label={t("screenshots-next")} onClick={() => select((n) => (n + 1) % images.length)} />
        </view>
      )}
    </view>
  );
}

export function Details({ item, installed, go }: { item: Item; installed: boolean; go: (section: Section) => void }) {
  const label = t(installed ? "app-open" : "product-store");
  const route = item.kind === "extension" ? "extensions" : "apps";
  const activate = () => (installed ? launch(item.id) : open(`https://schelf.store/${route}/${item.id}`));
  const groups = item.categories
    .map((key) => key.toLowerCase())
    .filter((key): key is keyof typeof categories => Object.hasOwn(categories, key));
  return (
    <view class="flex-col gap-6">
      <view class="flex-row items-center gap-4">
        <Artwork item={item} size={76} />
        <view class="flex-col w-0 grow gap-1">
          <view class="text-[17px] font-medium text-text">{item.summary || item.name}</view>
        </view>
        <view
          class="rounded-full bg-selected hover:bg-hover h-10 justify-center items-center px-5 shrink-0"
          onClick={activate}
          accessibility={{ role: "button", label }}
        >
          <view class="text-accent text-sm font-semibold">{label}</view>
        </view>
      </view>
      {item.screenshots?.length ? <Screenshots images={item.screenshots} /> : null}
      {item.description && item.description !== item.summary && (
        <view class="text-text text-[15px] leading-[1.5]">{item.description}</view>
      )}
      <view class="flex-col">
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
        {item.licence && (
          <view class="flex-row px-3 h-11 items-center justify-between">
            <view class="text-text text-[15px]">{t("app-license")}</view>
            <view class="text-muted text-sm">{item.licence}</view>
          </view>
        )}
      </view>
    </view>
  );
}
