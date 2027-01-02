import { createSignal } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import {
  Button,
  colors,
  Icon,
  IconButton,
  Loading,
  OptionTile,
  PictureTile,
  Section,
  Sections,
  t,
  Tiles,
} from "@lantharos/kontur";
import { run } from "../../../shared/bridge";
import { change, read, toggleTile } from "../../../shared/controls";
import { confirm } from "../../../shared/dialogs";
import type { Navigation } from "../../../pages";
import { computer } from "../../../shared/system";
import type { CursorTheme } from "../types";
import { CURSOR_SIZES } from "./sizes";

export const cursorThemes = feed<CursorTheme[] | null>("settings.cursors");
export const cursorTheme = () => read<string>("interface.cursor-theme");
export const useCursors = (name: string) => change({ "interface.cursor-theme": name });

function Theme({ theme }: { theme: CursorTheme }) {
  const [picture, show] = createSignal("");
  const { preview } = computer();
  if (!preview) run<string>("preview", { path: theme.path }, show, undefined, () => {});
  const remove = () =>
    confirm({
      title: t("settings-cursors-remove-title", { theme: theme.title }),
      detail: t("settings-cursors-remove-description"),
      confirm: t("settings-cursors-remove"),
      op: "remove",
      data: theme.name,
    });
  return (
    <OptionTile
      label={theme.title}
      selected={() => cursorTheme() === theme.name}
      onClick={() => useCursors(theme.name)}
      action={
        theme.removable &&
        !preview && (
          <IconButton
            icon="trash-2"
            size={16}
            label={t("settings-cursors-remove-theme", { theme: theme.title })}
            onClick={remove}
          />
        )
      }
    >
      {() =>
        picture() ? (
          <image class="w-full h-10" fit="contain" src={picture()} />
        ) : (
          <Icon name="mouse-pointer-2" size={28} />
        )
      }
    </OptionTile>
  );
}

export function Cursors({ open, visible }: Navigation) {
  return (
    <Sections>
      <PictureTile
        label={t("settings-cursors-size")}
        value={() => read<number>("interface.cursor-size")}
        options={CURSOR_SIZES.map(([size, id]) => [size, t("settings-cursors-size-" + id)] as const)}
        onChange={(size) => change({ "interface.cursor-size": size })}
        picture={(size, selected) => (
          <view class="h-[50px] items-center">
            <Icon
              name="mouse-pointer-2"
              size={Math.round(10 + size * 0.42)}
              color={() => (selected() ? colors.accent : colors.text)}
            />
          </view>
        )}
      />
      <Section
        title={t("settings-cursors-theme")}
        action={
          !computer().preview && (
            <view class="items-center gap-2">
              <IconButton
                icon="folder-open"
                label={t("settings-cursors-folder")}
                onClick={() => run("folder", { token: null })}
              />
              {visible("cursorStore") && (
                <Button label={t("settings-cursors-get-more")} onClick={() => open("cursorStore")} />
              )}
            </view>
          )
        }
      >
        {() => {
          const themes = cursorThemes();
          if (themes === undefined) return <Loading label={t("settings-cursors-theme")} />;
          if (!themes) return <view class="text-body text-muted px-4">{t("settings-cursors-load-failed")}</view>;
          return (
            <Tiles columns={3} narrowest={170}>
              {themes.map((theme) => (
                <Theme theme={theme} />
              ))}
            </Tiles>
          );
        }}
      </Section>
      <Tiles>
        {toggleTile("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer", "mouse-pointer-2")}
        {toggleTile("interface.locate-pointer", "settings-accessibility-locate-pointer", "find-location")}
      </Tiles>
    </Sections>
  );
}
