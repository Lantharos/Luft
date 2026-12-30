import { createEffect, createMemo, createSignal, feed } from "@lantharos/adler";
import {
  Button,
  ConfirmDialog,
  dialogOpen,
  Group,
  IconButton,
  Loading,
  MenuButton,
  openDialog,
  OptionTile,
  Row,
  Section,
  Sections,
  t,
  Tiles,
  type MenuItem,
} from "@luft/kontur";
import { run } from "../shared/bridge";
import { confirm, edit, notify } from "../shared/dialogs";
import { setThemeFiles, themeFiles } from "../shell/launch";
import { computer } from "../shared/system";
import type { Snapshot, Theme } from "../shared/types";
import { allowedPath } from "../shell/visibility";
import { currentWallpaper, wallpaperName } from "../wallpaper/current";
import { Scene } from "./scene";
import { selection, type Overview } from "./selection";

const catalog = feed<Overview | null>("settings.themes");
const UNDO_TIME = 12000;

export const themeFromWallpaper = (path: string) =>
  edit(t("settings-themes-from-wallpaper"), wallpaperName(path), (name) =>
    run("fromWallpaper", { path, name }, () => notify({ title: t("settings-themes-added", { name }), icon: "check" })),
  );

export function Themes() {
  const [pending, setPending] = createSignal("");
  const { preview } = computer();
  const busy = () => !!pending();
  const selected = createMemo(() => {
    const state = catalog();
    return state ? selection(state) : null;
  });
  const perform = <T,>(op: string, data?: unknown, done?: (value: T) => void) => {
    if (busy() || preview) return;
    setPending(op);
    run<T>(op, data, done, () => setPending(""));
  };
  const apply = ({ id, name }: Theme) =>
    perform<Snapshot>("apply", id, (snapshot) =>
      notify({
        title: t("settings-themes-applied", { name }),
        timeout: UNDO_TIME,
        actions: [{ label: t("settings-themes-undo"), run: () => perform("restore", snapshot) }],
      }),
    );
  const save = () => edit(t("settings-themes-save-as"), "", (name) => perform("save", name));
  const load = (path: string | null = null) =>
    perform<string | null>("import", path, (id) => {
      const added = catalog()?.library.themes.find((theme) => theme.id === id);
      if (added) notify({ title: t("settings-themes-added", { name: added.name }), icon: "check" });
    });
  const menu = ({ id, name, user }: Theme): MenuItem[][] => [
    [
      ...(user
        ? [
            {
              label: t("settings-themes-rename"),
              icon: "pencil",
              run: () => edit(t("settings-themes-rename"), name, (name) => perform("rename", { id, name })),
            },
          ]
        : []),
      { label: t("settings-themes-duplicate"), icon: "copy", run: () => perform("duplicate", id) },
      {
        label: t("settings-themes-export"),
        icon: "upload",
        run: () =>
          perform<boolean>("export", id, (exported) => {
            if (exported) notify({ title: t("settings-themes-exported", { name }), icon: "check" });
          }),
      },
    ],
    user
      ? [
          {
            label: t("settings-themes-delete"),
            icon: "trash-2",
            destructive: true,
            run: () =>
              confirm({
                title: t("settings-themes-delete-title", { name }),
                detail: t("settings-themes-delete-description"),
                action: t("settings-themes-delete"),
                op: "delete",
                data: id,
              }),
          },
        ]
      : [],
  ];
  createEffect(() => {
    const file = themeFiles()[0];
    if (!file || busy() || dialogOpen() || !allowedPath("appearance/themes")) return;
    const name = file
      .split("/")
      .at(-1)!
      .replace(/\.luft-theme$/i, "");
    openDialog((close) => {
      const dismiss = () => {
        setThemeFiles((queue) => queue.slice(1));
        close();
      };
      return (
        <ConfirmDialog
          title={t("settings-themes-install-title", { name })}
          detail={t("settings-themes-install-description")}
          action={t("settings-themes-install")}
          destructive={false}
          disabled={preview}
          onConfirm={() => {
            load(file);
            dismiss();
          }}
          onClose={dismiss}
        />
      );
    });
  });
  const actions = (
    <view class="items-center gap-2">
      {() =>
        currentWallpaper() &&
        allowedPath("appearance/wallpaper") && (
          <IconButton
            icon="image"
            label={t("settings-themes-from-wallpaper")}
            disabled={busy}
            onClick={() => themeFromWallpaper(currentWallpaper()!)}
          />
        )
      }
      <Button label={t("settings-themes-import")} busy={() => pending() === "import"} disabled={busy} onClick={() => load()} />
      <Button label={t("settings-themes-save-as")} busy={() => pending() === "save"} disabled={busy} onClick={save} />
    </view>
  );
  return (
    <Sections>
      {() => {
        const theme = selected()?.changed;
        return (
          theme &&
          !preview && (
            <Group>
              <Row label={t("settings-themes-changed", { name: theme.name })}>
                {theme.user && (
                  <Button
                    label={t("settings-themes-update")}
                    busy={() => pending() === "update"}
                    disabled={busy}
                    onClick={() => perform("update", theme.id)}
                  />
                )}
              </Row>
            </Group>
          )
        );
      }}
      <Section action={!preview && actions}>
        {() => {
          const data = catalog();
          if (data === undefined) return <Loading label={t("settings-page-themes")} />;
          if (!data) return <view class="text-body text-muted px-4">{t("settings-change-failed")}</view>;
          return (
            <Tiles columns={4} narrowest={170}>
              {data.library.themes.map((theme) => (
                <OptionTile
                  framed
                  label={theme.name}
                  selected={() => selected()?.selected?.id === theme.id}
                  disabled={preview}
                  onClick={() => apply(theme)}
                  action={
                    !preview && (
                      <MenuButton
                        icon="ellipsis"
                        label={t("settings-themes-more", { name: theme.name })}
                        groups={() => menu(theme).filter((group) => group.length)}
                      />
                    )
                  }
                >
                  <Scene theme={theme} />
                </OptionTile>
              ))}
            </Tiles>
          );
        }}
      </Section>
    </Sections>
  );
}
