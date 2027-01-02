import { t } from "@lantharos/kontur";
import { restart } from "../../commands";
import { confirm } from "../../shared/dialogs";

export const askToRestart = () =>
  confirm({
    title: t("settings-restart"),
    detail: t("settings-restart-description"),
    confirm: t("settings-protection-restart"),
    destructive: false,
    onConfirm: restart,
  });
