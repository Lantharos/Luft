import { Failure, t } from "@lantharos/kontur";
import type { Item, Section } from "../catalog.ts";
import { About } from "./about.tsx";
import { Header } from "./header.tsx";
import { createProduct } from "./model.ts";
import { Notices } from "./notices.tsx";
import { Options } from "./options.tsx";
import { Screenshots } from "./screenshots.tsx";

interface ProductPageProps {
  item: Item;
  /** Names the app in the title bar once its own heading is out of sight. */
  title: (name: string) => void;
  show: (item: Item) => void;
  go: (section: Section) => void;
  configure: (extension: string) => void;
}

export function ProductPage({ item, title, show, go, configure }: ProductPageProps) {
  const product = createProduct(item);
  return (
    <view class="flex-col gap-5">
      <Header product={product} onVisibility={(visible) => title(visible ? "" : product.item().name)} />
      <Notices product={product} show={show} />
      <Options product={product} configure={configure} />
      {() => !!product.images().length && <Screenshots images={product.images()} />}
      {() => {
        const reason = !product.record() && product.error();
        return reason ? (
          <Failure title={t("product-failed")} reason={reason} onRetry={product.retry} />
        ) : (
          <About product={product} go={go} />
        );
      }}
    </view>
  );
}
