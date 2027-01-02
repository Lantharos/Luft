import { createSignal } from "@lantharos/adler";
import { localized } from "@lantharos/kontur";
import { complain } from "../state/notice.ts";
import { ask } from "../state/request.ts";
import type { DeadKey, Pair, Sign } from "../types.ts";
import { standardName } from "./table.ts";

const alphabetical = localized((_, language) => new Intl.Collator(language, { caseFirst: "lower" }).compare);

const [standard, set] = createSignal<ReadonlyMap<string, DeadKey>>(new Map());
/** The dead keys that come with the system, the usual ones first. */
export const standardTables = standard;

ask<(Sign & { spacing: string; pairs: Pair[] })[]>("layouts", "deadKeys").then(
  (all) =>
    set(
      new Map(
        all.map(({ keysym, text, spacing, pairs }) => [
          keysym,
          { keysym, name: standardName(keysym), symbol: text, spacing, pairs: pairs.toSorted((one, other) => alphabetical()(one.base, other.base)) },
        ]),
      ),
    ),
  complain,
);
