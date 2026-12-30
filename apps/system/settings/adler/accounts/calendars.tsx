import { createSignal, feed } from "@lantharos/adler";
import { Button, Dialog, Icon, Switch, t, colors } from "@luft/porcelain";
import type { CalendarInfo, CalendarProblem } from "../../src/lib/bindings";
import { NAMED, PROBLEMS, deletable, unusedColor } from "../../src/lib/panels/system/accounts/calendars/choices";
import { Group, heading, row } from "../controls";
import { computer, dialog, setDialog } from "../sections/shared";
import { close, field, message, run } from "../connections/common";

const titleOf = (item: CalendarInfo) => item.title || t("settings-calendars-personal");
const explain = (problem: string) => t(PROBLEMS[problem as CalendarProblem] ?? PROBLEMS.failed);
function sourceOf({ source }: CalendarInfo) {
  if (source.kind === "local") return t("settings-calendars-on-this-computer");
  if (source.kind === "account") return source.name;
  return source.url.split("/")[2] || source.url;
}

function action() {
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  function submit(op: string, data: unknown) {
    const owner = dialog();
    setBusy(true);
    setError("");
    run(
      op,
      data,
      () => {
        if (owner === dialog()) close();
      },
      () => setBusy(false),
      (error) => setError(explain(error)),
    );
  }
  return { busy, submit, notice: () => error() && <view class="text-sm text-muted">{error()}</view> };
}

function remove(calendar: CalendarInfo) {
  const { submit, busy, notice } = action();
  setDialog(() => () => (
    <Dialog
      title={t("settings-calendars-delete-title", { name: titleOf(calendar) })}
      onClose={close}
      actions={
        <Button
          label={t("settings-calendars-delete")}
          primary
          destructive
          busy={busy}
          onClick={() => submit("removeCalendar", calendar.id)}
        />
      }
    >
      <view class="text-muted text-sm">{t("settings-calendars-delete-description")}</view>
      {notice}
    </Dialog>
  ));
}

function swatches(initial: string, color: () => string, pick: (color: string) => void) {
  const choices = NAMED.some((item) => item.color === initial)
    ? NAMED
    : [...NAMED, { color: initial, name: "settings-calendars-color-own" }];
  return (
    <view class="flex-col gap-1">
      <view class="text-sm text-muted">{t("settings-calendars-color")}</view>
      <view class="gap-1">
        {choices.map(({ color: value, name }) => (
          <view
            class="size-9 items-center justify-center rounded-full hover:bg-hover"
            onClick={() => pick(value)}
            accessibility={() => ({ role: "button", label: t(name), checked: color() === value })}
          >
            <view class="size-7 rounded-full items-center justify-center" style={{ background: value }}>
              {() => color() === value && <Icon name="check" size={16} color="#ffffff" />}
            </view>
          </view>
        ))}
      </view>
    </view>
  );
}

function edit(initial: string, item?: CalendarInfo) {
  const title = item ? titleOf(item) : "";
  const name = field("settings-calendars-name", title);
  const [color, pick] = createSignal(initial),
    [shown, toggle] = createSignal(item?.shown ?? true);
  const { submit, busy, notice } = action();
  const save = () => {
    const next = name.get().trim();
    if (!item) return submit("newCalendar", { title: next, color: color() });
    const change = {
      title: next === title ? undefined : next,
      color: color() === initial ? undefined : color(),
      shown: shown() === item.shown ? undefined : shown(),
    };
    submit("changeCalendar", { id: item.id, change });
  };
  const disabled = () =>
    !name.get().trim() || (item !== undefined && title === name.get().trim() && color() === initial && shown() === item.shown);
  const show = t("settings-calendars-show");
  setDialog(() => () => (
    <Dialog
      title={title || t("settings-calendars-new")}
      onClose={close}
      actions={
        <>
          {item && deletable(item) && (
            <Button label={t("settings-calendars-delete")} disabled={busy} onClick={() => remove(item)} />
          )}
          {item?.source.kind === "subscription" && (
            <Button
              label={t("settings-calendars-unsubscribe")}
              disabled={busy}
              onClick={() => submit("removeCalendar", item.id)}
            />
          )}
          <Button
            label={t(item ? "settings-users-save" : "settings-calendars-create")}
            primary
            busy={busy}
            disabled={disabled}
            onClick={save}
          />
        </>
      }
    >
      {item && <view class="text-sm text-muted">{item.problem ? explain(item.problem) : sourceOf(item)}</view>}
      {name.render()}
      {swatches(initial, color, pick)}
      {item && row(show, <Switch label={show} checked={shown} onChange={toggle} />)}
      {notice}
    </Dialog>
  ));
}

function subscribe() {
  const address = field("settings-calendars-address"),
    name = field("settings-calendars-name");
  const { submit, busy, notice } = action();
  setDialog(() => () => (
    <Dialog
      title={t("settings-calendars-subscription")}
      onClose={close}
      actions={
        <Button
          label={t("settings-calendars-subscribe-confirm")}
          primary
          busy={busy}
          disabled={() => !address.get().trim()}
          onClick={() => submit("subscribe", { url: address.get().trim(), title: name.get().trim() })}
        />
      }
    >
      {address.render()}
      {name.render()}
      {notice}
    </Dialog>
  ));
}

function calendarRow(item: CalendarInfo) {
  const label = titleOf(item);
  const [busy, setBusy] = createSignal(false);
  return (
    <view class="items-center gap-3">
      <view
        class="grow min-w-0 items-center gap-3 rounded-xl hover:bg-hover px-2 py-2"
        style={{ margin: [0, 0, 0, -8] }}
        accessibility={{ role: "button", label }}
        onClick={() => edit(item.color, item)}
      >
        <view class="size-3 rounded-full" style={{ background: item.color }} />
        <view class="flex-col grow min-w-0 gap-0.5">
          <view class="font-medium text-[15px] truncate">{label}</view>
          <view class="text-muted text-sm truncate">{item.problem ? explain(item.problem) : sourceOf(item)}</view>
        </view>
        <Icon name="chevron-right" color={colors.muted} size={15} />
      </view>
      <Switch
        label={label}
        checked={item.shown}
        onChange={(shown) => {
          if (busy()) return;
          setBusy(true);
          run(
            "changeCalendar",
            { id: item.id, change: { shown } },
            undefined,
            () => setBusy(false),
            (error) => message(label, explain(error)),
          );
        }}
      />
    </view>
  );
}

export function Calendars() {
  const calendars = feed<CalendarInfo[] | null>("settings.calendars");
  return () => {
    const items = calendars();
    if (!items || computer().preview) return;
    return (
      <>
        {heading("settings-calendars")}
        {!!items.length && <Group>{items.map(calendarRow)}</Group>}
        <view class="gap-2 pt-3">
          <Button label={t("settings-calendars-new-open")} onClick={() => edit(unusedColor(items))} />
          <Button label={t("settings-calendars-subscribe")} onClick={subscribe} />
        </view>
      </>
    );
  };
}
