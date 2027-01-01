import { colors } from "../theme/colors.ts";

/** Keys to press together, drawn as they look. */
export const Keys = ({ keys }: { keys: string[] }) => (
  <view class="items-center gap-1 shrink-0" accessibility={{ role: "group", label: keys.join(" + ") }}>
    {keys.map((key) => (
      <view
        class="items-center justify-center px-2 rounded-small text-caption font-medium text-muted"
        style={{ height: 24, minWidth: 24, background: colors.control }}
      >
        {key}
      </view>
    ))}
  </view>
);
