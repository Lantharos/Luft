import { createMemo, createSignal } from "@lantharos/adler";
import { Button, colors, createTooltip, Icon, MenuButton, t, ToolbarButton, type MenuItem } from "@luft/kontur";
import { deadKey, deadKeys, onLetter, openDead, select, showDeadKey } from "../state.ts";

function Pill({ keysym, symbol, label }: { keysym: string | null; symbol?: string; label: string }) {
  const active = () => deadKey() === keysym;
  const { hover, tooltip } = createTooltip(label);
  return (
    <view
      class="h-10 items-center justify-center rounded-full"
      style={() => ({
        width: keysym ? PILL : 46,
        background: active() ? colors.selected : undefined,
        hover: active() ? undefined : { background: colors.hover },
      })}
      accessibility={() => ({ role: "radio", label, checked: active() })}
      onHover={hover}
      onClick={() => {
        hover(false);
        select(null);
        showDeadKey(keysym);
      }}
    >
      {symbol ? (
        <view style={() => ({ fontSize: 19, fontWeight: 500, color: active() ? colors.text : colors.muted })}>{symbol}</view>
      ) : (
        <Icon name="keyboard" size={19} color={() => (active() ? colors.text : colors.muted)} />
      )}
      {tooltip}
    </view>
  );
}

const PILL = 42;
const ACTIONS = 190;

/** The keys as they are, or as they are right after one of the dead keys. */
export function DeadKeys() {
  const [width, resize] = createSignal(0);
  const room = createMemo(() => Math.max(1, Math.floor((width() - ACTIONS) / PILL) - 2));
  const open = (keysym: string | null) => {
    select(null);
    showDeadKey(keysym);
  };
  const rest = (): MenuItem[][] => [
    deadKeys()
      .slice(room())
      .map((dead) => ({
        label: dead.name,
        leading: () => <view class="text-label w-4">{onLetter(dead)}</view>,
        checked: dead.keysym === deadKey(),
        run: () => open(dead.keysym),
      })),
  ];
  return (
    <view class="items-center gap-3" style={{ height: 40 }} onLayout={resize}>
      <view class="items-center" focusGroup accessibility={{ role: "group", label: t("keyboards-layout-tab-dead") }}>
        <Pill keysym={null} label={t("keyboards-layout-tab-keys")} />
        {() =>
          deadKeys()
            .slice(0, room())
            .map((dead) => <Pill keysym={dead.keysym} symbol={onLetter(dead)} label={dead.name} />)
        }
        {() => deadKeys().length > room() && <MenuButton icon="chevron-down" label={t("keyboards-more")} toolbar groups={rest} />}
        <ToolbarButton icon="plus" label={t("keyboards-dead-new")} onClick={() => {}} />
      </view>
      <view class="grow" />
      {() =>
        openDead() && (
          <view class="items-center gap-1 shrink-0">
            <Button label={t("keyboards-dead-all")} onClick={() => {}} />
            <MenuButton icon="ellipsis" label={t("keyboards-more")} toolbar groups={() => []} />
          </view>
        )
      }
    </view>
  );
}
