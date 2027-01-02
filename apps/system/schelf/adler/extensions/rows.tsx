import type { Child } from "@lantharos/adler";
import { colors, Icon, openDialog, PickerDialog, PromptDialog, t, type PlainMessageId } from "@lantharos/kontur";

export function Heading({ title }: { title: string }) {
  return (
    <view class="px-1.5 text-label font-semibold" accessibility={{ role: "heading" }}>
      {title}
    </view>
  );
}
export const heading = (key: PlainMessageId) => <Heading title={t(key)} />;
export function row(title: string, control: Child, description?: string | null) {
  return (
    <view class="items-center min-h-[48px] px-3 py-2 gap-3">
      <view class="grow w-0 flex-col gap-1">
        <view>{title}</view>
        {description && <view class="text-body text-muted">{description}</view>}
      </view>
      {control}
    </view>
  );
}
export function jump(label: string, click: () => void, value?: string | null | (() => string | undefined)) {
  return (
    <view
      class="items-center min-h-[48px] px-3 py-2 gap-3 rounded-row hover:bg-hover active:bg-selected"
      onClick={click}
      accessibility={{ role: "button", label }}
    >
      <view class="grow min-w-0">{label}</view>
      {value && (
        <view class="text-body text-muted truncate" style={{ maxWidth: "55%" }}>
          {value}
        </view>
      )}
      <Icon name="chevron-right" size={15} color={colors.muted} />
    </view>
  );
}
export function picker<T extends string>(
  title: string,
  options: { id: T; label: string }[],
  current: () => T | null,
  set: (id: T) => void,
) {
  return jump(
    title,
    () =>
      openDialog((close) => (
        <PickerDialog
          title={title}
          value={current}
          options={options.map(({ id, label }) => [id, label] as const)}
          onChange={set}
          onClose={close}
        />
      )),
    () => options.find((o) => o.id === current())?.label,
  );
}
export function edit(title: string, initial: string, save: (v: string) => void) {
  openDialog((close) => (
    <PromptDialog
      title={title}
      value={initial}
      confirm={t("ui-dialog-done")}
      valid={() => true}
      onConfirm={save}
      onClose={close}
    />
  ));
}
