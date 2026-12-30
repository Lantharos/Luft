import type { Accessor, Child } from "@lantharos/adler";

interface LabelledProps {
  label: string;
  /** What’s wrong with it, while something is. */
  problem?: Accessor<string | null | undefined | false>;
  children: Child;
}

/** Names a field in a form, above it. */
export function Labelled({ label, problem, children }: LabelledProps) {
  return (
    <view class="flex-col gap-1.5 shrink-0">
      <view class="text-body font-medium text-muted pl-4">{label}</view>
      {children}
      {() => {
        const text = problem?.();
        return text && <view class="text-caption text-danger pl-4">{text}</view>;
      }}
    </view>
  );
}
