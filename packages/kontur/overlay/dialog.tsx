import { motion, type Accessor, type AdlerNode, type Child } from "@lantharos/adler";
import { IconButton } from "../controls/iconButton.tsx";
import { t } from "../theme/locale.ts";
import { enter, presence } from "../theme/motion.ts";
import { dialogLayer } from "./stack.ts";

const widths = { small: 400, medium: 500, large: 600 };

export function DialogLayer({ current }: { current: Accessor<(() => Child) | null> }) {
  const duration = 145;
  const { shown, leaving } = presence(current, duration);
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
          settleDuration: duration,
        })}
      >
        {content}
        {() => leaving() && <view class="absolute inset-0" onClick={() => {}} />}
      </view>
    );
  };
}

interface SurfaceProps {
  title: string;
  width: number;
  height?: number;
  onClose: () => void;
  children: Child;
}

/** A dialog with its own header, such as a file preview. */
export function DialogSurface(props: SurfaceProps) {
  return <Surface {...props} artwork />;
}

function Surface(props: SurfaceProps & { artwork?: boolean }) {
  const mounted = dialogLayer(props.onClose);
  const surface = (
    <view
      focusScope
      class="absolute inset-0 items-center justify-center bg-black/30"
      style={{ ...enter(0, 0, 1, 165), padding: props.artwork ? [36, 48, 36, 48] : undefined }}
      onClick={props.onClose}
    >
      <view
        class="flex-col rounded-[20px] bg-surface text-text"
        style={{
          ...enter(0, 16, 0.95, 290),
          width: props.width,
          height: props.height,
          maxWidth: props.artwork ? "100%" : "95%",
          maxHeight: props.artwork ? "100%" : "95%",
          clip: props.artwork,
          padding: props.artwork ? undefined : [20, 20, 20, 20],
          gap: props.artwork ? 0 : 16,
          boxShadow: { y: 12, blur: 38, color: "#00000055" },
        }}
        onClick={() => {}}
        accessibility={{ role: "dialog", label: props.title }}
      >
        {props.artwork && <view class="absolute inset-0 bg-raised rounded-[20px]" />}
        {props.children}
      </view>
    </view>
  ) as AdlerNode;
  mounted(surface);
  return surface;
}

interface DialogProps {
  title: string;
  size?: keyof typeof widths;
  onClose: () => void;
  actions?: Child;
  children?: Child;
}

export function Dialog(props: DialogProps) {
  return (
    <Surface title={props.title} width={widths[props.size ?? "small"]} onClose={props.onClose}>
      <view class="items-center gap-2" style={{ margin: [-4, -6, 0, 0] }}>
        <view class="grow min-w-0 truncate text-[19px] font-semibold" accessibility={{ role: "heading" }}>
          {props.title}
        </view>
        <IconButton icon="x" size={16} label={t("ui-dialog-close")} onClick={props.onClose} />
      </view>
      {props.children}
      {props.actions && <view class="items-center justify-end gap-2 pt-1">{props.actions}</view>}
    </Surface>
  );
}
