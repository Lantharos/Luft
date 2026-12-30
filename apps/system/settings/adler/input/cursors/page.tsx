import { createSignal, feed } from "@lantharos/adler";
import {
  Button,
  Group,
  Icon,
  IconButton,
  Loading,
  OptionTile,
  Section,
  Sections,
  t,
  Tiles,
} from "@luft/kontur";
import { run } from "../../shared/bridge";
import { change, read, toggle } from "../../shared/controls";
import { confirm } from "../../shared/dialogs";
import type { Navigation } from "../../pages";
import { computer } from "../../shared/system";
import type { CursorTheme } from "../../shared/types";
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
      action: t("settings-cursors-remove"),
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
      <Section title={t("settings-cursors-size")}>
        <Tiles columns={5} narrowest={100}>
          {CURSOR_SIZES.map(([size, id]) => (
            <OptionTile
              label={t("settings-cursors-size-" + id)}
              selected={() => read("interface.cursor-size") === size}
              onClick={() => change({ "interface.cursor-size": size })}
            >
              <Icon name="mouse-pointer-2" size={Math.round(12 + size * 0.3)} />
            </OptionTile>
          ))}
        </Tiles>
      </Section>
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
      <Group>
        {toggle("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer")}
        {toggle("interface.locate-pointer", "settings-accessibility-locate-pointer")}
      </Group>
    </Sections>
  );
}
