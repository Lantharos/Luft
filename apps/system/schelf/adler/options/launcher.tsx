import { chooseFile, createSignal, type Child } from "@lantharos/adler";
import { app } from "@lantharos/adler/shell";
import { AppIcon, Button, colors, Icon, NavTile, openDialog, t, TextField, Tiles } from "@lantharos/kontur";
import {
  launcherOptions,
  preview,
  renameLauncher,
  resetLauncherIcons,
  setLauncherIcon,
  type Launcher,
} from "../commands.ts";
import { entryName } from "../store/data.ts";
import { createOptions, OptionsDialog, type Options } from "./options.tsx";

const PICTURE = 64;

/** The name and pictures an app goes by on this computer. */
export const openLauncher = (desktop: string) =>
  openDialog((close) => {
    const options = createOptions(() => launcherOptions(desktop));
    return (
      <OptionsDialog title={t("app-name-and-icon")} size="medium" options={options} close={close}>
        {(launcher) => () => <Customize desktop={desktop} launcher={launcher()} change={options.change} />}
      </OptionsDialog>
    );
  });

interface CustomizeProps {
  desktop: string;
  launcher: Launcher;
  change: Options<Launcher>["change"];
}

function Customize({ desktop, launcher, change }: CustomizeProps) {
  const { own, custom, icon, symbolic } = launcher;
  const [name, rename] = createSignal(custom ?? "");
  const apply = () => {
    if (!preview()) void change(() => renameLauncher(desktop, name().trim()));
  };
  const choose = async (single: boolean, title: string) => {
    const filters: Record<string, string[]> = single ? { SVG: ["svg"] } : { "PNG, SVG": ["svg", "png"] };
    const picture = await chooseFile({ title, filters });
    return picture === null ? null : setLauncherIcon(desktop, single, picture);
  };
  const choice = (single: boolean, title: string, picture: Child) => (
    <NavTile
      label={title}
      picture={picture}
      disabled={preview}
      onClick={() => void change(() => choose(single, title))}
    />
  );
  return (
    <view class="flex-col gap-4">
      <Tiles narrowest={180}>
        {[
          choice(false, t("app-icon"), <AppIcon src={() => app(entryName(desktop)).icon} size={PICTURE} />),
          choice(
            true,
            t("app-symbolic-icon"),
            symbolic ? (
              <image style={{ width: PICTURE, height: PICTURE }} src={symbolic} tint={colors.text} fit="contain" />
            ) : (
              <Icon name="wand-sparkles" size={40} color={colors.muted} />
            ),
          ),
        ]}
      </Tiles>
      <view class="items-center gap-2">
        <view class="grow min-w-0">
          <TextField value={name} onChange={rename} onSubmit={apply} label={t("app-name")} placeholder={own} />
        </view>
        <Button
          label={t("app-rename-confirm")}
          disabled={() => preview() || name().trim() === (custom ?? "")}
          onClick={apply}
        />
      </view>
      {(icon || symbolic) && (
        <view class="justify-end">
          <Button
            label={t("app-icon-reset-title")}
            disabled={preview}
            onClick={() => void change(() => resetLauncherIcons(desktop))}
          />
        </view>
      )}
    </view>
  );
}
