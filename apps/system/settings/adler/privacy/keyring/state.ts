import { feed } from "@lantharos/adler/shell";
import { t } from "@lantharos/kontur";
import type { Keyring } from "../types";

export const keyring = feed<Keyring | null>("settings.keyring");
export const text = (key: string, values?: Record<string, string | number>) => t("settings-passwords-" + key, values);
