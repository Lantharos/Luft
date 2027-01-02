import { createMemo } from "@lantharos/adler";
import { Icon, t } from "@lantharos/kontur";
import { policy } from "../commands.ts";

const blocked = createMemo(() => new Set(policy().blocked));

/** Whether the organization doesn’t allow a plan. */
export const locked = (plan: string) => blocked().has(plan);

export function Managed({ app = false }: { app?: boolean }) {
  return (
    <view class="items-center gap-2 min-w-0">
      <Icon name="lock" size={15} />
      <view class="text-body text-muted min-w-0">
        {t(app && !policy().downloaded ? "schelf-managed-downloaded" : "schelf-managed")}
      </view>
    </view>
  );
}
