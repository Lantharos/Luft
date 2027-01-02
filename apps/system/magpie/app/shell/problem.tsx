import { createResource, createSignal, type Child } from "@lantharos/adler";
import { AppIcon, Button, colors, Icon, Menu, notifyError, t } from "@lantharos/kontur";
import { otherApps, openWith, showInFolder, type App, type Item } from "../commands.ts";

function Apps({ path, apps }: { path: string; apps: App[] }) {
  const [open, show] = createSignal(false);
  return (
    <view>
      <Button label={t("magpie-open-with")} primary onClick={() => show(!open())} />
      {() =>
        open() && (
          <Menu
            side="top"
            align="center"
            gap={6}
            onClose={() => show(false)}
            groups={[apps.map((app) => appItem(app, path))]}
          />
        )
      }
    </view>
  );
}

/** A line of a menu that opens a file in another app. */
export const appItem = (app: App, path: string) => ({
  label: app.name,
  leading: () => <AppIcon src={app.icon} size={18} />,
  onClick: () => void openWith(path, app.id).catch(notifyError),
});

/** Says that a file can't be shown here, and where else it could be. */
export function Problem({ item, title, detail }: { item: Item; title: string; detail?: string }): Child {
  const apps = createResource(() => item.path, otherApps);
  return (
    <view class="absolute inset-0 flex-col items-center justify-center gap-4 p-8">
      <Icon name="triangle-alert" size={34} color={colors.muted} />
      <view class="flex-col items-center gap-1.5" style={{ maxWidth: 420 }}>
        <view class="text-label font-medium text-center">{title}</view>
        {detail && <view class="text-body text-muted text-center">{detail}</view>}
      </view>
      <view class="gap-2">
        {() => !!apps()?.length && <Apps path={item.path} apps={apps()!} />}
        <Button label={t("magpie-show-in-folder")} onClick={() => showInFolder(item.path).catch(notifyError)} />
      </view>
    </view>
  );
}
