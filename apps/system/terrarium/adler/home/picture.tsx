import { Icon, Ring, colors, t } from "@luft/kontur";
import type { Kind, Machine } from "../types.ts";

export const kindIcons: Record<Kind, string> = { luft: "monitor", windows: "windows", disc: "disc-3" };

/** A machine’s screen: live while it runs, dim while it rests, and blank before it has shown anything. */
export function ScreenPicture({ machine }: { machine: Machine }) {
  const { state, picture, preparing, kind } = machine;
  if (state === "preparing")
    return (
      <view class="absolute inset-0 items-center justify-center bg-raised">
        <Ring label={t("terrarium-state-preparing")} fraction={() => preparing ?? 0} size={52} />
      </view>
    );
  if (state === "off" || !picture)
    return (
      <view class="absolute inset-0 items-center justify-center bg-raised">
        <Icon name={kindIcons[kind]} size={34} color={colors.muted} />
      </view>
    );
  return (
    <view class="absolute inset-0" style={{ background: "#000000" }}>
      <image class="size-full" src={picture} fit="cover" style={{ opacity: state === "running" ? 1 : 0.38 }} />
    </view>
  );
}
