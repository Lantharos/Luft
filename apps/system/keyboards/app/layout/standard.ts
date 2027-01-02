import { createMemo, createResource } from "@lantharos/adler";
import { localized } from "@lantharos/kontur";
import { standardDeadKeys, type DeadKey } from "../commands.ts";
import { standardName } from "./table.ts";

const alphabetical = localized((_, language) => new Intl.Collator(language, { caseFirst: "lower" }).compare);

const all = createResource(() => true, standardDeadKeys);
/** The dead keys that come with the system, the usual ones first. */
export const standardTables = createMemo<ReadonlyMap<string, DeadKey>>(
  () =>
    new Map(
      all()?.map((dead) => [
        dead.keysym,
        {
          ...dead,
          name: standardName(dead.keysym),
          pairs: dead.pairs.toSorted((one, other) => alphabetical()(one.base, other.base)),
        },
      ]),
    ),
);
