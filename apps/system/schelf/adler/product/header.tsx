import { createMemo, createSignal, open, textScale } from "@lantharos/adler";
import { Button, Spinner, t } from "@lantharos/kontur";
import { Artwork } from "../browse/tiles.tsx";
import { ActivityFor } from "../management/activity.tsx";
import { locked, Managed, unavailable } from "../permissions/policy.tsx";
import { preview } from "../store/data.ts";
import { remove } from "../store/review.tsx";
import type { Product } from "./model.ts";

const NARROW = 510;

function Get({ product }: { product: Product }) {
  const { item, page, download, install } = product;
  return () => {
    const plan = page()?.plan;
    const blocked = item().origin === "fedora" && unavailable();
    if (!product.known()) return <Spinner />;
    if (plan)
      return locked(plan) ? (
        <Managed app={item().origin !== "fedora"} />
      ) : blocked ? (
        <view class="text-body text-muted min-w-0">{blocked}</view>
      ) : (
        <Button primary disabled={!!preview()} label={t("app-install")} onClick={install} />
      );
    const url = download();
    return url && <Button primary label={t("app-download")} onClick={() => open(url)} />;
  };
}

export function Actions({ product }: { product: Product }) {
  const { item, record, start } = product;
  const ready = createMemo(() => start().ready);
  const keys = createMemo(() => {
    const key = record()?.key;
    const { id, package: name } = item();
    return key ? [key] : ["schelf:" + id, "flathub:" + id, ...(name ? ["system/" + name] : [])];
  });
  const idle = () => (
    <view class="items-center gap-2">
      {() => {
        const installed = record();
        if (!installed?.removable) return null;
        return locked("remove/" + installed.key) ? (
          <Managed />
        ) : (
          <Button label={t("app-remove")} disabled={!!preview()} onClick={() => remove(installed, item().name)} />
        );
      }}
      {() =>
        ready() ? (
          <Button primary label={t("app-open")} onClick={() => start().start()} />
        ) : (
          !record() && item().kind !== "installed" && <Get product={product} />
        )
      }
    </view>
  );
  return () => <ActivityFor keys={keys()} idle={idle} />;
}

export function Header({ product, onVisibility }: { product: Product; onVisibility: (visible: boolean) => void }) {
  const { item, summary, developer, source } = product;
  const [narrow, resize] = createSignal(false);
  const art = createMemo(() => item().icon);
  const says = () => summary() || developer() || source();
  return (
    <view
      class="items-center gap-4 pt-1"
      style={() => ({ wrap: narrow() })}
      onLayout={(width) => resize(width < NARROW * textScale())}
      onVisibility={onVisibility}
    >
      <view class="items-center grow min-w-0 gap-5" style={() => ({ width: narrow() ? "100%" : 0 })}>
        {() => {
          art();
          return <Artwork item={item()} size={92} />;
        }}
        <view class="flex-col grow min-w-0 gap-1">
          <view class="text-page font-semibold" accessibility={{ role: "heading" }}>
            {() => item().name}
          </view>
          {() => says() && <view class="text-label text-muted">{says()}</view>}
        </view>
      </view>
      <Actions product={product} />
    </view>
  );
}
