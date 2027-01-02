import { t } from "@lantharos/kontur";

export function duration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  if (!minutes) return t("settings-power-duration-under-minute");
  if (minutes < 60) return t("settings-power-duration-minutes", { minutes });
  const hours = Math.floor(minutes / 60);
  return minutes % 60
    ? t("settings-power-duration-hours-minutes", { hours, minutes: minutes % 60 })
    : t("settings-power-duration-hours", { hours });
}
