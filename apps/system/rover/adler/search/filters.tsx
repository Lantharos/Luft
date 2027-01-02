import { Segmented, Select, Switch, t } from "@lantharos/kontur";
import { symbols } from "../listing/art/types.ts";
import { kinds, periods, sizes, type Kind, type Period, type Search, type Size } from "./find.ts";

/** Narrows a search down to a kind, an age and a size. */
export function Filters({ search }: { search: Search }) {
  const { kind, setKind, period, setPeriod, size, setSize, contents, setContents } = search;
  const kindOptions = kinds.map((kind) => [kind, t(`rover-search-kind-${kind}`)] as const);
  const periodOptions = (Object.keys(periods) as Period[]).map(
    (period) => [period, t(`rover-search-modified-${period}`)] as const,
  );
  const sizeOptions = (Object.keys(sizes) as Size[]).map((size) => [size, t(`rover-search-size-${size}`)] as const);
  return (
    <view class="shrink-0 items-center flex-wrap gap-2 mx-5 mb-3">
      <Segmented<Kind>
        label={t("rover-search-kind")}
        options={kindOptions}
        icons={(kind) => symbols[kind === "any" ? "file" : kind]}
        value={kind}
        onChange={setKind}
      />
      <Select label={t("rover-search-modified")} options={periodOptions} value={period} onChange={setPeriod} />
      <Select label={t("rover-search-size")} options={sizeOptions} value={size} onChange={setSize} />
      <view class="grow items-center justify-end gap-3">
        <view class="min-w-0 truncate text-body">{t("rover-search-contents")}</view>
        <Switch label={t("rover-search-contents")} checked={contents} onChange={setContents} />
      </view>
    </view>
  );
}
