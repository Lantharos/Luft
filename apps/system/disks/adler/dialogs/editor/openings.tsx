import { createMemo, createSignal } from "@lantharos/adler";
import { Labelled, PasswordField, t } from "@lantharos/kontur";
import type { Part } from "../../editor/model.ts";
import { encryptionOf, volumeOf } from "../../state/drives.ts";
import { ask } from "../../state/request.ts";

/** Asks for the passphrases of encrypted partitions that Luft doesn’t know, by their keys. */
export function createOpenings(parts: Part[], submit: () => void) {
  const [unknown, setUnknown] = createSignal<string[]>([]);
  const [wrong, setWrong] = createSignal<string | null>(null);
  const typed = new Map(parts.map(({ key }) => [key, createSignal("")]));
  const open = (key: string) => setUnknown((all) => (all.includes(key) ? all : [...all, key]));
  for (const { key } of parts) {
    if (encryptionOf(volumeOf(key)!)?.autoUnlock) continue;
    void ask<boolean>("encryption", "remembered", { block: key }).then((known) => !known && open(key));
  }
  return {
    ready: () => unknown().every((key) => typed.get(key)![0]()),
    given: () => new Map(parts.map(({ key }) => [key, unknown().includes(key) ? typed.get(key)![0]() : null])),
    refuse: (key: string) => {
      open(key);
      setWrong(key);
    },
    fields: () =>
      parts.map(({ key, title }) => {
        const label = t("disks-apply-passphrase", { name: title });
        const [value, write] = typed.get(key)!;
        const problem = () => (wrong() === key ? t("disks-unlock-wrong") : "");
        const change = (next: string) => {
          setWrong(null);
          write(next);
        };
        const asked = createMemo(() => unknown().includes(key));
        return () =>
          asked() && (
            <Labelled label={label} problem={problem}>
              <PasswordField autoFocus placeholder="" onChange={change} onSubmit={submit} {...{ label, value }} />
            </Labelled>
          );
      }),
  };
}
