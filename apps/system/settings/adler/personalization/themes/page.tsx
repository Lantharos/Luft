import { createEffect, createMemo, createTask } from "@lantharos/adler";
import {
  Button,
  ConfirmDialog,
  dialogOpen,
  Group,
  IconButton,
  Loading,
  MenuButton,
  type MenuGroups,
  notify,
  openDialog,
  OptionTile,
  Row,
  Section,
  Sections,
  t,
  Tiles,
} from "@lantharos/kontur";
import {
  applyTheme,
  computer,
  deleteTheme,
  duplicateTheme,
  exportTheme,
  importTheme,
  makeTheme,
  renameTheme,
  restoreLook,
  saveTheme,
  themes,
  updateTheme,
  type Theme,
} from "../../commands";
import { confirm, edit } from "../../shared/dialogs";
import { setThemeFiles, themeFiles } from "../../shell/launch";
import { allowedPath } from "../../shell/visibility";
import { currentWallpaper, wallpaperName } from "../wallpaper/current";
import { Scene } from "./scene";
import { selection } from "./selection";

const UNDO_TIME = 12000;

export const themeFromWallpaper = (path: string) =>
  edit(t("settings-themes-from-wallpaper"), wallpaperName(path), async (name) => {
    await makeTheme(path, name);
    notify({ title: t("settings-themes-added", { name }), icon: "check" });
  });

export function Themes() {
  const { preview } = computer();
  const selected = createMemo(() => {
    const all = themes();
    return all ? selection(all) : null;
  });
  const applying = createTask(async ({ id, name }: Theme) => {
    const look = await applyTheme(id);
    notify({
      title: t("settings-themes-applied", { name }),
      timeout: UNDO_TIME,
      actions: [{ label: t("settings-themes-undo"), onClick: () => void restoreLook(look) }],
    });
  });
  const importing = createTask(async (file?: string) => {
    const name = await importTheme(file);
    if (name) notify({ title: t("settings-themes-added", { name }), icon: "check" });
  });
  const updating = createTask(updateTheme);
  const exporting = createTask(async ({ id, name }: Theme) => {
    if (await exportTheme(id, name)) notify({ title: t("settings-themes-exported", { name }), icon: "check" });
  });
  const busy = () => [applying, importing, updating, exporting].some((task) => task.busy());
  const save = () => edit(t("settings-themes-save-as"), "", saveTheme);
  const menu = (theme: Theme): MenuGroups => {
    const { id, name, user } = theme;
    return [
      [
        user && {
          label: t("settings-themes-rename"),
          icon: "pencil",
          onClick: () => edit(t("settings-themes-rename"), name, (next) => renameTheme(id, next)),
        },
        { label: t("settings-themes-duplicate"), icon: "copy", onClick: () => void duplicateTheme(id) },
        {
          label: t("settings-themes-export"),
          icon: "upload",
          disabled: busy(),
          onClick: () => void exporting.run(theme),
        },
      ],
      user
        ? [
            {
              label: t("settings-themes-delete"),
              icon: "trash-2",
              destructive: true,
              onClick: () =>
                confirm({
                  title: t("settings-themes-delete-title", { name }),
                  detail: t("settings-themes-delete-description"),
                  confirm: t("settings-themes-delete"),
                  onConfirm: () => deleteTheme(id),
                }),
            },
          ]
        : [],
    ];
  };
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
          confirm={t("settings-themes-install")}
          destructive={false}
          disabled={preview}
          onConfirm={() => importing.run(file)}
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
      <Button
        label={t("settings-themes-import")}
        busy={importing.busy}
        disabled={busy}
        onClick={() => void importing.run()}
      />
      <Button label={t("settings-themes-save-as")} disabled={busy} onClick={save} />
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
                    busy={updating.busy}
                    disabled={busy}
                    onClick={() => void updating.run(theme.id)}
                  />
                )}
              </Row>
            </Group>
          )
        );
      }}
      <Section action={!preview && actions}>
        {() => {
          const all = themes();
          if (all === undefined) return <Loading label={t("settings-page-themes")} />;
          if (!all) return <view class="text-body text-muted px-4">{t("settings-change-failed")}</view>;
          return (
            <Tiles columns={4} narrowest={170}>
              {all.themes.map((theme) => (
                <OptionTile
                  framed
                  label={theme.name}
                  selected={() => selected()?.selected?.id === theme.id}
                  disabled={preview}
                  onClick={() => {
                    if (!busy()) void applying.run(theme);
                  }}
                  action={
                    !preview && (
                      <MenuButton
                        icon="ellipsis"
                        label={t("settings-themes-more", { name: theme.name })}
                        groups={() => menu(theme)}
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
