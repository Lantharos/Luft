import { Button, bytes, colors, Icon, IconButton, Section, Spinner, t, Tiles } from "@lantharos/kontur";
import { confirm } from "../dialogs/ask/confirm.tsx";
import type { Amount, Reclaim } from "../state/types.ts";
import { clean, show } from "./state.ts";
import { askToTrash } from "./tiles.ts";

const places = [
  ["trash", "trash-2", "disks-reclaim-trash"],
  ["downloads", "folder-download", "disks-reclaim-old-downloads"],
  ["caches", "zap", "disks-reclaim-caches"],
] as const;
type What = (typeof places)[number][0];

function askToClean(what: What, { size, items }: Amount) {
  const question = `disks-clean-${what}`;
  confirm({
    about: "space",
    title: t(question),
    detail: t(question + "-description", { size: bytes(size), count: items }),
    action: t(question + "-action"),
    work: () => clean(what),
  });
}

/** What can go to make room. */
export function Reclaiming({ reclaim }: { reclaim: Reclaim }) {
  return (
    <view class="flex-col gap-7">
      <Section title={t("disks-reclaim")}>
        <Tiles columns={3} narrowest={180} fill>
          {places.map(([what, icon, label]) => {
            const amount = reclaim[what];
            return (
              amount && (
                <view class="grow flex-col gap-3.5 rounded-group bg-raised px-4 pt-3.5 pb-4">
                  <view class="items-center gap-2.5">
                    <view class="grow min-w-0 text-body font-medium truncate">{t(label)}</view>
                    {amount.measured ? <Icon name={icon} size={17} color={colors.muted} /> : <Spinner size={15} />}
                  </view>
                  <view class="text-page font-semibold tabular-nums">{bytes(amount.size)}</view>
                  <view class="items-start">
                    <Button
                      label={t(`disks-reclaim-${what}-action`)}
                      disabled={!amount.measured || !amount.size}
                      onClick={() => askToClean(what, amount)}
                    />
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
                onClick={() => show(path)}
              >
                <Icon name="file" size={22} color={colors.muted} />
                <view class="grow min-w-0 flex-col gap-0.5">
                  <view class="text-body font-medium truncate">{path.at(-1)}</view>
                  <view class="text-caption text-muted truncate">{bytes(size)}</view>
                </view>
                <IconButton
                  icon="trash-2"
                  label={t("disks-space-trash")}
                  onClick={() => askToTrash(path, size, "file")}
                />
              </view>
            ))}
          </Tiles>
        </Section>
      )}
    </view>
  );
}
