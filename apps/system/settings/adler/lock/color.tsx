import { t } from "@luft/kontur";
import { setDialog } from "../sections/shared";
import { colorDialog } from "./picker";

export function chooseColor(initial: string, save: (color: string) => void, title = t("settings-lock-color")) {
  setDialog(() => () => colorDialog(initial, save, title, () => setDialog(null)));
}
