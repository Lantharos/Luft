import { createSignal, type Child } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, Scroll, TextField, t } from "@luft/kontur";
import { close, setDialog } from "./state.tsx";

export function Group({ children }: { children: Child }) {
  return <view class="flex-col bg-raised rounded-group p-1">{children}</view>;
}
export function Heading({ title }: { title: string }) {
  return (
    <view class="px-1.5 text-label font-semibold" accessibility={{ role: "heading" }}>
      {title}
    </view>
  );
}
export const heading = (key: string) => <Heading title={t(key)} />;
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
      setDialog(() => () => (
        <Dialog title={title} onClose={close}>
          <view class="min-h-0" style={{ height: Math.min(options.length * 46, 360) }}>
            <Scroll>
              {options.map(({ id, label }) => (
                <view
                  class="items-center rounded-row px-3 h-[46px] hover:bg-hover active:bg-selected"
                  onClick={() => {
                    set(id);
                    close();
                  }}
                  accessibility={{ role: "button", label, checked: id === current() }}
                >
                  <view class="grow min-w-0 truncate">{label}</view>
                  {id === current() && <Icon name="check" size={16} />}
                </view>
              ))}
            </Scroll>
          </view>
        </Dialog>
      )),
    () => options.find((o) => o.id === current())?.label,
  );
}
export function edit(title: string, initial: string, save: (v: string) => void) {
  setDialog(() => () => {
    const [value, change] = createSignal(initial);
    const submit = () => {
      save(value());
      close();
    };
    return (
      <Dialog title={title} onClose={close} actions={<Button primary label={t("ui-dialog-done")} onClick={submit} />}>
        <TextField label={title} value={value} onChange={change} onSubmit={submit} autoFocus selectAll />
      </Dialog>
    );
  });
}
