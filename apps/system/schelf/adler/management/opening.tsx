import { createSignal } from "@lantharos/adler";
import { Button, Dialog, t } from "@lantharos/kontur";
import type { Item } from "../catalog.ts";
import { openApp, type Entry, type Failure } from "../commands.ts";

const [closed, tell] = createSignal<{ name: string; failure: Failure } | null>(null);

/** Opens an app, and has `Closed` say why when it doesn’t stay open. Gives whether it did. */
export async function openInstalled({ key, name }: Entry) {
  const failure = await openApp(key);
  if (failure) tell({ name, failure });
  return !failure;
}

function reason({ crashed, missing, package: added }: Failure) {
  if (!missing) return t(crashed ? "open-failed-crashed" : "open-failed-closed");
  const needed = t("open-failed-need", { ...missing });
  return added ? t("open-failed-missing-package", { needed, package: added }) : t("open-failed-missing", { needed });
}

/** Says why an app that was just opened didn’t stay open. */
export function Closed({ show }: { show: (item: Item) => void }) {
  const close = () => tell(null);
  return () => {
    const app = closed();
    if (!app) return null;
    const { name, failure } = app;
    const added = failure.package;
    const add = (name: string) => {
      close();
      show({ id: "package/" + name, name, package: name, origin: "fedora", kind: "app", summary: "" });
    };
    return (
      <Dialog
        title={t("open-failed-title", { name })}
        onClose={close}
        actions={
          <>
            <Button label={t("ui-dialog-close")} onClick={close} />
            {added && <Button primary label={t("open-failed-add", { name: added })} onClick={() => add(added)} />}
          </>
        }
      >
        <view>{reason(failure)}</view>
        {!!failure.output.length && <view class="text-body text-muted">{failure.output.join("\n")}</view>}
      </Dialog>
    );
  };
}
