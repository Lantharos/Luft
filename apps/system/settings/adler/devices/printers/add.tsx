import { createSignal } from "@lantharos/adler";
import { Button, Dialog, Group, LinkRow, Loading, openDialog, PickerDialog, t } from "@lantharos/kontur";
import { createTask, run } from "../../shared/bridge";
import { field } from "../../shared/form";
import type { PrinterDevice, PrinterDriver, PrintersState } from "./types";

const chooseDriver = (name: string, drivers: PrinterDriver[], add: (driver: string) => void) =>
  openDialog((close) => (
    <PickerDialog
      title={t("settings-printers-driver-title", { name })}
      value={() => drivers.find(({ suits }) => suits)?.name ?? null}
      options={drivers.map((driver) => [driver.name, driver.description] as const)}
      onChange={add}
      onClose={close}
    />
  ));

export const addPrinter = (available: PrintersState["available"]) =>
  openDialog((close) => {
    const [devices, found] = createSignal<PrinterDevice[] | undefined>(undefined);
    const [problem, fail] = createSignal("");
    const { busy, start } = createTask();
    const address = field("settings-printers-address");
    run<PrinterDevice[]>("devices", undefined, found, undefined, (error) => {
      fail(error);
      found([]);
    });

    const add = (device: string, name: string, driver = "") =>
      start("add", { device, name, driver, location: "" }, close);
    const choose = ({ uri, link, deviceId: id, model }: PrinterDevice, name: string) => {
      if (busy()) return;
      if (link === "network") return add(uri, name);
      fail("");
      start<PrinterDriver[]>("drivers", { id, model }, (drivers) => {
        if (drivers.length) chooseDriver(name, drivers, (driver) => add(uri, name, driver));
        else fail(t("settings-printers-no-drivers"));
      });
    };
    const submit = () => {
      const typed = address.get();
      if (typed) add(typed.includes("://") ? typed : "ipp://" + typed + "/ipp/print", typed);
    };

    return (
      <Dialog
        title={t("settings-printers-add")}
        size="medium"
        onClose={close}
        actions={
          <Button
            primary
            busy={busy}
            disabled={() => !address.get()}
            label={t("settings-printers-add-button")}
            onClick={submit}
          />
        }
      >
        {() => {
          const nearby = devices();
          if (!available.length && nearby?.length === 0 && !problem())
            return <view class="text-body text-muted">{t("settings-printers-none-found")}</view>;
          return (
            <>
              {(available.length > 0 || !!nearby?.length) && (
                <Group>
                  {available.map(({ name, description, location }) => (
                    <LinkRow
                      icon="network"
                      label={description || name}
                      detail={location}
                      disabled={busy}
                      onClick={() => start("use", name, close)}
                    />
                  ))}
                  {nearby?.map((device) => {
                    const label = device.name || device.model || device.uri;
                    return (
                      <LinkRow
                        icon={device.link === "usb" ? "usb" : "network"}
                        label={label}
                        disabled={busy}
                        onClick={() => choose(device, label)}
                      />
                    );
                  })}
                </Group>
              )}
              {!nearby && <Loading label={t("settings-printers-searching")} />}
            </>
          );
        }}
        {() => problem() && <view class="text-body text-danger">{problem()}</view>}
        {address.render(submit, true)}
      </Dialog>
    );
  });
