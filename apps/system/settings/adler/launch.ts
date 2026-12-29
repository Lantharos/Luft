import { computer } from "./sections/shared";

export function launchPath() {
  return computer()
    .page?.replace(/^luft-settings:(\/\/)?/, "")
    .split(/[?#]/)[0]
    ?.replace(/\/+$/, "");
}

let used = false;
export function takeSection(path: string) {
  if (used || launchPath() !== path || computer().hidden.includes(path)) return false;
  used = true;
  return true;
}
