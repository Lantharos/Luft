import { createEffect, createMemo, createSignal, feed, type Child } from "@lantharos/adler";
import { Button, Dialog, MenuChevron, Icon, IconButton, Scroll, TextField, colors, t } from "@luft/porcelain";
import { row, rowHeight } from "../controls";

interface Computer {
  screenReader: boolean;
  user: string;
  login: string;
  name: string;
  os: string;
  args: string[];
  preview: boolean;
}
export const hardware = feed<{
  bluetooth: boolean;
  battery: boolean;
  wifi: boolean;
  mouse: boolean;
  touchpad: boolean;
  copilotKey: boolean;
  pen: boolean;
}>("settings.hardware");
export const computer = () => feed<Computer>("settings.system")()!;
export const [dialog, setDialog] = createSignal<(() => Child) | null>(null);
const close = () => setDialog(null);

export function dialogTrigger(show: () => void) {
  const [open, setOpen] = createSignal(false);
  createEffect(() => {
    if (open() && !dialog()) setOpen(false);
  });
  return {
    open,
    onClick: () => {
      show();
      setOpen(!!dialog());
    },
  };
}

export function edit(
  label: string,
  initial: string,
  save: (value: string) => void,
  valid: (value: string) => boolean = (s) => !!s,
) {
  setDialog(() => () => {
    const [value, set] = createSignal(initial);
    const submit = () => {
      if (valid(value().trim())) {
        save(value().trim());
        close();
      }
    };
    return (
      <Dialog
        title={label}
        onClose={close}
        actions={
          <Button label={t("settings-users-save")} primary disabled={() => !valid(value().trim())} onClick={submit} />
        }
      >
        <TextField label={label} placeholder="" autoFocus selectAll value={value} onChange={set} onSubmit={submit} />
      </Dialog>
    );
  });
}

export function info(id: string, value: Child) {
  return row(
    t(id),
    <view class="text-sm text-muted truncate" style={{ maxWidth: "65%" }}>
      {value}
    </view>,
  );
}

export function jump(label: string, go: () => void, value?: Child) {
  return linkRow(label, go, value);
}

export function navigation(label: string, icon: Child, go: () => void, value?: Child) {
  return linkRow(label, go, value, icon);
}

function linkRow(label: string, go: () => void, value?: Child, icon?: Child, open?: () => boolean) {
  return (
    <view
      class="items-center rounded-[12px] px-2 gap-3 hover:bg-hover"
      style={{
        minHeight: rowHeight,
        pressed: { background: colors.selected },
        margin: icon ? undefined : [0, -8, 0, -8],
      }}
      onClick={go}
      accessibility={{ role: "button", label }}
    >
      {typeof icon === "string" ? <Icon name={icon} size={18} /> : icon}
      <view class="grow min-w-0 truncate text-[15px] font-medium text-text">{label}</view>
      {value && (
        <view class="text-muted text-sm truncate" style={{ maxWidth: "55%" }}>
          {value}
        </view>
      )}
      {open ? (
        <MenuChevron side="right" open={open} size={15} />
      ) : (
        <Icon name="chevron-right" size={15} color={colors.muted} />
      )}
    </view>
  );
}

export const empty = (icon: string, key: string, action?: Child) => (
  <view class="flex-col items-center justify-center gap-3 py-16 px-5">
    <Icon name={icon} size={36} color={colors.muted} />
    <view class="text-muted text-center text-[15px]">{t(key)}</view>
    {action}
  </view>
);

export function Feature(props: { title: Child; icon: string; description?: Child; children?: Child }) {
  return (
    <view class="items-center gap-4 px-5 py-5 rounded-[17px] bg-raised mb-3">
      <view
        class="items-center justify-center size-[52px] rounded-[15px] bg-surface shrink-0"
        style={{ boxShadow: { y: 2, blur: 7, color: "#00000020" } }}
      >
        <Icon name={props.icon} size={25} color={colors.text} />
      </view>
      <view class="grow min-w-0 gap-1 flex-col">
        <view class="text-xl font-semibold truncate">{props.title}</view>
        {props.description && <view class="text-sm text-muted truncate">{props.description}</view>}
      </view>
      {props.children}
    </view>
  );
}

export interface Choice<T> {
  id: T;
  label: string;
}
interface ChoiceVisual<T> {
  icon: (id: T) => Child;
  search?: string;
  height?: number;
}

export function picker<T extends string | number>(
  label: string,
  options: Choice<T>[],
  current: () => T | null,
  choose: (next: T) => void,
  presentation?: ChoiceVisual<T>,
) {
  const trigger = dialogTrigger(() => chooseOption(label, options, current, choose, presentation));
  const value = () => options.find((o) => o.id === current())?.label ?? t("settings-apps-choose");
  return linkRow(label, trigger.onClick, value, undefined, trigger.open);
}

export function chooseOption<T extends string | number>(
  label: string,
  options: Choice<T>[],
  current: () => T | null,
  choose: (next: T) => void,
  presentation?: ChoiceVisual<T>,
) {
  setDialog(() => () => {
    const [term, search] = createSignal("");
    const [page, setPage] = createSignal(0);
    const count = 24;
    const height = presentation?.height ?? 46;
    const matches = createMemo(() =>
      options.filter((item) => item.label.toLocaleLowerCase().includes(term().toLocaleLowerCase())),
    );
    const pages = () => Math.ceil(matches().length / count);
    return (
      <Dialog title={label} onClose={close}>
        {options.length > 10 && (
          <TextField
            label={presentation?.search ?? t("settings-search")}
            value={term}
            onChange={(s) => {
              setPage(0);
              search(s);
            }}
            autoFocus
          />
        )}
        <view class="flex-col min-h-0" style={{ height: Math.min(options.length, 7) * height }}>
          {() =>
            matches().length === 0 ? (
              <view class="py-4 text-sm text-muted">{t("settings-region-no-match")}</view>
            ) : (
              <Scroll>
                {matches()
                  .slice(page() * count, (page() + 1) * count)
                  .map((option) => (
                    <view
                      class="items-center gap-3 hover:bg-hover rounded-[11px] px-3"
                      style={{ height, pressed: { background: colors.selected } }}
                      onClick={() => {
                        close();
                        if (current() !== option.id) choose(option.id);
                      }}
                      accessibility={() => ({ role: "button", label: option.label, checked: current() === option.id })}
                    >
                      {presentation?.icon(option.id)}
                      <view class="grow min-w-0 truncate">{option.label}</view>
                      {() => current() === option.id && <Icon name="check" color={colors.accent} />}
                    </view>
                  ))}
              </Scroll>
            )
          }
        </view>
        {() =>
          pages() > 1 && (
            <view class="gap-3 justify-center items-center">
              <IconButton
                icon="chevron-left"
                label={t("settings-cursors-previous")}
                disabled={() => page() === 0}
                onClick={() => setPage((i) => i - 1)}
              />
              <view class="text-sm text-muted">{() => page() + 1 + " / " + pages()}</view>
              <IconButton
                icon="chevron-right"
                label={t("settings-cursors-next")}
                disabled={() => page() >= pages() - 1}
                onClick={() => setPage((i) => i + 1)}
              />
            </view>
          )
        }
      </Dialog>
    );
  });
}
