import type { Child } from "@lantharos/adler";

/** A page's sections, spaced so one ends before the next begins. */
export function Sections({ children }: { children: Child }) {
  return <view class="flex-col gap-7">{children}</view>;
}

export function Section({ title, action, children }: { title?: string; action?: Child; children: Child }) {
  return (
    <view class="flex-col gap-2.5">
      {title ? (
        <view class="items-center justify-between gap-3 pl-4" style={{ minHeight: 20 }}>
          <view class="min-w-0 truncate text-label font-semibold text-text" accessibility={{ role: "heading" }}>
            {title}
          </view>
          <view style={{ margin: [-4, 0, -4, 0] }}>{action}</view>
        </view>
      ) : (
        action && <view class="justify-end">{action}</view>
      )}
      {children}
    </view>
  );
}

export function Group({ children }: { children: Child }) {
  return <view class="flex-col bg-raised rounded-group p-1">{children}</view>;
}
