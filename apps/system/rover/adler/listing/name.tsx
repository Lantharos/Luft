import { createEffect, createMemo, createSignal, onCleanup, onKey, type Child } from "@lantharos/adler";
import { focused, t, TextField } from "@luft/porcelain";
import type { Browser, Entry } from "../model.ts";

type Props = { app: Browser | Pick<Browser, "places">; entry: Entry; children: () => Child };

export function EntryName({ app, entry, children }: Props) {
  if (!("editing" in app)) return children();
  const active = createMemo(() => app.editing() === entry.uri);
  return () => (active() ? <Rename app={app} entry={entry} /> : children());
}

function Rename({ app, entry }: { app: Browser; entry: Entry }) {
  const id = Symbol("rename");
  const [value, change] = createSignal(entry.name);
  const dot = entry.directory ? -1 : entry.name.lastIndexOf(".");
  const cancel = () => app.edit(null);
  function submit() {
    const name = value().trim();
    if (!name || name === entry.name) return cancel();
    if (name === "." || name === ".." || name.includes("/")) return;
    cancel();
    app.execute({ action: "rename", original: entry.name, uri: entry.uri, name });
  }
  const field = (
    <TextField
      id={id}
      compact
      autoFocus
      selectAll
      initialSelectionEnd={dot > 0 ? dot : undefined}
      label={t(entry.directory ? "rover-name-field-folder" : "rover-chooser-file-name")}
      value={value}
      onChange={change}
      onSubmit={submit}
      onCancel={cancel}
    />
  );
  onKey((key) => {
    if (key.key === "F2" && !key.repeat && focused() === id) submit();
  });
  createEffect(() => {
    if (focused() !== id || !app.contains(entry) || app.menu() || app.dialog()) cancel();
  });
  onCleanup(cancel);
  return field;
}
