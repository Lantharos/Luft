import { createSignal } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import {
  Button,
  ConfirmDialog,
  Dialog,
  Group,
  IconButton,
  openDialog,
  Section,
  SwitchRow,
  t,
  showMessage,
} from "@lantharos/kontur";
import { createTask } from "../../../shared/bridge";
import { SystemSwitch } from "../../../shared/controls";
import { field } from "../../../shared/form";
import { computer } from "../../../shared/system";
import type { CalendarInfo, CalendarProblem } from "../types";
import { deletable, PROBLEMS, unusedColor } from "./calendar";
import { Swatches } from "./swatches";

const calendars = feed<CalendarInfo[] | null>("settings.calendars");

const titleOf = ({ title }: CalendarInfo) => title || t("settings-calendars-personal");
const explain = (problem: string) => t(PROBLEMS[problem as CalendarProblem] ?? PROBLEMS.failed);

function detailOf({ problem, source }: CalendarInfo) {
  if (problem) return explain(problem);
  if (source.kind === "local") return t("settings-calendars-on-this-computer");
  if (source.kind === "account") return source.name;
  return source.url.split("/")[2] || source.url;
}

/** One change to a calendar, with what went wrong to show in its dialog. */
function createChange(done: () => void) {
  const { busy, start } = createTask();
  const [error, fail] = createSignal("");
  const submit = (op: string, data: unknown) => {
    fail("");
    start(op, data, done, (problem) => fail(explain(problem)));
  };
  return { busy, error, submit, problem: () => error() && <view class="text-body text-danger">{error()}</view> };
}

const remove = (calendar: CalendarInfo, done: () => void) =>
  openDialog((close) => {
    const { submit, busy, error } = createChange(() => {
      close();
      done();
    });
    return (
      <ConfirmDialog
        title={t("settings-calendars-delete-title", { name: titleOf(calendar) })}
        detail={t("settings-calendars-delete-description")}
        confirm={t("settings-calendars-delete")}
        busy={busy}
        problem={error}
        onConfirm={() => submit("removeCalendar", calendar.id)}
        onClose={close}
      />
    );
  });

const create = (first: string) =>
  openDialog((close) => {
    const name = field("settings-calendars-name");
    const [color, pick] = createSignal(first);
    const { submit, busy, problem } = createChange(close);
    const save = () => {
      if (name.get()) submit("newCalendar", { title: name.get(), color: color() });
    };
    return (
      <Dialog
        title={t("settings-calendars-new")}
        onClose={close}
        actions={
          <Button
            label={t("settings-calendars-create")}
            primary
            busy={busy}
            disabled={() => !name.get()}
            onClick={save}
          />
        }
      >
        {name.render(save, true)}
        <Swatches own={first} current={color} choose={pick} />
        {problem}
      </Dialog>
    );
  });

const edit = (item: CalendarInfo) =>
  openDialog((close) => {
    const title = titleOf(item);
    const name = field("settings-calendars-name", title);
    const [color, pick] = createSignal(item.color);
    const [shown, show] = createSignal(item.shown);
    const { submit, busy, problem } = createChange(close);
    const same = () => name.get() === title && color() === item.color && shown() === item.shown;
    const ready = () => !!name.get() && !same();
    const save = () => {
      if (!ready()) return;
      const change = {
        title: name.get() === title ? undefined : name.get(),
        color: color() === item.color ? undefined : color(),
        shown: shown() === item.shown ? undefined : shown(),
      };
      submit("changeCalendar", { id: item.id, change });
    };
    return (
      <Dialog
        title={title}
        onClose={close}
        actions={
          <>
            {deletable(item) && (
              <Button
                destructive
                label={t("settings-calendars-delete")}
                disabled={busy}
                onClick={() => remove(item, close)}
              />
            )}
            {item.source.kind === "subscription" && (
              <Button
                label={t("settings-calendars-unsubscribe")}
                disabled={busy}
                onClick={() => submit("removeCalendar", item.id)}
              />
            )}
            <Button
              label={t("settings-users-save")}
              primary
              busy={busy}
              disabled={() => !ready()}
              onClick={save}
            />
          </>
        }
      >
        <view class="text-body text-muted">{detailOf(item)}</view>
        {name.render(save)}
        <Swatches own={item.color} current={color} choose={pick} />
        <Group>
          <SwitchRow label={t("settings-calendars-show")} checked={shown} onChange={show} />
        </Group>
        {problem}
      </Dialog>
    );
  });

const subscribe = () =>
  openDialog((close) => {
    const address = field("settings-calendars-address");
    const name = field("settings-calendars-name");
    const { submit, busy, problem } = createChange(close);
    const save = () => {
      if (address.get()) submit("subscribe", { url: address.get(), title: name.get() });
    };
    return (
      <Dialog
        title={t("settings-calendars-subscription")}
        onClose={close}
        actions={
          <Button
            label={t("settings-calendars-subscribe-confirm")}
            primary
            busy={busy}
            disabled={() => !address.get()}
            onClick={save}
          />
        }
      >
        {address.render(save, true)}
        {name.render(save)}
        {problem}
      </Dialog>
    );
  });

function CalendarRow({ item }: { item: CalendarInfo }) {
  const label = titleOf(item);
  return (
    <SystemSwitch
      leading={<view class="size-3 shrink-0 rounded-full mx-[3px]" style={{ background: item.color }} />}
      label={label}
      detail={detailOf(item)}
      checked={item.shown}
      op="changeCalendar"
      data={(shown) => ({ id: item.id, change: { shown } })}
      failure={(error) => showMessage(label, explain(error))}
    >
      <IconButton icon="pencil" label={t("settings-calendars-edit", { name: label })} onClick={() => edit(item)} />
    </SystemSwitch>
  );
}

export function Calendars() {
  return () => {
    const items = calendars();
    if (!items || computer().preview) return null;
    return (
      <Section
        title={t("settings-calendars")}
        action={
          <view class="gap-2">
            <Button label={t("settings-calendars-subscribe")} onClick={subscribe} />
            <Button icon="plus" label={t("settings-calendars-new-open")} onClick={() => create(unusedColor(items))} />
          </view>
        }
      >
        {items.length > 0 && (
          <Group>
            {items.map((item) => (
              <CalendarRow item={item} />
            ))}
          </Group>
        )}
      </Section>
    );
  };
}
