import { createMemo, createSignal, createTask, createResource } from "@lantharos/adler";
import { AppIcon, Empty, Group, Loading, Row, SearchField, Select, t } from "@lantharos/kontur";
import { computer, listAppSounds, setAppSound, type AppSound } from "../../commands";

const sounds = [
  ["automatic", "settings-sound-app-automatic"],
  ["luft", "settings-sound-app-luft"],
  ["app", "settings-sound-app-own"],
  ["none", "settings-sound-app-none"],
] as const;

function AppRow({ item }: { item: AppSound }) {
  const { app } = item;
  const [current, set] = createSignal(item.sound);
  const choosing = createTask(async (sound: string) => {
    await setAppSound(app.id, sound);
    set(sound);
  });
  const { error } = choosing;
  return (
    <Row label={app.name} leading={<AppIcon src={() => app.icon} size={28} />} problem={() => error()?.message}>
      <Select
        label={app.name}
        value={current}
        options={sounds.map(([id, label]) => [id as string, t(label)] as const)}
        onChange={(sound) => void choosing.run(sound)}
      />
    </Row>
  );
}

export function NotificationSounds() {
  const [query, search] = createSignal("");
  const items = createResource(() => !computer().preview, listAppSounds);
  const { error } = items;
  const matches = createMemo(() => {
    const term = query().trim().toLocaleLowerCase();
    return items()?.filter(({ app }) => (app.name + " " + app.id).toLocaleLowerCase().includes(term));
  });
  return (
    <view class="flex-col gap-4">
      <SearchField label={t("settings-apps-search")} value={query} onChange={search} />
      {() => {
        const shown = matches();
        if (error()) return <Empty icon="triangle-alert" title={error()!.message} />;
        if (!shown) return !computer().preview && <Loading label={t("settings-sound-notification-apps")} />;
        if (!shown.length) return <Empty icon="search" title={t("settings-apps-no-match")} />;
        return (
          <Group>
            {shown.map((item) => (
              <AppRow item={item} />
            ))}
          </Group>
        );
      }}
    </view>
  );
}
