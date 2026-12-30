import { createSignal, feed } from "@lantharos/adler";
import { colors, Button, Dialog, Switch, t, percentPoints } from "@luft/porcelain";
import type { PrintersState, PrinterDevice, PrinterDriver, Printer, PrintJob } from "../../src/lib/bindings";
import { papers, statusLabel, SIDES, COLOR_MODES } from "../../src/lib/panels/devices/printers/details";
import { ago } from "../sections/time";
import { Group, heading, row } from "../controls";
import { empty, Feature, computer, picker, setDialog, jump, navigation } from "../sections/shared";
import { Action, close, confirm, loading, run, scroll, field } from "./common";

function addPrinter(available: PrintersState["available"]) {
  const [devices, set] = createSignal<PrinterDevice[] | undefined>(undefined);
  const address = field("settings-printers-address");
  run<PrinterDevice[]>("devices", undefined, set);
  const add = (device: string, name: string, driver = "") => run("add", { device, name, driver, location: "" }, close);
  function choose(device: PrinterDevice, name: string) {
    if (device.link === "network") return add(device.uri, name);
    const search = field("settings-printers-driver-search");
    const [drivers, update] = createSignal<PrinterDriver[] | undefined>(undefined);
    run<PrinterDriver[]>("drivers", { id: device.deviceId, model: device.model }, update);
    setDialog(() => () => (
      <Dialog title={t("settings-printers-driver-title", { name })} onClose={close}>
        {search.render()}
        {scroll(() => {
          const list = drivers();
          if (!list) return loading();
          if (!list.length) return <view>{t("settings-printers-no-drivers")}</view>;
          return list
            .filter((d) => d.description.toLowerCase().includes(search.get().toLowerCase()))
            .slice(0, 60)
            .map((d) =>
              navigation(
                d.description,
                "printer",
                () => add(device.uri, name, d.name),
                d.suits ? t("settings-printers-driver-best") : undefined,
              ),
            );
        })}
      </Dialog>
    ));
  }
  setDialog(() => () => (
    <Dialog
      title={t("settings-printers-add")}
      onClose={close}
      actions={
        <Button
          primary
          disabled={() => !address.get().trim()}
          label={t("settings-printers-add-button")}
          onClick={() => {
            const a = address.get().trim();
            add(a.includes("://") ? a : "ipp://" + a + "/ipp/print", a);
          }}
        />
      }
    >
      {scroll(
        () => [
          ...available.map(({ name, description, location }) =>
            navigation(description || name, "network", () => run("use", name, close), location),
          ),
          ...(!available.length && devices()?.length === 0
            ? [<view class="text-sm text-muted py-2">{t("settings-printers-none-found")}</view>]
            : []),
          ...(devices()?.map((d) => {
            const label = d.name || d.model || d.uri;
            return navigation(label, d.link === "usb" ? "usb" : "network", () => choose(d, label));
          }) ?? [loading()]),
        ],
        195,
      )}
      {address.render()}
    </Dialog>
  ));
}

function printerOptions(p: Printer) {
  function configure(key: string, value: string) {
    run("configure", { name: p.name, options: { [key]: value } });
  }
  const options = (list: string[], labels: Record<string, string>) =>
    list.filter((id) => id in labels).map((id) => ({ id, label: t(labels[id]) }));
  return (
    <>
      {!p.default &&
        row(
          t("settings-printers-default"),
          <Switch label={t("settings-printers-default")} checked={false} onChange={() => run("default", p.name)} />,
        )}
      {!!p.media.length &&
        picker(
          t("settings-printers-paper"),
          papers(p).map(({ label, value }) => ({ id: value, label })),
          () => p.mediaDefault,
          (v) => configure("media", v),
        )}
      {!!p.sides.length &&
        picker(
          t("settings-printers-sides"),
          options(p.sides, SIDES),
          () => p.sidesDefault,
          (v) => configure("sides", v),
        )}
      {!!p.colorModes.length &&
        picker(
          t("settings-printers-color"),
          options(p.colorModes, COLOR_MODES),
          () => p.colorModeDefault,
          (v) => configure("print-color-mode", v),
        )}
      <view class="items-center justify-end gap-3 py-2">
        <Action label={t("settings-printers-test-page")} op="test" data={() => p.name} />
        <Button
          label={t("settings-printers-remove")}
          onClick={() =>
            confirm(
              t("settings-printers-remove-confirm", { name: p.name }),
              t("settings-printers-remove-confirm-description"),
              t("settings-printers-remove"),
              "remove",
              p.name,
            )
          }
        />
      </view>
    </>
  );
}

const SOME_LEFT = -3;
const HELD = 4;
const PRINTING = 5;

function supplies(markers: Printer["markers"]) {
  return (
    <view class="flex-wrap gap-2 pb-3" accessibility={{ role: "group", label: t("settings-printers-supplies") }}>
      {markers.map(([name, level, color]) => {
        const ink = color.match(/#[\da-f]{6}/i)?.[0] ?? colors.muted;
        return (
          <view class="grow w-0 items-center gap-3 bg-raised p-3 rounded-[16px]" style={{ minWidth: 142 }}>
            <view
              class="w-[18px] h-10 shrink-0 rounded-[6px] overflow-hidden flex-col justify-end bg-hover"
              style={{ borderWidth: 1, borderColor: colors.line }}
            >
              {level >= 0 && <view class="w-full" style={{ background: ink, height: `${Math.min(level, 100)}%` }} />}
              {level === SOME_LEFT && <view class="w-full h-full" style={{ background: ink, opacity: 0.45 }} />}
            </view>
            <view class="grow min-w-0 flex-col gap-0.5">
              <view class="truncate text-[13px] text-muted">{name}</view>
              <view class="font-semibold">
                {level >= 0
                  ? percentPoints(level)
                  : t(level === SOME_LEFT ? "settings-printers-supply-some" : "settings-printers-supply-unknown")}
              </view>
            </view>
          </view>
        );
      })}
    </view>
  );
}

function queueItem(job: PrintJob, multiple: boolean) {
  const state = job.state === PRINTING ? "printing" : job.state === HELD ? "held" : "waiting";
  const detail = [t("settings-printers-job-" + state), multiple && job.printer, job.owner, ago(job.created)];
  return (
    <view class="items-center gap-3 py-2.5">
      <view class="grow min-w-0 flex-col gap-1">
        <view class="text-[15px] font-medium truncate">{job.name || t("settings-printers-job-untitled")}</view>
        <view class="text-sm text-muted truncate">{detail.filter(Boolean).join(" · ")}</view>
      </view>
      {job.mine && !computer().preview && (
        <Action
          op="cancel"
          label={t("settings-printers-job-cancel")}
          data={() => ({ printer: job.printer, job: job.id })}
        />
      )}
    </view>
  );
}

export function Printers() {
  const status = feed<PrintersState | null>("settings.printers");
  return () => {
    const data = status();
    if (data === undefined) return loading();
    if (!data) return empty("printer", "settings-printers-unavailable");
    return (
      <>
        {data.printers.map((p) => (
          <>
            <Feature
              title={p.description || p.name}
              icon="printer"
              description={[t(statusLabel(p)), p.location, p.default ? t("settings-printers-default") : ""]
                .filter(Boolean)
                .join(" · ")}
            />
            {!!p.markers.length && supplies(p.markers)}
            {!computer().preview && (
              <view class="flex-col pb-3">
                <Group>{printerOptions(p)}</Group>
              </view>
            )}
          </>
        ))}
        {!computer().preview && <Group>{jump(t("settings-printers-add-open"), () => addPrinter(data.available))}</Group>}
        {!!data.jobs.length && (
          <>
            {heading("settings-printers-queue")}
            <Group>{data.jobs.map((job) => queueItem(job, data.printers.length > 1))}</Group>
          </>
        )}
      </>
    );
  };
}
