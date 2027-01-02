import { createMemo, createSignal } from "@lantharos/adler";
import { AppIcon, Empty, Group, Loading, Row, SearchField, Select, t } from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { computer } from "../../shared/system";
import type { AppSound } from "./types";

const sounds = [
  ["automatic", "settings-sound-app-automatic"],
  ["luft", "settings-sound-app-luft"],
  ["app", "settings-sound-app-own"],
  ["none", "settings-sound-app-none"],
] as const;

function AppRow({ item }: { item: AppSound }) {
  const { app } = item;
  const [current, set] = createSignal(item.sound);
  const [problem, fail] = createSignal("");
  const choose = (sound: string) => {
    fail("");
    run(
      "set",
      { desktop: app.id, sound },
      () => {
        item.sound = sound;
        set(sound);
      },
      undefined,
      fail,
    );
  };
  return (
    <Row label={app.name} leading={<AppIcon src={() => app.icon} size={28} />} problem={problem}>
      <Select
        label={app.name}
        value={current}
        options={sounds.map(([id, label]) => [id as string, t(label)] as const)}
        onChange={choose}
      />
    </Row>
  );
}

export function NotificationSounds() {
  const [query, search] = createSignal("");
  const [items, setItems] = createSignal<AppSound[] | null>(null);
  const [problem, fail] = createSignal("");
  if (!computer().preview) run<AppSound[]>("list", undefined, setItems, undefined, fail);
  const matches = createMemo(() => {
    const term = query().trim().toLocaleLowerCase();
    return items()?.filter(({ app }) => (app.name + " " + app.id).toLocaleLowerCase().includes(term));
  });
  return (
    <view class="flex-col gap-4">
      <SearchField label={t("settings-apps-search")} value={query} onChange={search} />
      {() => {
        const shown = matches();
        if (problem()) return <Empty icon="triangle-alert" title={problem()} />;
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
