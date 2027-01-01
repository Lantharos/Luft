import { createSignal, type Child } from "@lantharos/adler";
import { Button, colors, enter, frameRadius, Meter, panelInset, percent, t } from "@luft/kontur";
import { back, canGoBack, step } from "./state/flow.ts";
import { progress } from "./state/sample.ts";

const [installing, setInstalling] = createSignal(false);
export { setInstalling };

interface PageProps {
  title: string;
  /** What the title and the picture can’t say. */
  detail?: Child;
  actions?: Child;
  /** What’s good to know meanwhile, at the foot of the panel. */
  note?: string;
  children?: Child;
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

/** One step: what it’s about on the panel, and where to go from there under it. */
export function Page({ title, detail, actions, note, children }: PageProps) {
  return (
    <view class="size-full flex-col">
      <view
        class="grow min-h-0 flex-col items-center bg-surface overflow-hidden px-14 pb-8"
        style={{
          margin: [panelInset, panelInset, actions ? 0 : panelInset, panelInset],
          radius: frameRadius,
          boxShadow: { y: 2, blur: 13, color: "#00000018" },
          padding: [44, 56, 32, 56],
        }}
      >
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
      </view>
      {actions && <view class="shrink-0 items-center px-4" style={{ height: 64 }}>
        <view class="grow w-0">{() => canGoBack() && <Button label={t("setup-back")} onClick={back} />}</view>
        {() => installing() && step() !== "finishing" && <Installing />}
        <view class="grow w-0 items-center justify-end gap-2" style={{ color: colors.text }}>
          {actions}
        </view>
      </view>}
    </view>
  );
}
