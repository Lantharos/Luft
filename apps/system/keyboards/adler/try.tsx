import { colors, enter } from "@luft/kontur";

interface TryProps {
  label: string;
  text?: string;
  /** What’s typed but not settled yet. */
  typing?: string;
  choices?: string[];
}

function Choices({ choices }: { choices: string[] }) {
  return (
    <view
      class="absolute p-1 gap-0.5 rounded-group bg-popup"
      style={{
        inset: [null, null, 34, -12],
        borderWidth: 1,
        borderColor: colors.line,
        boxShadow: { y: 6, blur: 20, color: "#00000040" },
        ...enter(0, 4, 1, 140),
      }}
    >
      {choices.map((choice, index) => (
        <view
          class="shrink-0 h-9 items-center gap-2 px-3 rounded-row"
          style={{ background: index ? undefined : colors.controlHover }}
        >
          <view class="text-caption text-muted">{index + 1}</view>
          <view class="text-label">{choice}</view>
        </view>
      ))}
    </view>
  );
}

/** A place to type with what’s being made, before it’s used anywhere else. */
export function Try({ label, text = "", typing, choices }: TryProps) {
  return (
    <view
      class="grow items-start px-5 py-4 rounded-group bg-field"
      style={{ minHeight: 64 }}
      accessibility={{ role: "textbox", label }}
    >
      {text || typing ? (
        <view class="text-title">
          <view>{text.replace(/ $/, "\u00a0")}</view>
          {typing && (
            <view class="shrink-0">
              <view class="shrink-0">
                <view>{typing}</view>
                <view class="absolute bg-accent rounded-full" style={{ inset: [null, 0, -1, 0], height: 2 }} />
              </view>
              {choices && <Choices choices={choices} />}
            </view>
          )}
        </view>
      ) : (
        <view class="text-title text-muted">{label}</view>
      )}
    </view>
  );
}
