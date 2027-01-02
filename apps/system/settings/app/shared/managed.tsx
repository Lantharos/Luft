import type { Child } from "@lantharos/adler";
import { Icon, NavTile, t, type IconName } from "@lantharos/kontur";

/** Says that an organization decided this. */
export const Managed = () => (
  <view class="items-center gap-1.5 px-2.5 text-caption text-muted">
    <Icon name="lock" size={12} />
    {t("ui-row-managed")}
  </view>
);

/** A choice an organization made. */
export const ManagedTile = (tile: { icon?: IconName; label: string; value?: Child; picture?: Child }) => (
  <NavTile {...tile} detail={t("ui-row-managed")} />
);
