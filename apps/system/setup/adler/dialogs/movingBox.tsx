import { createSignal } from "@lantharos/adler";
import { Button, Dialog, Labelled, openDialog, t, TextField } from "@lantharos/kontur";
import { Box } from "../drawings/box.tsx";
import { createTask } from "../sample/app.ts";
import { openMovingBox } from "../state/install.ts";

const LENGTH = 12;
const characters = (text: string) => text.replace(/[^0-9a-z]/gi, "").toUpperCase().slice(0, LENGTH);
const grouped = (text: string) => characters(text).match(/.{1,4}/g)?.join("-") ?? "";

/** Asks for the code that opens what was packed in Windows. */
export const askForBox = () =>
  openDialog((close) => {
    const [code, write] = createSignal("");
    const unpack = createTask((code: string) => openMovingBox(code).then(close));
    const ready = () => characters(code()).length === LENGTH;
    const submit = () => ready() && unpack.run(code());
    return (
      <Dialog
        title={t("setup-box-ask")}
        onClose={close}
        actions={
          <>
            <Button label={t("setup-box-skip")} disabled={unpack.busy} onClick={close} />
            <Button primary label={t("setup-box-open")} busy={unpack.busy} disabled={() => !ready()} onClick={submit} />
          </>
        }
      >
        <view class="items-center justify-center rounded-group bg-raised" style={{ height: 168 }}>
          <Box />
        </view>
        <Labelled label={t("setup-box-code")} problem={unpack.error}>
          <TextField
            autoFocus
            label={t("setup-box-code")}
            placeholder="XXXX-XXXX-XXXX"
            value={code}
            onChange={(text) => write(grouped(text))}
            onSubmit={submit}
          />
        </Labelled>
      </Dialog>
    );
  });
