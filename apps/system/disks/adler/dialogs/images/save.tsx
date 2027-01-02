import { createSignal } from "@lantharos/adler";
import { Labelled, NavTile, openDialog, t, TextField } from "@lantharos/kontur";
import { folderName } from "../../format.ts";
import { ask, reasonFor } from "../../state/request.ts";
import { createJob } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";

interface SaveProps {
  block: string;
  name: string;
}

function SaveDialog({ block, name, close }: SaveProps & { close: () => void }) {
  const [file, write] = createSignal(`${name.replace(/[/\\]+/g, "-")}.img`);
  const [folder, setFolder] = createSignal("");
  const job = createJob(block);
  const ready = () => !!file().trim() && !file().includes("/") && !!folder();
  const submit = () => {
    const path = `${folder().replace(/\/$/, "")}/${file().trim()}`;
    if (ready()) void job.attempt(() => ask("images", "save", { block, path }).then(close));
  };
  const change = () =>
    ask<string | null>("images", "chooseFolder", { folder: folder() }).then(
      (chosen) => chosen && setFolder(chosen),
      (error) => job.explain(reasonFor(error)),
    );
  void ask<string>("images", "folder").then(setFolder);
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
        disabled={job.working}
        onClick={() => void change()}
      />
    </Form>
  );
}

/** Saves all of a drive or partition in a file. */
export const openSaveImage = (given: SaveProps) => openDialog((close) => <SaveDialog {...given} close={close} />);
