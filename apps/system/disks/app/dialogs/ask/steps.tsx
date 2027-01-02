import type { Accessor } from "@lantharos/adler";
import { colors, Icon, Spinner, type IconName } from "@lantharos/kontur";

export interface Step {
  icon: IconName;
  label: string;
  /** What stands at the end, such as a size. */
  value?: string;
  /** What’s lost by it. */
  loss?: string | null;
}

export type StepState = "planned" | "running" | "done" | "failed";

interface StepsProps {
  steps: Step[];
  state: (index: number) => StepState;
  /** How far along the running step is, when it says. */
  progress?: Accessor<string | null>;
}

/** What’s about to happen, and how far it is once it does. */
export function Steps({ steps, state, progress }: StepsProps) {
  return (
    <view class="flex-col gap-3">
      {steps.map(({ icon, label, value, loss }, index) => {
        const now = () => state(index);
        return (
          <view class="items-start gap-3">
            <view class="size-5 shrink-0 items-center justify-center">
              {() => {
                if (now() === "running") return <Spinner size={16} />;
                if (now() === "done") return <Icon name="check" size={16} color={colors.accent} />;
                if (now() === "failed") return <Icon name="x" size={16} color={colors.danger} />;
                return <Icon name={icon} size={16} color={loss ? colors.danger : colors.muted} />;
              }}
            </view>
            <view class="grow w-0 flex-col gap-0.5">
              <view class="text-body">{label}</view>
              {() => loss && now() === "planned" && <view class="text-caption text-danger">{loss}</view>}
            </view>
            <view class="shrink-0 text-body text-muted tabular-nums">
              {() => (now() === "running" && progress?.()) || value}
            </view>
          </view>
        );
      })}
    </view>
  );
}
