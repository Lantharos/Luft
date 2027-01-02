import { createResource, createTask } from "@lantharos/adler";
import { Button, Dialog, Group, LinkRow, Loading, openDialog, PickerDialog, t } from "@lantharos/kontur";
import {
  addPrinter,
  findDrivers,
  findPrinters,
  usePrinter,
  type PrinterDevice,
  type PrinterDriver,
  type PrintersState,
} from "../../commands";
import { field } from "../../shared/form";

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

export const askForPrinter = (available: PrintersState["available"]) =>
  openDialog((close) => {
    const nearby = createResource(() => true, findPrinters);
    const address = field(t("settings-printers-address"));
    const { busy, error, run } = createTask((work: () => Promise<unknown>) => work());

    const add = (uri: string, name: string, driver = "") =>
      void run(() => addPrinter(uri, driver, name, "").then(close));
    const choose = ({ uri, link, deviceId, model }: PrinterDevice, name: string) => {
      if (link === "network") return add(uri, name);
      void run(async () => {
        const drivers = await findDrivers(deviceId, model);
        if (!drivers.length) throw new Error(t("settings-printers-no-drivers"));
        chooseDriver(name, drivers, (driver) => add(uri, name, driver));
      });
    };
    const problem = () => error() ?? nearby.error();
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
          const found = nearby();
          if (!available.length && found?.length === 0 && !problem())
            return <view class="text-body text-muted">{t("settings-printers-none-found")}</view>;
          return (
            <>
              {(available.length > 0 || !!found?.length) && (
                <Group>
                  {available.map(({ name, description, location }) => (
                    <LinkRow
                      icon="network"
                      label={description || name}
                      detail={location}
                      disabled={busy}
                      onClick={() => void run(() => usePrinter(name).then(close))}
                    />
                  ))}
                  {found?.map((device) => {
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
              {nearby.loading() && <Loading label={t("settings-printers-searching")} />}
            </>
          );
        }}
        {() => problem() && <view class="text-body text-danger">{problem()!.message}</view>}
        {address.render(submit, true)}
      </Dialog>
    );
  });
