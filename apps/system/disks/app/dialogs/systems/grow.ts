import { bytes, notify, t } from "@lantharos/kontur";
import { growLuft } from "../../commands.ts";
import { askKey } from "../ask/key.tsx";

export const sayGrown = (size: number) => notify({ title: t("disks-give-grown", { size: bytes(size) }), icon: "circle-check" });

/** Gives Luft the space right after it, which takes somebody’s own password. */
export const askToGrow = (title: string, detail: string) =>
  askKey({
    about: "luft",
    title,
    detail,
    action: t("disks-give-action"),
    own: true,
    work: growLuft,
    done: sayGrown,
  });
