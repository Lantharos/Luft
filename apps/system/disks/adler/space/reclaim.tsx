import { Button, bytes, colors, Icon, IconButton, Section, t, Tiles } from "@luft/kontur";
import type { Reclaim } from "../state/types.ts";

const places = [
  ["trash", "trash-2", "disks-reclaim-trash", "disks-reclaim-trash-action"],
  ["downloads", "folder-download", "disks-reclaim-old-downloads", "disks-reclaim-downloads-action"],
  ["caches", "zap", "disks-reclaim-caches", "disks-reclaim-caches-action"],
] as const;

/** What can go to make room. */
export function Reclaiming({ reclaim }: { reclaim: Reclaim }) {
  return (
    <view class="flex-col gap-7">
      <Section title={t("disks-reclaim")}>
        <Tiles columns={3} narrowest={180} fill>
          {places.map(([what, icon, label, action]) => {
            const amount = reclaim[what];
            return (
              amount && (
                <view class="grow flex-col gap-3.5 rounded-group bg-raised px-4 pt-3.5 pb-4">
                  <view class="items-center gap-2.5">
                    <view class="grow min-w-0 text-body font-medium truncate">{t(label)}</view>
                    <Icon name={icon} size={17} color={colors.muted} />
                  </view>
                  <view class="text-page font-semibold tabular-nums">{bytes(amount.size)}</view>
                  <view class="items-start">
                    <Button label={t(action)} disabled={!amount.size} onClick={() => {}} />
                  </view>
                </view>
              )
            );
          })}
        </Tiles>
      </Section>
      {reclaim.largest.length > 0 && (
        <Section title={t("disks-reclaim-largest")}>
          <Tiles>
            {reclaim.largest.map(({ path, size }) => (
              <view
                class="grow items-center gap-3 rounded-group bg-raised pl-4 pr-2.5 py-2.5"
                style={{ hover: { background: colors.hover } }}
                accessibility={{ role: "button", label: t("disks-space-show"), value: path.at(-1) }}
                onClick={() => {}}
              >
                <Icon name="file" size={22} color={colors.muted} />
                <view class="grow min-w-0 flex-col gap-0.5">
                  <view class="text-body font-medium truncate">{path.at(-1)}</view>
                  <view class="text-caption text-muted truncate">{bytes(size)}</view>
                </view>
                <IconButton icon="trash-2" label={t("disks-space-trash")} onClick={() => {}} />
              </view>
            ))}
          </Tiles>
        </Section>
      )}
    </view>
  );
}
