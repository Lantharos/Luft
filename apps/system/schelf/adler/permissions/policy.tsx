import { createMemo } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { Icon, t } from "@lantharos/kontur";
const policy = feed<{ desktop: boolean; downloaded: boolean; sources: boolean; blocked: string[] }>("schelf.policy");
export const unavailable = feed<string | null>("schelf.unavailable");
const blocked = createMemo(() => new Set(policy()?.blocked));
export function locked(key: string) {
  return blocked().has(key);
}
export const desktopAllowed = () => policy()?.desktop;
export const sourceLocked = () => policy()?.sources === false;
export function Managed({ app = false }: { app?: boolean }) {
  return (
    <view class="items-center gap-2 min-w-0">
      <Icon name="lock" size={15} />
      <view class="text-body text-muted min-w-0">
        {t(app && policy()?.downloaded === false ? "schelf-managed-downloaded" : "schelf-managed")}
      </view>
    </view>
  );
}
