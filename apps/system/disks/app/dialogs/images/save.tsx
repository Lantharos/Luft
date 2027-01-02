import { createSignal } from "@lantharos/adler";
import { Labelled, NavTile, openDialog, t, TextField } from "@lantharos/kontur";
import { chooseImageFolder, imageFolder, saveImage } from "../../commands.ts";
import { folderName } from "../../format.ts";
import { createJob } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";

interface SaveProps {
  block: string;
  name: string;
}

function SaveDialog({ block, name, close }: SaveProps & { close: () => void }) {
  const [file, write] = createSignal(`${name.replace(/[/\\]+/g, "-")}.img`);
  const [folder, setFolder] = createSignal("");
  const job = createJob(block, async () => {
    if (await saveImage(block, `${folder().replace(/\/$/, "")}/${file().trim()}`)) close();
  });
  const ready = () => !!file().trim() && !file().includes("/") && !!folder();
  const submit = () => {
    if (ready()) job.run();
  };
  const change = async () => {
    const chosen = await chooseImageFolder(folder());
    if (chosen) setFolder(chosen);
  };
  void imageFolder().then(setFolder);
  return (
    <Form title={t("disks-image-save-title")} action={t("disks-save")} {...{ job, ready, submit, close }}>
      <Labelled label={t("disks-image-file")}>
        <TextField
          autoFocus
          initialSelectionEnd={file().length - ".img".length}
          label={t("disks-image-file")}
          value={file}
          onChange={write}
          onSubmit={submit}
        />
      </Labelled>
      <NavTile
        icon="folder"
        label={t("disks-image-folder")}
        value={() => folderName(folder())}
        disabled={job.busy}
        onClick={() => void change()}
      />
    </Form>
  );
}

/** Saves all of a drive or partition in a file. */
export const openSaveImage = (given: SaveProps) => openDialog((close) => <SaveDialog {...given} close={close} />);
