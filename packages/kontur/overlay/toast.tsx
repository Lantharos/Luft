import { after, createEffect, createSignal, motion, onCleanup, type Accessor, type Child } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { colors } from "../theme/colors.ts";
import { t } from "../theme/locale.ts";
import { enter, presence, press, squeeze } from "../theme/motion.ts";

interface Action {
  label: string;
  icon?: string;
  run: () => void;
}

interface Notice {
  title: string;
  detail?: string;
  icon?: string;
  actions?: Action[];
  timeout?: number;
}

export type ToastMessage = Notice | { activity: () => Child };

function Message({ message, dismiss }: { message: Notice; dismiss: (action?: () => void) => void }) {
  return (
    <view
      class="items-center min-w-0 gap-2 pl-4 pr-1.5 py-1.5"
      style={{ maxWidth: 520 }}
      accessibility={{ role: "group", label: message.title }}
    >
      {message.icon && <Icon name={message.icon} size={17} color={colors.soft} />}
      <view class="flex-col min-w-0 gap-0.5 mr-1">
        <view class="text-body truncate">{message.title}</view>
        {message.detail && (
          <view class="text-caption truncate" style={{ color: colors.soft }}>
            {message.detail}
          </view>
        )}
      </view>
      {message.actions?.map(({ label, icon, run }) => (
        <view
          class="shrink-0 items-center justify-center rounded-full gap-1.5 h-8 px-3"
          style={() => ({
            background: colors.accent,
            color: colors.accentText,
            hover: { opacity: 0.9 },
            pressed: squeeze(),
          })}
          accessibility={{ role: "button", label }}
          onClick={() => dismiss(run)}
        >
          {icon && <Icon name={icon} color={colors.accentText} size={15} />}
          <view class="text-caption font-semibold">{label}</view>
        </view>
      ))}
      <view
        class="shrink-0 size-7 items-center justify-center rounded-full hover:bg-hover"
        style={() => ({ pressed: press() })}
        accessibility={{ role: "button", label: t("ui-toast-dismiss") }}
        onClick={() => dismiss()}
      >
        <Icon name="x" size={14} color={colors.soft} />
      </view>
    </view>
  );
}

export function Toast(props: { current: Accessor<ToastMessage | null>; dismiss: () => void }) {
  const duration = 150;
  const { shown, leaving } = presence(props.current, duration);
  return () => {
    const message = shown();
    if (!message) return;
    const active = "activity" in message;
    const [hovered, hover] = createSignal(false);
    const [offset, move] = createSignal(0);
    const [dragging, drag] = createSignal(false);
    const dismiss = (action?: () => void) => {
      if (props.current() !== message) return;
      props.dismiss();
      action?.();
    };
    if (!active)
      createEffect(() => {
        if (!hovered() && !dragging() && !leaving()) onCleanup(after(message.timeout ?? 5000, dismiss));
      });
    return (
      <view class="absolute left-3 right-3 bottom-3 justify-center">
        <view
          class="min-w-0 bg-popup text-text"
          style={() => ({
            ...enter(0, 10, 0.985, 220),
            maxWidth: "100%",
            width: active ? 476 : undefined,
            radius: active ? 18 : 22,
            boxShadow: { y: 5, blur: 18, color: "#00000038" },
            x: offset(),
            y: leaving() && motion() === "full" ? 8 : 0,
            opacity: leaving() ? 0 : 1 - Math.min(0.7, Math.abs(offset()) / 200),
            settle: dragging() ? "follow" : "smooth",
            settleDuration: dragging() ? 0 : leaving() ? duration : motion() === "full" ? 220 : 120,
          })}
          onHover={hover}
          onDrag={
            active
              ? undefined
              : {
                  start: () => drag(true),
                  move: (dx) => move(dx),
                  end: () => {
                    drag(false);
                    if (Math.abs(offset()) >= 64) dismiss();
                    else move(0);
                  },
                  cancel: () => {
                    drag(false);
                    move(0);
                  },
                }
          }
        >
          {active ? message.activity() : <Message message={message} dismiss={dismiss} />}
        </view>
      </view>
    );
  };
}
