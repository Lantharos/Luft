import { untrack } from "@lantharos/adler";
import { changeSettings, settings, type Settings } from "./commands.ts";

/** Changes some of the settings. */
export const change = (some: Partial<Settings>) => void changeSettings({ ...untrack(settings), ...some });
