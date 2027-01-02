import { feed } from "@lantharos/adler/shell";
import { t } from "@lantharos/kontur";
import type { About } from "./types";

const state = feed<About | { error: string }>("settings.about");

export const about = () => {
  const data = state();
  return data && "system" in data ? data : undefined;
};

/** Why this computer’s details can’t be read. */
export const aboutProblem = () => {
  const data = state();
  return data && "error" in data ? data.error : undefined;
};

export function versionName(version: string) {
  const [release, number] = version.split("-nightly.");
  return number ? t("settings-version-nightly", { release: release!, number }) : version;
}

export const systemName = ({ system, version }: About) =>
  version ? t("settings-about-version", { system, version: versionName(version) }) : system;
