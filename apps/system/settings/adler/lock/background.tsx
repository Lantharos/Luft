import { createEffect, createMemo, onCleanup, post } from "@lantharos/adler";
import { colors, Group, Icon, OptionTile, Section, Spinner, t, Tiles } from "@luft/kontur";
import { createTask } from "../shared/bridge";
import { change, options, read } from "../shared/controls";
import { computer } from "../shared/system";
import { materials } from "./options";
import { picture } from "./preview";

interface Choice {
  uri: string;
  shown: string;
}

const sources = [
  ["desktop", "settings-lock-wallpaper", "monitor"],
  ["picture", "settings-lock-photo", "image"],
  ["folder", "settings-lock-folder", "folder"],
] as const;

const source = () => {
  const path = read<string>("luft.lock-screen-picture");
  if (!path) return "desktop";
  return path.endsWith("/") ? "folder" : "picture";
};

const use = ({ uri, shown }: Choice) =>
  change({ "luft.lock-screen-picture-shown": shown, "luft.lock-screen-picture": uri });

function Sources() {
  const tasks = sources.map(([kind, title, icon]) => ({ kind, title, icon, ...createTask() }));
  const busy = () => tasks.some((task) => task.busy());
  return (
    <Tiles columns={3} narrowest={130}>
      {tasks.map(({ kind, title, icon, start, ...task }) => {
        const selected = () => source() === kind;
        return (
          <OptionTile
            label={t(title)}
            selected={selected}
            disabled={() => busy() || (kind !== "desktop" && computer().preview)}
            onClick={() => {
              if (kind === "desktop") use({ uri: "", shown: "" });
              else start<Choice | null>("picture", { kind }, (choice) => choice && use(choice));
            }}
          >
            {() =>
              task.busy() ? (
                <Spinner size={24} />
              ) : (
                <Icon name={icon} size={26} color={selected() ? colors.accent : colors.muted} />
              )
            }
          </OptionTile>
        );
      })}
    </Tiles>
  );
}

const named = (material: string) =>
  t((["luca", "maris", "rina"].includes(material) ? "settings-appearance-glass-" : "settings-lock-") + material);

export function Background() {
  const path = createMemo(picture);
  const dark = createMemo(() => read("interface.color-scheme") === "prefer-dark");
  createEffect(() => post("settings.lock.samples", path() ? { picture: path(), dark: dark() } : null));
  onCleanup(() => post("settings.lock.samples", null));
  const material = () => read<string>("luft.lock-screen-material");
  return (
    <>
      <Sources />
      <Section title={t("settings-lock-material")}>
        <Tiles columns={3} narrowest={130}>
          {materials.map((id) => (
            <OptionTile
              framed
              label={named(id)}
              selected={() => material() === id}
              onClick={() => change({ "luft.lock-screen-material": id })}
            >
              <image class="w-full h-16 rounded-small" src={"frame:settings.lock." + id} fit="cover" />
            </OptionTile>
          ))}
        </Tiles>
      </Section>
      {() =>
        material() !== "clear" && (
          <Group>
            {options("luft.lock-screen-transition", "settings-lock-transition", [
              ["fade", "settings-lock-fade"],
              ["slide", "settings-lock-slide"],
            ])}
          </Group>
        )
      }
    </>
  );
}
