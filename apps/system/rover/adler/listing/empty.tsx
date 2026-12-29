import type { Browser } from "../model.ts";
import { Button, colors, Icon, t } from "@luft/porcelain";

type Action = { action: string; run: () => void } | { action?: never; run?: never };

export function EmptyState(props: { icon: string; title: string; message?: string } & Action) {
  return (
    <view class="absolute inset-0 flex-col items-center justify-center gap-4 px-6">
      <Icon name={props.icon} color={colors.muted} size={54} />
      <view class="flex-col gap-1.5 items-center" style={{ maxWidth: 345 }}>
        <view class="text-[18px] font-semibold text-center">{props.title}</view>
        {props.message && <view class="text-sm text-muted text-center">{props.message}</view>}
      </view>
      {props.run && <Button label={props.action} onClick={props.run} />}
    </view>
  );
}

export function FolderFailure({ app }: { app: Browser }) {
  const error = app.folder()!.error!;
  if (error.kind === "other")
    return (
      <EmptyState
        icon="circle-alert"
        title={t("rover-empty-failed-title")}
        message={error.message}
        action={t("rover-more-refresh")}
        run={app.reload}
      />
    );
  const home = app.places()?.find((place) => place.icon === "user-home");
  const denied = error.kind === "denied";
  const action = app.previous().length
    ? { action: t("rover-empty-go-back"), run: app.back }
    : home && home.uri !== app.location()
      ? { action: t("rover-empty-go-home"), run: () => app.visit(home.uri) }
      : { action: t("rover-more-refresh"), run: app.reload };
  return (
    <EmptyState
      icon={denied ? "lock" : "folder-x"}
      title={t(denied ? "rover-empty-denied-title" : "rover-empty-missing-title")}
      message={t(denied ? "rover-empty-denied-message" : "rover-empty-missing-message")}
      {...action}
    />
  );
}
