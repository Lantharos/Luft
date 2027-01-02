import { Segmented, Select, t } from "@lantharos/kontur";
import { devices } from "../sidebar/index.tsx";
import type { Browser } from "../model.ts";

function driveName(uri: string) {
  if (uri === "trash:///") return t("rover-place-trash");
  return devices()?.find((device) => device.uri === uri)?.name ?? uri.slice(uri.lastIndexOf("/") + 1);
}

/** Picks which drive’s trash to show. */
export function TrashDrives({ app }: { app: Browser }) {
  const choice = {
    label: t("rover-trash-location"),
    options: app.trashRoots().map((uri) => [uri, uri ? driveName(uri) : t("rover-place-home")] as const),
    current: app.trashRoot,
    choose: app.chooseTrash,
  };
  return (
    <view class="shrink-0 mx-5 mb-3">
      {choice.options.length > 3 ? <Select {...choice} /> : <Segmented {...choice} />}
    </view>
  );
}
