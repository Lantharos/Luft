import { createSignal } from "@lantharos/adler";
import { Button, Dialog, Labelled, openDialog, t, TextField } from "@lantharos/kontur";
import { createTask } from "../sample/app.ts";
import { joinWithCode } from "../state/organization.ts";

/** Asks for the code an organization gives to whoever sets up its computers. */
export const askForCode = () =>
  openDialog((close) => {
    const [code, write] = createSignal("");
    const look = createTask((code: string) => joinWithCode(code).then(close));
    const ready = () => !!code().trim();
    const submit = () => ready() && look.run(code().trim());
    return (
      <Dialog
        title={t("setup-organization-code-title")}
        onClose={close}
        actions={
          <Button primary label={t("setup-continue")} busy={look.busy} disabled={() => !ready()} onClick={submit} />
        }
      >
        <Labelled label={t("setup-organization-code")} problem={look.error}>
          <TextField
            autoFocus
            label={t("setup-organization-code")}
            placeholder="acme.example/k7q4m2"
            value={code}
            onChange={write}
            onSubmit={submit}
          />
        </Labelled>
      </Dialog>
    );
  });
