import { t } from "@lantharos/kontur";
import { about as details, type About } from "../../commands";

/** What this computer is made of, once it’s known. */
export const about = () => {
  const known = details();
  return known && !("error" in known) ? known : undefined;
};

/** Why this computer’s details can’t be read. */
export const aboutProblem = () => {
  const known = details();
  return known && "error" in known ? known.error : undefined;
};

export function versionName(version: string) {
  const [release, number] = version.split("-nightly.");
  return number ? t("settings-version-nightly", { release: release!, number }) : version;
}

export const systemName = ({ system, version }: About) =>
  version ? t("settings-about-version", { system, version: versionName(version) }) : system;
