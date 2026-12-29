import { createSignal, type Accessor } from "@lantharos/adler";
import { Icon, IconButton, Scroll, colors } from "@luft/porcelain";
import type { Item } from "../actions.tsx";

export function PickerMenu(props: {
  label: string;
  items: Accessor<Item[]>;
  side?: "top";
  icon?: string;
  text?: Accessor<string>;
}) {
  const [open, show] = createSignal(false);
  const toggle = () => show(!open());
  function menu() {
    const items = props.items();
    const [highlight, set] = createSignal(-1);
    const close = () => show(false);
    function activate(item: Item) {
      close();
      item.run();
    }
    const top = (index: number) => index * 34 + items.slice(0, index + 1).filter((item) => item.divider).length * 9;
    return (
      <popup
        side={props.side ?? "bottom"}
        align="end"
        gap={6}
        onClose={close}
        onKey={({ key }) => {
          const i = highlight();
          if (key === "Escape") close();
          if (key === "Down") set((i + 1) % items.length);
          if (key === "Up") set(i <= 0 ? items.length - 1 : i - 1);
          if ((key === "Return" || key === "KP_Enter") && items[i]) activate(items[i]!);
        }}
        class="w-[234px] flex-col p-1.5 rounded-[15px] bg-toolbar text-text"
        style={{ height: Math.min(360, top(items.length) + 14), borderWidth: 1, borderColor: colors.line }}
      >
        <Scroll reveal={() => (highlight() >= 0 ? [top(highlight()), 34] : undefined)}>
          {items.map((item, i) => (
            <>
              {item.divider && <view class="h-px bg-line my-1 mx-2" />}
              <view
                class="items-center gap-2.5 px-2.5 h-[34px] rounded-[9px] hover:bg-hover"
                style={() => ({ background: highlight() === i ? colors.selected : undefined })}
                accessibility={{ role: "menuitem", label: item.label }}
                onHover={(over) => {
                  if (over) set(i);
                }}
                onClick={() => activate(item)}
              >
                {item.icon ? <Icon name={item.icon} size={15} /> : <view class="w-[15px]" />}
                <view class="grow min-w-0 text-sm truncate">{item.label}</view>
                {item.hint && <view class="text-muted text-[12px]">{item.hint}</view>}
              </view>
            </>
          ))}
        </Scroll>
      </popup>
    );
  }
  return (
    <view class="items-center min-w-0">
      {props.text ? (
        <view
          class="items-center min-w-0 h-10 px-3 rounded-full bg-selected hover:bg-pressed gap-2"
          accessibility={{ role: "button", label: props.label }}
          onClick={toggle}
        >
          <view class="text-sm min-w-0 truncate">{props.text}</view>
          <Icon name="go-down" size={15} />
        </view>
      ) : (
        <IconButton icon={props.icon!} label={props.label} selected={open} onClick={toggle} />
      )}
      {() => open() && menu()}
    </view>
  );
}
