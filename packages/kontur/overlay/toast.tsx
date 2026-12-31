import {
  after,
  createEffect,
  createSignal,
  motion,
  onCleanup,
  type Accessor,
  type Child,
  type Style,
} from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { colors } from "../theme/colors.ts";
import { t } from "../theme/locale.ts";
import { enter, presence, press, squeeze } from "../theme/motion.ts";

interface Action {
  label: string;
  icon?: string;
  run: () => void;
}

export interface ToastMessage {
  title: string;
  detail?: string;
  icon?: string;
  actions?: Action[];
  timeout?: number;
}

function Message({ message, dismiss }: { message: ToastMessage; dismiss: (action?: () => void) => void }) {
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

const LEAVES = 150;

function Notice({ current, dismiss }: { current: Accessor<ToastMessage | null>; dismiss: () => void }) {
  const { shown, leaving } = presence(current, LEAVES);
  return () => {
    const message = shown();
    if (!message) return;
    const [hovered, hover] = createSignal(false);
    const [offset, move] = createSignal(0);
    const [dragging, drag] = createSignal(false);
    const leave = (action?: () => void) => {
      if (current() !== message) return;
      dismiss();
      action?.();
    };
    createEffect(() => {
      if (!hovered() && !dragging() && !leaving()) onCleanup(after(message.timeout ?? 5000, leave));
    });
    return (
      <view
        class="min-w-0 bg-popup text-text"
        style={() => ({
          ...rise(leaving()),
          radius: 22,
          x: offset(),
          opacity: leaving() ? 0 : 1 - Math.min(0.7, Math.abs(offset()) / 200),
          settle: dragging() ? "follow" : "smooth",
          settleDuration: dragging() ? 0 : settling(leaving()),
        })}
        onHover={hover}
        onDrag={{
          start: () => drag(true),
          move: (dx) => move(dx),
          end: () => {
            drag(false);
            if (Math.abs(offset()) >= 64) leave();
            else move(0);
          },
          cancel: () => {
            drag(false);
            move(0);
          },
        }}
      >
        <Message message={message} dismiss={leave} />
      </view>
    );
  };
}

function Activity({ current }: { current: Accessor<(() => Child) | null> }) {
  const { shown, leaving } = presence(current, LEAVES);
  return () => {
    const activity = shown();
    return (
      activity && (
        <view
          class="min-w-0 flex-col bg-popup text-text"
          style={() => ({
            ...rise(leaving()),
            width: 476,
            radius: 18,
            opacity: leaving() ? 0 : 1,
            settle: "smooth",
            settleDuration: settling(leaving()),
          })}
        >
          {activity()}
        </view>
      )
    );
  };
}

const settling = (leaving: boolean) => (leaving ? LEAVES : motion() === "full" ? 220 : 120);
const rise = (leaving: boolean): Style => ({
  ...enter(0, 10, 0.985, 220),
  maxWidth: "100%",
  boxShadow: { y: 5, blur: 18, color: "#00000038" },
  y: leaving && motion() === "full" ? 8 : 0,
});

interface ToastProps {
  current: Accessor<ToastMessage | null>;
  dismiss: () => void;
  /** Work that goes on, shown below the message for as long as it lasts. */
  activity?: Accessor<(() => Child) | null>;
}

export function Toast({ current, dismiss, activity }: ToastProps) {
  return (
    <view class="absolute left-3 right-3 bottom-3 flex-col items-center gap-2">
      <Notice current={current} dismiss={dismiss} />
      {activity && <Activity current={activity} />}
    </view>
  );
}
