import { Button, colors, Icon } from "@luft/porcelain";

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
