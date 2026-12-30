import { formats, language, t } from "@luft/kontur";

export function ago(at: number) {
  const delta = at - Date.now() / 1000;
  const unit =
    Math.abs(delta) < 60 ? "second" : Math.abs(delta) < 3600 ? "minute" : Math.abs(delta) < 86400 ? "hour" : "day";
  const scale = { second: 1, minute: 60, hour: 3600, day: 86400 };
  return Math.abs(delta) < 45
    ? t("ui-time-just-now")
    : new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(Math.round(delta / scale[unit]), unit);
}

export const timestamp = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString(formats, { dateStyle: "medium", timeStyle: "short" });
