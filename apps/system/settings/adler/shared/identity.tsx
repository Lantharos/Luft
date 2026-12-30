import type { Child } from "@lantharos/adler";
import { IconButton } from "@luft/kontur";

interface IdentityProps {
  picture: Child;
  name: Child;
  detail: Child;
  /** Says what changing the name does, when it can change. */
  rename?: { label: string; run: () => void } | false;
}

/** Who or what a page belongs to. */
export function Identity({ picture, name, detail, rename }: IdentityProps) {
  return (
    <view class="items-center gap-5 px-3 py-2">
      {picture}
      <view class="grow min-w-0 flex-col gap-1">
        <view class="items-center gap-1.5">
          <view class="min-w-0 text-page font-semibold truncate">{name}</view>
          {rename && <IconButton icon="pen-line" label={rename.label} onClick={rename.run} />}
        </view>
        <view class="text-body text-muted truncate">{detail}</view>
      </view>
    </view>
  );
}
