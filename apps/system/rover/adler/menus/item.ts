import { t, type IconName, type MenuItem, type PlainMessageId } from "@lantharos/kontur";

/** A line of a menu with the keys that do the same. */
export const item = (label: PlainMessageId, icon: IconName, onClick: () => void, trailing?: string): MenuItem => ({
  label: t(label),
  icon,
  onClick,
  trailing,
});
