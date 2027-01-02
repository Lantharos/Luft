import { Button, t } from "@lantharos/kontur";
import { fits, paste, sourceFor } from "../editor/clipboard.ts";
import type { Span } from "../editor/model.ts";
import { copied } from "../state/copied.ts";
import { drive } from "../state/drives.ts";

export function pasteable(room: Span) {
  const source = sourceFor(drive()!);
  return !!source && fits(source, room);
}

/** Puts what was copied into free space that has room for it. */
export const Paste = ({ room }: { room: Span }) =>
  pasteable(room) && (
    <Button primary label={t("disks-paste", { name: copied()!.title })} onClick={() => paste(drive()!, room)} />
  );
