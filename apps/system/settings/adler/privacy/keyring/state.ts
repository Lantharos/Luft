import { feed } from "@lantharos/adler";
import { t } from "@luft/kontur";
import type { Keyring } from "../../shared/types";

export const keyring = feed<Keyring | null>("settings.keyring");
export const text = (key: string, values?: Record<string, string | number>) => t("settings-passwords-" + key, values);
