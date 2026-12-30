import { createMemo, createSignal, measureText } from "@lantharos/adler";
import { Button, Segmented, t } from "@luft/kontur";
import { PickerMenu } from "../chooser/menu.tsx";
import { devices } from "../navigation/sidebar.tsx";
import type { Browser } from "../model.ts";

function driveName(uri: string) {
  if (!uri) return t("rover-place-home");
  if (uri === "trash:///") return t("rover-place-trash");
  return devices()?.find((device) => device.uri === uri)?.name ?? uri.slice(uri.lastIndexOf("/") + 1);
}

function TrashLocation({ app }: { app: Browser }) {
  const label = t("rover-trash-location");
  const [room, resize] = createSignal(0);
  const options = createMemo(() => app.trashRoots().map((uri) => [uri, driveName(uri)] as const));
  const wide = createMemo(() => {
    const space = options().reduce(
      (size, [, name]) => size + Math.max(81, measureText(name, { fontSize: 14, fontWeight: 500 }).width + 24) + 2,
      4,
    );
    return space <= room();
  });
  return (
    <view class="grow min-w-0 items-center" onLayout={(width) => resize(width)}>
      {() => {
        if (options().length === 1)
          return (
            <view class="text-caption text-muted truncate">
              {() =>
                app.trashRoot()
                  ? driveName(app.trashRoot())
                  : t("rover-trash-items", { count: app.trashItems().length })
              }
            </view>
          );
        if (wide())
          return <Segmented label={label} options={options()} current={app.trashRoot} choose={app.chooseTrash} />;
        return (
          <PickerMenu
            label={label}
            text={() => driveName(app.trashRoot())}
            items={() =>
              options().map(([uri, label]) => ({
                label,
                icon: app.trashRoot() === uri ? "check" : "",
                run: () => app.chooseTrash(uri),
              }))
            }
          />
        );
      }}
    </view>
  );
}

export function TrashBar({ app }: { app: Browser }) {
  return (
    <view class="shrink-0 gap-2 items-center mx-5 mb-2 h-12">
      <TrashLocation app={app} />
      <Button
        label={t("rover-trash-restore")}
        onClick={app.recover}
        disabled={() => !!app.busy() || !app.selectedEntries().length}
      />
      <Button
        primary
        destructive
        label={t("rover-empty-trash")}
        onClick={app.emptyTrash}
        disabled={() => !!app.busy()}
      />
    </view>
  );
}
