import { formats } from "@luft/kontur";

export const timestamp = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString(formats, { dateStyle: "medium", timeStyle: "short" });
