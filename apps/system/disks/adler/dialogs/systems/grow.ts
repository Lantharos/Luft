import { bytes, t } from "@lantharos/kontur";
import { ask } from "../../state/request.ts";
import type { Outcome } from "../../state/types.ts";
import { notify } from "../../state/work.ts";
import { askKey } from "../ask/key.tsx";

export const sayGrown = (size: number) => notify({ title: t("disks-give-grown", { size: bytes(size) }), icon: "circle-check" });

/** Gives Luft the space right after it, which takes somebody’s own password. */
export const askToGrow = (title: string, detail: string) =>
  askKey<number>({
    about: "luft",
    title,
    detail,
    action: t("disks-give-action"),
    own: true,
    work: (unlock) => ask<Outcome<number>>("systems", "grow", { unlock }),
    done: sayGrown,
  });
