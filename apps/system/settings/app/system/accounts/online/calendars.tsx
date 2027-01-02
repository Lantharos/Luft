import { createSignal, createTask } from "@lantharos/adler";
import { Button, Dialog, Group, IconButton, openDialog, Section, SwitchRow, t, Problem } from "@lantharos/kontur";
import {
  calendars,
  changeCalendar,
  computer,
  createCalendar,
  removeCalendar,
  subscribeCalendar,
  type CalendarInfo,
  type CalendarProblem,
} from "../../../commands";
import { SystemSwitch } from "../../../shared/controls";
import { confirm } from "../../../shared/dialogs";
import { field } from "../../../shared/form";
import { deletable, PROBLEMS, unusedColor } from "./calendar";
import { Swatches } from "./swatches";

const titleOf = ({ title }: CalendarInfo) => title || t("settings-calendars-personal");
const explain = (problem: string) => t(problem in PROBLEMS ? PROBLEMS[problem as CalendarProblem] : PROBLEMS.failed);

function detailOf({ problem, source }: CalendarInfo) {
  if (problem) return explain(problem);
  if (source.kind === "local") return t("settings-calendars-on-this-computer");
  if (source.kind === "account") return source.name;
  return source.url.split("/")[2] || source.url;
}

/** Changes a calendar, and says why it didn’t work. */
async function attempt(change: Promise<unknown>) {
  try {
    await change;
  } catch (error) {
    throw new Error(explain((error as Error).message));
  }
}

/** One change to a calendar, with what went wrong to show in its dialog. */
function createChange(done: () => void) {
  const { busy, run, error } = createTask(async (change: Promise<unknown>) => {
    await attempt(change);
    done();
  });
  const submit = (change: Promise<unknown>) => void run(change);
  return { busy, submit, problem: <Problem text={() => error()?.message} /> };
}

const remove = (calendar: CalendarInfo, done: () => void) =>
  confirm({
    title: t("settings-calendars-delete-title", { name: titleOf(calendar) }),
    detail: t("settings-calendars-delete-description"),
    confirm: t("settings-calendars-delete"),
    onConfirm: async () => {
      await attempt(removeCalendar(calendar.id));
      done();
    },
  });

const create = (first: string) =>
  openDialog((close) => {
    const name = field(t("settings-calendars-name"));
    const [color, pick] = createSignal(first);
    const { submit, busy, problem } = createChange(close);
    const save = () => {
      if (name.get()) submit(createCalendar(name.get(), color()));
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
    const name = field(t("settings-calendars-name"), title);
    const [color, pick] = createSignal(item.color);
    const [shown, show] = createSignal(item.shown);
    const { submit, busy, problem } = createChange(close);
    const same = () => name.get() === title && color() === item.color && shown() === item.shown;
    const ready = () => !!name.get() && !same();
    const save = () => {
      if (!ready()) return;
      const change = {
        title: name.get() === title ? null : name.get(),
        color: color() === item.color ? null : color(),
        shown: shown() === item.shown ? null : shown(),
      };
      submit(changeCalendar(item.id, change));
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
                onClick={() => submit(removeCalendar(item.id))}
              />
            )}
            <Button label={t("settings-users-save")} primary busy={busy} disabled={() => !ready()} onClick={save} />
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
    const address = field(t("settings-calendars-address"));
    const name = field(t("settings-calendars-name"));
    const { submit, busy, problem } = createChange(close);
    const save = () => {
      if (address.get()) submit(subscribeCalendar(name.get(), address.get()));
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
      change={(shown) => attempt(changeCalendar(item.id, { title: null, color: null, shown }))}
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
