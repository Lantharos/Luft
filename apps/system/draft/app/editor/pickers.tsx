import { Button, Dialog, openDialog, PickerDialog, t } from "@lantharos/kontur";
import { findIndent, languageChoices, reload, setEncoding, setIndent, setLanguage, setReturns } from "../commands.ts";
import { save } from "../workspace/saving.tsx";
import { current, isChanged, opened, type Open } from "../workspace/tabs.ts";
import { encodingChoices, encodingName } from "./encodings.ts";

const WIDTHS = [2, 3, 4, 6, 8];
/** Stands for no language, and for the indent the text has already. */
const PLAIN = "";
const FOUND = "found";

export async function pickLanguage() {
  const { document, file } = opened()!;
  const known = (await languageChoices()).map(({ id, title }) => [id, title] as const);
  openDialog((close) => (
    <PickerDialog
      title={t("draft-pick-language")}
      value={() => file().language ?? PLAIN}
      options={[[PLAIN, t("draft-plain-text")], ...known]}
      onChange={(language) => void setLanguage(document.id, language || null)}
      onClose={close}
    />
  ));
}

/** A file can be read again in another encoding, or written in it. */
function Recode({ open, encoding, onClose }: { open: Open; encoding: string; onClose: () => void }) {
  const tab = current()!;
  const name = encodingName(encoding);
  return (
    <Dialog
      title={name}
      onClose={onClose}
      actions={
        <>
          <Button
            label={t("draft-encoding-reopen", { encoding: name })}
            disabled={isChanged(tab)}
            onClick={async () => {
              onClose();
              await reload(open.document.id, encoding);
            }}
          />
          <Button
            label={t("draft-encoding-save", { encoding: name })}
            primary
            onClick={async () => {
              onClose();
              const before = open.file().encoding;
              await setEncoding(open.document.id, encoding);
              if (!(await save(tab))) await setEncoding(open.document.id, before);
            }}
          />
        </>
      }
    />
  );
}

export function pickEncoding() {
  const open = opened()!;
  const { document, file } = open;
  openDialog((close) => (
    <PickerDialog
      title={t("draft-pick-encoding")}
      value={() => file().encoding}
      options={encodingChoices()}
      onChange={(encoding) => {
        if (file().path) openDialog((done) => <Recode open={open} encoding={encoding} onClose={done} />);
        else void setEncoding(document.id, encoding);
      }}
      onClose={close}
    />
  ));
}

export function pickIndent() {
  const { document, file } = opened()!;
  const name = (spaces: boolean, width: number) => `${spaces ? "spaces" : "tabs"} ${width}`;
  openDialog((close) => (
    <PickerDialog
      title={t("draft-pick-indentation")}
      value={() => name(file().spaces, file().width)}
      options={[
        ...WIDTHS.map((width) => [name(false, width), t("draft-indentation-tabs", { width })] as const),
        ...WIDTHS.map((width) => [name(true, width), t("draft-indentation-spaces", { count: width })] as const),
        [FOUND, t("draft-indentation-detect")],
      ]}
      onChange={(chosen) => {
        const [kind, width] = chosen.split(" ");
        if (kind === FOUND) void findIndent(document.id);
        else void setIndent(document.id, kind === "spaces", Number(width));
      }}
      onClose={close}
    />
  ));
}

export const lineEnds = () =>
  [
    [false, t("draft-line-endings-lf")],
    [true, t("draft-line-endings-crlf")],
  ] as const;

export function pickLineEnds() {
  const { document, file } = opened()!;
  openDialog((close) => (
    <PickerDialog
      title={t("draft-pick-line-endings")}
      value={() => file().returns}
      options={lineEnds()}
      onChange={(returns) => void setReturns(document.id, returns)}
      onClose={close}
    />
  ));
}
