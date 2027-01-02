import { t, type MenuItem, type PlainMessageId } from "@lantharos/kontur";
import type { Browser } from "../model.ts";

type Order = Pick<Browser, "sort" | "groupBy" | "descending" | "sortBy" | "setGroup" | "reverse">;

export function sortMenu(order: Order, groups: boolean): MenuItem[][] {
  const { sort, sortBy, groupBy, setGroup, descending, reverse } = order;
  const choice = (label: PlainMessageId, checked: boolean, run: () => void): MenuItem => ({
    label: t(label),
    checked,
    onClick: run,
  });
  return [
    (["name", "kind", "modified", "size"] as const).map((field) =>
      choice(`rover-sort-${field}`, sort() === field, () => sortBy(field)),
    ),
    ...(groups
      ? [
          (["none", "kind", "date"] as const).map((value) =>
            choice(`rover-sort-group-${value}`, groupBy() === value, () => setGroup(value)),
          ),
        ]
      : []),
    [
      choice("rover-sort-ascending", !descending(), () => reverse(false)),
      choice("rover-sort-descending", descending(), () => reverse(true)),
    ],
  ];
}
