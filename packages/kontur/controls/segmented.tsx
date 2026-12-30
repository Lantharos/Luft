import { createMemo, highContrast, motion, type Accessor } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";
import { squeeze } from "../theme/motion.ts";
import { Icon } from "./icon.tsx";

let segmentNumber = 0;

export function Segmented<T extends string | number | boolean>({
  label,
  current,
  options,
  icons,
  choose,
}: {
  label: string;
  current: Accessor<T>;
  options: readonly (readonly [T, string])[];
  icons?: (value: T) => string;
  choose: (value: T) => void;
}) {
  const selected = createMemo(current);
  const selection = "segment-" + ++segmentNumber;
  const ink = (active: boolean) =>
    active ? (highContrast() ? colors.accentText : colors.accent) : highContrast() ? colors.text : colors.muted;
  return (
    <view
      focusGroup
      class="rounded-full bg-control p-[3px] gap-0.5 items-center"
      accessibility={{ role: "group", label }}
    >
      {options.map(([value, title]) => {
        const active = () => selected() === value;
        return (
          <view
            class="group grow h-[30px] items-center justify-center rounded-full"
            accessibility={() => ({ role: "radio", label: title, checked: active() })}
            style={() => ({
              minWidth: icons ? 33 : options.length <= 3 ? 81 : 58,
              padding: icons ? undefined : [0, 12, 0, 12],
              pressed: { ...squeeze(), background: colors.selected },
              hover: active() ? undefined : { background: colors.hover },
            })}
            onClick={() => {
              if (!active()) choose(value);
            }}
          >
            {() =>
              active() && (
                <view
                  class="absolute inset-0 rounded-full"
                  style={() => ({
                    background: highContrast() ? colors.accent : colors.pressed,
                    layoutId: motion() === "full" ? selection : undefined,
                    boxShadow: { y: 1, blur: 4, color: "#00000022" },
                  })}
                />
              )
            }
            {icons ? (
              () => (
                <Icon
                  name={icons(value)}
                  size={16}
                  color={ink(active())}
                  groupHoverColor={active() ? undefined : colors.text}
                />
              )
            ) : (
              <view
                class="text-body font-medium"
                style={() => ({
                  color: ink(active()),
                })}
              >
                {title}
              </view>
            )}
          </view>
        );
      })}
    </view>
  );
}
