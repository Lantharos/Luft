import { createMemo } from "@lantharos/adler";
import { Failure, t } from "@luft/kontur";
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
  const images = createMemo(() => {
    const own = product.item().screenshots;
    const listed = own?.length ? own : product.page()?.screenshots?.map((shot) => shot.url);
    return (listed ?? []).filter((url) => /^(https:\/\/|bundled:)/.test(url)).join("\n");
  });
  return (
    <view class="flex-col gap-5">
      <Header product={product} onVisibility={(visible) => title(visible ? "" : product.item().name)} />
      <Notices product={product} show={show} />
      <Options product={product} configure={configure} />
      {() => images() && <Screenshots images={images().split("\n")} />}
      {() => {
        const reason = !product.record() && product.error();
        return reason ? (
          <Failure title={t("product-failed")} reason={reason} retry={product.ask} />
        ) : (
          <About product={product} go={go} />
        );
      }}
    </view>
  );
}
