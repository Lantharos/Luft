import { untrack } from "@lantharos/adler";
import { bytes, ConfirmDialog, openDialog, t } from "@lantharos/kontur";
import type { Target } from "../../commands.ts";
import { installer } from "../../commands.ts";
import { drive, erases, luft, roomElsewhere, way } from "../../state/destination.ts";
import { install } from "../../state/install.ts";

function question() {
  const { name, windows } = drive()!;
  switch (way()!) {
    case "whole":
      return t(erases() ? "setup-confirm-erase-title" : "setup-confirm-empty-title", { drive: name });
    case "beside":
      return t("setup-confirm-shrink-title", { size: bytes(windows!.size - luft()) });
    case "room":
      return roomElsewhere() ? t("setup-confirm-meet-drive-title", { drive: name }) : t("setup-confirm-meet-title");
    case "free":
      return t("setup-confirm-free-title");
  }
}

/** Asks one last time, and starts installing. */
export const confirm = (target: Target) =>
  openDialog((close) => {
    const [loses, title, early] = untrack(() => [erases(), question(), installer()?.early]);
    return (
      <ConfirmDialog
        title={title}
        detail={[loses && t("setup-confirm-erase-short"), early && t("setup-confirm-early")].filter(Boolean).join(" ")}
        confirm={t(loses ? "setup-confirm-erase" : "setup-confirm-install")}
        destructive={loses}
        onConfirm={() => install(target)}
        onClose={close}
      />
    );
  });
