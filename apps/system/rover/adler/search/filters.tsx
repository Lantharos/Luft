import { Segmented, Select, Switch, t } from "@lantharos/kontur";
import { symbols } from "../listing/types.ts";
import { kinds, periods, sizes, type Kind, type Period, type Search, type Size } from "./find.ts";

const named = <T extends string>(filter: string, values: readonly T[]) =>
  values.map((value) => [value, t(`rover-search-${filter}-${value}`)] as const);

/** Narrows a search down to a kind, an age and a size. */
export function Filters({ search }: { search: Search }) {
  const { kind, setKind, period, setPeriod, size, setSize, contents, setContents } = search;
  return (
    <view class="shrink-0 items-center flex-wrap gap-2 mx-5 mb-3">
      <Segmented<Kind>
        label={t("rover-search-kind")}
        options={named("kind", kinds)}
        icons={(kind) => symbols[kind === "any" ? "file" : kind]}
        value={kind}
        onChange={setKind}
      />
      <Select
        label={t("rover-search-modified")}
        options={named("modified", Object.keys(periods) as Period[])}
        value={period}
        onChange={setPeriod}
      />
      <Select
        label={t("rover-search-size")}
        options={named("size", Object.keys(sizes) as Size[])}
        value={size}
        onChange={setSize}
      />
      <view class="grow items-center justify-end gap-3">
        <view class="min-w-0 truncate text-body">{t("rover-search-contents")}</view>
        <Switch label={t("rover-search-contents")} checked={contents} onChange={setContents} />
      </view>
    </view>
  );
}
