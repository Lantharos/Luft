import { quit } from "@lantharos/adler";
import { Button, Dialog, openDialog, t } from "@lantharos/kontur";
import { finish, saveDocument } from "../commands.ts";
import { folder } from "../folder/tree.ts";
import { titleOf } from "../names.ts";
import { isChanged, openTabs, remove, type Tab } from "./tabs.ts";

/** Saves a document, and says whether that happened. */
export function save({ open }: Tab, elsewhere = false): Promise<boolean> {
  const file = open!.file();
  const name = file.path ? titleOf(file) : `${titleOf(file)}.txt`;
  return saveDocument(open!.document.id, elsewhere, name, folder());
}

/** Saves documents one after the other, until one isn’t. */
async function saveEach(tabs: Tab[]) {
  for (const tab of tabs) if (!(await save(tab))) return false;
  return true;
}

export const saveAll = () => saveEach(openTabs().filter(isChanged));

interface UnsavedProps {
  tabs: Tab[];
  onDone: () => void;
  onClose: () => void;
}

/** Asks what to do with changes that closing would lose. */
function Unsaved({ tabs, onDone, onClose }: UnsavedProps) {
  const title =
    tabs.length > 1
      ? t("draft-close-title-files", { count: tabs.length })
      : t("draft-close-title", { name: titleOf(tabs[0]!.open!.file()) });
  const done = () => {
    onClose();
    onDone();
  };
  return (
    <Dialog
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button label={t("draft-close-discard")} onClick={done} />
          <view class="grow" />
          <Button label={t("draft-close-cancel")} onClick={onClose} />
          <Button
            label={t("draft-close-save")}
            primary
            onClick={async () => {
              if (await saveEach(tabs)) done();
            }}
          />
        </>
      }
    >
      <view class="text-body text-muted">{t("draft-close-description")}</view>
    </Dialog>
  );
}

function ask(changed: Tab[], onDone: () => void) {
  if (changed.length) openDialog((close) => <Unsaved tabs={changed} onDone={onDone} onClose={close} />);
  else onDone();
}

/** Closes tabs, after asking about what wasn’t saved in them. */
export const close = (gone: Tab[]) => ask(gone.filter(isChanged), () => remove(gone));

/** Everything is there again the next time, so this only asks about what couldn’t be kept. */
export async function closeWindow() {
  const lost = await finish();
  ask(
    openTabs().filter(({ open }) => lost.includes(open!.document.id)),
    quit,
  );
}
