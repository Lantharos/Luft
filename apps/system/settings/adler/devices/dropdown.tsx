import { createSignal, textScale } from "@lantharos/adler";
import { colors, Icon } from "@luft/porcelain";
import type { Choice } from "../sections/shared";

export function dropdown<T extends string | number>(
  label: string,
  options: Choice<T>[],
  current: () => T,
  choose: (id: T) => void,
  wide = false,
  menuWidth = 214,
) {
  const [open, show] = createSignal(false);
  const index = () => options.findIndex((option) => option.id === current());
  const menu = () => {
    const count = Math.min(7, options.length);
    const [highlight, pick] = createSignal(Math.max(0, index()));
    const limit = (offset: number) => Math.max(0, Math.min(options.length - count, offset));
    const [first, scroll] = createSignal(limit(highlight() - 3));
    const commit = (i: number) => {
      show(false);
      if (options[i].id !== current()) choose(options[i].id);
    };
    return (
      <popup
        side="bottom"
        align={wide ? "start" : "end"}
        gap={4}
        onClose={() => show(false)}
        onKey={({ key }) => {
          if (key === "Escape") return show(false);
          if (key === "Return" || key === "KP_Enter") return commit(highlight());
          if (key !== "Up" && key !== "Down") return;
          const next = (highlight() + (key === "Down" ? 1 : -1) + options.length) % options.length;
          pick(next);
          scroll(Math.max(next - count + 1, Math.min(first(), next)));
        }}
        class="flex-col p-1.5 rounded-[15px] bg-toolbar text-text"
        style={{ width: menuWidth, borderWidth: 1, borderColor: colors.line }}
      >
        <view
          class="flex-col overflow-hidden"
          style={{ height: count * 36 }}
          onScroll={(dy) => scroll((v) => limit(v + dy / 36))}
        >
          <view class="flex-col shrink-0" style={() => ({ y: -36 * first() })}>
            {options.map((option, i) => (
              <view
                class="h-9 items-center gap-2 px-2 rounded-[9px] text-sm hover:bg-hover"
                style={() => ({ background: highlight() === i ? colors.selected : undefined })}
                accessibility={{ role: "menuitem", label: option.label, checked: i === index() }}
                onClick={() => commit(i)}
                onHover={(over) => {
                  if (over) pick(i);
                }}
              >
                {i === index() ? <Icon name="check" size={15} /> : <view class="w-[15px]" />}
                <view class="min-w-0 grow truncate">{option.label}</view>
              </view>
            ))}
          </view>
        </view>
      </popup>
    );
  };
  return (
    <view
      class="h-[38px] items-center bg-hover hover:bg-selected rounded-full gap-2 px-3.5"
      style={() => ({ width: wide ? "100%" : 164 * textScale(), maxWidth: 280 })}
      accessibility={() => ({ role: "button", label: label + " " + (options[index()]?.label ?? "") })}
      onClick={() => show(true)}
    >
      <view class="grow min-w-0 text-sm truncate" style={{ color: wide ? colors.text : colors.muted }}>
        {() => options[index()]?.label}
      </view>
      <Icon name="chevron-down" size={14} />
      {() => open() && menu()}
    </view>
  );
}
