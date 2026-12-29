import {
  after,
  createEffect,
  createSignal,
  displaysOn,
  every,
  motion,
  onCleanup,
  onKey,
  type Accessor,
  type Child,
} from "@lantharos/adler";
import { enter } from "./motion.ts";
import { colors } from "./colors.ts";
import { IconButton } from "./controls.tsx";
import { setDialogOpen } from "./input/focus.ts";
import { t } from "./locale.ts";

interface DialogProps {
  title: string;
  width?: number;
  onClose: () => void;
  actions?: Child;
  children: Child;
}

export function DialogLayer({ current }: { current: Accessor<(() => Child) | null> }) {
  const [shown, show] = createSignal<(() => Child) | null>(null);
  const [leaving, leave] = createSignal(false);
  createEffect(() => {
    const next = current();
    if (next || motion() === "off") {
      leave(false);
      show(() => next);
    } else if (shown()) {
      leave(true);
      onCleanup(after(120, () => show(null)));
    }
  });
  return () => {
    const content = shown();
    if (!content) return null;
    return (
      <view
        class="absolute inset-0"
        style={() => ({
          opacity: leaving() ? 0 : 1,
          scale: leaving() && motion() === "full" ? 0.98 : 1,
          settle: "smooth",
          settleDuration: 120,
        })}
      >
        {content}
        {() => leaving() && <view class="absolute inset-0" onClick={() => {}} />}
      </view>
    );
  };
}

export function Dialog(props: DialogProps) {
  setDialogOpen(true);
  onCleanup(() => setDialogOpen(false));
  onKey((key) => {
    if (key.key === "Escape") props.onClose();
  });
  return (
    <view class="absolute inset-0 items-center justify-center bg-black/30" style={enter(0, 0, 1, 165)} onClick={props.onClose}>
      <view
        class="flex-col gap-4 p-5 rounded-[19px] bg-surface text-text"
        style={{
          ...enter(0, 13, 0.955, 260),
          width: props.width ?? 422,
          maxWidth: "95%",
          maxHeight: "95%",
          boxShadow: { y: 12, blur: 38, color: "#00000055" },
        }}
        onClick={() => {}}
        accessibility={{ role: "group", label: props.title }}
      >
        <view class="items-center gap-2">
          <view class="grow min-w-0 truncate text-[19px] font-semibold">{props.title}</view>
          <IconButton icon="x" label={t("ui-dialog-close")} onClick={props.onClose} />
        </view>
        {props.children}
        {props.actions && <view class="items-center justify-end gap-2 pt-1">{props.actions}</view>}
      </view>
    </view>
  );
}

export function Spinner() {
  const [step, setStep] = createSignal(0);
  createEffect(() => {
    if (displaysOn() && motion() === "full") onCleanup(every(90, () => setStep((i) => (i + 1) % 8)));
  });
  return (
    <view class="size-4 shrink-0">
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        return (
          <view
            class="absolute size-[3px] rounded-full bg-text"
            style={() => ({ x: 6.5 + Math.cos(a) * 6, y: 6.5 + Math.sin(a) * 6, opacity: 1 - ((step() - i + 8) % 8) / 9 })}
          />
        );
      })}
    </view>
  );
}

type Flag = boolean | Accessor<boolean>;
const active = (flag?: Flag) => (typeof flag === "function" ? flag() : !!flag);
export function Button(props: {
  label: string;
  onClick: () => void;
  primary?: boolean;
  destructive?: boolean;
  disabled?: Flag;
  busy?: Flag;
}) {
  const disabled = () => active(props.disabled) || active(props.busy);
  return (
    <view
      class="shrink-0 h-9 items-center justify-center rounded-[11px] px-4 gap-2"
      style={() => ({
        background: props.destructive ? { light: "#b73731", dark: "#bb4640" } : props.primary ? colors.accent : colors.raised,
        color: props.destructive ? "#ffffff" : props.primary ? colors.accentText : colors.text,
        opacity: active(props.disabled) ? 0.48 : 1,
        hover: disabled() ? undefined : props.primary || props.destructive ? { opacity: 0.9 } : { background: colors.selected },
        pressed: disabled() ? undefined : { opacity: 0.8, squeeze: motion() === "full" },
      })}
      accessibility={() => ({ role: "button", label: props.label, disabled: disabled() })}
      onClick={() => {
        if (!disabled()) props.onClick();
      }}
    >
      {() => active(props.busy) && <Spinner />}
      <view class="font-semibold text-sm">{props.label}</view>
    </view>
  );
}
