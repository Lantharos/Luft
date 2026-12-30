import type { Child } from "@lantharos/adler";

export function permissionRow(label: string, control: Child, hint?: string) {
  return (
    <view class="items-center gap-4 py-2" style={{ minHeight: 52 }}>
      <view class="flex-col grow min-w-0 gap-0.5">
        <view class="text-label font-medium">{label}</view>
        {hint && <view class="text-body text-muted">{hint}</view>}
      </view>
      {control}
    </view>
  );
}
