import { app, apps } from "@lantharos/adler/shell";
import { Button, Group, IconButton, percentPoints, Row, Section, SliderTile, t, Tiles } from "@lantharos/kontur";
import { toggleTile } from "../../shared/controls";
import { change, read } from "../../shared/settings";
import { appLeading, chooseApp } from "../../system/apps/choose";

const ids = () => read("luft.see-through-apps");
const save = (ids: string[]) => change({ "luft.see-through-apps": ids });

function add() {
  const others = apps()
    .filter(({ id, launchable }) => launchable && !ids().includes(id + ".desktop"))
    .map(({ id, name }) => [id + ".desktop", name] as const)
    .sort(([, a], [, b]) => a.localeCompare(b));
  chooseApp(t("settings-see-through-add-title"), others, null, (id) => save([...ids(), id]));
}

/** Apps whose windows let the wallpaper show through. */
export function SeeThrough() {
  return (
    <Section
      title={t("settings-see-through")}
      action={<Button icon="plus" label={t("settings-see-through-add")} onClick={add} />}
    >
      {() =>
        ids().length === 0 ? (
          <view class="text-body text-muted px-4">{t("settings-see-through-description")}</view>
        ) : (
          <view class="flex-col gap-2">
            <Group>
              {ids().map((id) => {
                const name = app(id).name || id;
                return (
                  <Row label={name} leading={appLeading(id, 28)}>
                    <IconButton
                      icon="x"
                      size={16}
                      label={t("settings-see-through-remove", { app: name })}
                      onClick={() => save(ids().filter((other) => other !== id))}
                    />
                  </Row>
                );
              })}
            </Group>
            <Tiles>
              <SliderTile
                label={t("settings-see-through-amount")}
                value={() => Math.round((1 - read("luft.see-through-opacity")) * 100)}
                onChange={(amount) => change({ "luft.see-through-opacity": (100 - amount) / 100 })}
                min={5}
                max={80}
                step={1}
                format={percentPoints}
              />
              {toggleTile("luft.see-through-keep-text", "settings-see-through-text", "type")}
            </Tiles>
          </view>
        )
      }
    </Section>
  );
}
