import { after, createSignal, onCleanup, type Child } from "@lantharos/adler";
import { Button } from "../controls/button.tsx";
import { Icon } from "../controls/icon.tsx";
import { Spinner } from "../controls/spinner.tsx";
import { showMessage } from "../overlay/message.tsx";
import { colors } from "../theme/colors.ts";
import { t } from "../theme/locale.ts";
import { enter } from "../theme/motion.ts";

/** Fills a page or pane that has nothing to list. */
export function Empty({
  icon,
  title,
  detail,
  action,
}: {
  icon: string;
  title: string;
  detail?: string;
  action?: Child;
}) {
  return (
    <view class="grow flex-col items-center justify-center gap-4 py-16 px-6">
      <Icon name={icon} size={36} color={colors.muted} />
      <view class="flex-col items-center gap-1.5" style={{ maxWidth: 360 }}>
        <view class="text-label font-medium text-muted text-center">{title}</view>
        {detail && <view class="text-body text-muted text-center">{detail}</view>}
      </view>
      {action}
    </view>
  );
}

/** Waits a moment before showing, so quick work doesn’t flash. */
export function Loading({ label }: { label: string }) {
  const [due, show] = createSignal(false);
  onCleanup(after(250, () => show(true)));
  return (
    <view class="grow items-center justify-center py-16" accessibility={{ role: "progress", label }}>
      {() =>
        due() && (
          <view style={enter(0, 0, 1, 160)}>
            <Spinner size={24} color={colors.muted} />
          </view>
        )
      }
    </view>
  );
}

interface FailureProps {
  title: string;
  /** What the system said, for whoever wants to know. */
  reason?: string;
  retry: () => void;
}

export function Failure({ title, reason, retry }: FailureProps) {
  const actions = (
    <view class="gap-2">
      {reason && <Button label={t("ui-details")} onClick={() => showMessage(title, reason)} />}
      <Button label={t("ui-retry")} onClick={retry} />
    </view>
  );
  return <Empty icon="triangle-alert" title={title} action={actions} />;
}
