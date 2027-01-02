import type { Accessor, Child } from "@lantharos/adler";
import { Button, colors, enter, frameRadius, Meter, panelInset, percent, t } from "@lantharos/kontur";
import { back, canGoBack, step } from "./state/flow.ts";
import { installing, progress } from "./state/install.ts";

interface FrameProps {
  actions?: Child;
  /** Holds on to this step while its work runs. */
  busy?: Accessor<boolean>;
  children?: Child;
}

interface PageProps extends FrameProps {
  title: Child;
  /** What the title and the picture can’t say. */
  detail?: Child;
  /** What’s good to know meanwhile, at the foot of the panel. */
  note?: Child;
}

function Installing() {
  return (
    <view class="items-center gap-3" style={enter()}>
      <view class="w-28">
        <Meter label={t("setup-installing-label")} fraction={progress} />
      </view>
      <view class="text-caption text-muted tabular-nums">{() => percent(progress())}</view>
    </view>
  );
}

/** The panel every step sits on, and where to go from there under it. */
export function Frame({ actions, busy, children }: FrameProps) {
  return (
    <view class="size-full flex-col">
      <view
        class="grow min-h-0 flex-col items-center bg-surface overflow-hidden"
        style={{
          margin: [panelInset, panelInset, actions ? 0 : panelInset, panelInset],
          radius: frameRadius,
          boxShadow: { y: 2, blur: 13, color: "#00000018" },
          padding: [44, 56, 32, 56],
        }}
      >
        {children}
      </view>
      {actions && (
        <view class="shrink-0 items-center px-4" style={{ height: 64 }}>
          <view class="grow w-0">{() => canGoBack() && <Button label={t("setup-back")} disabled={busy} onClick={back} />}</view>
          {() => installing() && step() !== "finishing" && <Installing />}
          <view class="grow w-0 items-center justify-end gap-2" style={{ color: colors.text }}>
            {actions}
          </view>
        </view>
      )}
    </view>
  );
}

/** One step: what it’s about at the top, and its picture or form under it. */
export function Page({ title, detail, actions, busy, note, children }: PageProps) {
  return (
    <Frame actions={actions} busy={busy}>
      <view class="flex-col items-center gap-2 shrink-0">
        <view
          class="font-semibold text-center"
          style={{ fontSize: 28, lineHeight: 1.25 }}
          accessibility={{ role: "heading" }}
        >
          {title}
        </view>
        {detail && <view class="text-label text-muted text-center">{detail}</view>}
      </view>
      <view class="grow min-h-0 w-full flex-col justify-center" style={{ padding: [20, 0, 0, 0] }}>
        {children}
      </view>
      {note && <view class="shrink-0 text-body text-muted text-center">{note}</view>}
    </Frame>
  );
}
