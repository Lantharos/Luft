import { ColorDialog, t } from "@luft/kontur";
import { setDialog } from "../sections/shared";

export function chooseColor(color: string, save: (color: string) => void, title = t("settings-lock-color")) {
  setDialog(() => () => <ColorDialog title={title} color={color} onChoose={save} onClose={() => setDialog(null)} />);
}
