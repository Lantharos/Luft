export function Attribute(props: { name: string; value: string }) {
  return (
    <view class="items-center gap-3">
      <view class="text-caption text-muted shrink-0">{props.name}</view>
      <view class="grow min-w-0 truncate text-right text-caption text-text">{props.value}</view>
    </view>
  );
}
