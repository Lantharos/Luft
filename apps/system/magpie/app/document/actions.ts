import { print } from "@lantharos/adler";
import { notify, t, type MenuGroups } from "@lantharos/kontur";
import type { Item } from "../commands.ts";
import type { Reader } from "./reader.ts";

export const printDocument = ({ path, name }: Item) =>
  print({ title: name, pdf: path }).catch(() => notify(t("magpie-print-failed")));

/** What can be done with the text of a document. */
export const selectionItems = ({ selection }: Reader): MenuGroups => [
  [
    {
      label: t("kontur-edit-copy"),
      icon: "copy",
      trailing: t("kontur-key-ctrl") + "+C",
      disabled: selection.empty(),
      onClick: () => void selection.copy(),
    },
    {
      label: t("kontur-edit-select-all"),
      icon: "square-dashed-text",
      trailing: t("kontur-key-ctrl") + "+A",
      onClick: selection.all,
    },
  ],
];
