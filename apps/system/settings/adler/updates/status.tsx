import { Button, Group, Loading, Meter, openDialog, ConfirmDialog, percent, Row, Spinner, t } from "@luft/kontur";
import type { Navigation } from "../pages";
import { computer } from "../shared/system";
import { busy, detail, fraction, image, pending, run, stoppable, summary, work, type Image } from "./state";

interface Question {
  title: string;
  detail: string;
  action: string;
  run: () => void;
}

/** Asks first, as these change the whole system. */
export function ask({ title, detail, action, run }: Question) {
  openDialog((close) => (
    <ConfirmDialog
      title={title}
      detail={detail}
      action={action}
      destructive={false}
      disabled={() => !!busy()}
      onClose={close}
      onConfirm={() => {
        close();
        run();
      }}
    />
  ));
}

const restart = () =>
  ask({
    title: t("settings-restart"),
    detail: t("settings-restart-description"),
    action: t("settings-updates-restart"),
    run: () => run("restart"),
  });

/** The next thing to do about updates. */
export function UpdateAction({ data, open }: { data: Image; open: Navigation["open"] }) {
  if (computer().preview) return null;
  const buttons = {
    restart: { label: "settings-updates-restart", press: restart },
    download: { label: "settings-updates-download", press: () => run("download") },
    check: { label: "settings-updates-check", press: () => run("check") },
    key: { label: "settings-updates-add-key", press: () => open("encryption") },
  };
  const { available } = data;
  const next = pending(data) ? "restart" : available?.needsKey ? "key" : available ? "download" : "check";
  const { label, press } = buttons[next];
  return () => {
    if (stoppable()) return <Button label={t("settings-updates-stop")} onClick={() => run("cancel")} />;
    if (work()) return null;
    return (
      <Button
        primary={next !== "check"}
        label={t(label)}
        busy={() => busy() === next}
        disabled={() => !!busy()}
        onClick={press}
      />
    );
  };
}

export function statusIcon(data: Image) {
  if (data.status.returning) return "rotate-ccw";
  if (pending(data)) return "refresh-cw";
  return data.available ? "download" : "check";
}

export function UpdateMeter() {
  return () => fraction() !== null && <Meter label={work() ?? ""} fraction={() => fraction() ?? 0} />;
}

export function UpdateStatus({ open }: Pick<Navigation, "open">) {
  return (
    <Group>
      {() => {
        const data = image();
        if (data === undefined) return <Loading label={t("settings-page-updates")} />;
        if (!data) return <Row icon="refresh-cw" label={t("settings-updates-unavailable")} />;
        return (
          <>
            {() => (
              <Row icon={statusIcon(data)} label={work() ?? summary(data)} detail={detail(data)}>
                <UpdateAction data={data} open={open} />
              </Row>
            )}
            {() =>
              work() &&
              fraction() !== null && (
                <view class="px-3 pt-1 pb-4">
                  <UpdateMeter />
                </view>
              )
            }
          </>
        );
      }}
    </Group>
  );
}

export function SidebarProgress() {
  return () => {
    const action = busy();
    if (!action || action === "status" || action === "schedule") return null;
    const done = fraction();
    return (
      <view class="grow justify-end items-center">
        {done === null ? <Spinner /> : <view class="tabular-nums text-caption text-muted">{percent(done)}</view>}
      </view>
    );
  };
}
