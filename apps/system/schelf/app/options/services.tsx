import { createMemo, createTask } from "@lantharos/adler";
import { Dialog, openDialog, t, ToggleTile } from "@lantharos/kontur";
import { inventory, preview, setService } from "../commands.ts";

/** Which services of a system package run. */
export const openServices = (key: string, name: string) =>
  openDialog((close) => <Services app={key} name={name} close={close} />);

function Services({ app, name, close }: { app: string; name: string; close: () => void }) {
  const services = createMemo(() => inventory()?.find(({ key }) => key === app)?.services ?? []);
  const turning = createTask((unit: string, on: boolean) => setService(app, unit, on));
  const { busy, error } = turning;
  return (
    <Dialog title={t("app-services-title", { name })} size="medium" onClose={close}>
      <view class="flex-col gap-2">
        {() =>
          services().map(({ unit, on }) => (
            <ToggleTile
              icon="settings-2"
              label={unit}
              checked={() => on}
              disabled={() => preview() || busy()}
              onChange={(on) => void turning.run(unit, on)}
            />
          ))
        }
      </view>
      {() => error() && <view class="text-danger text-body">{error()!.message}</view>}
    </Dialog>
  );
}
