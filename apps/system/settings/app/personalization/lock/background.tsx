import { createEffect, createMemo, onCleanup, createSignal, createTask } from "@lantharos/adler";
import { colors, Icon, OptionTile, Section, Spinner, t, Tiles } from "@lantharos/kontur";
import { computer, drawLockMaterials, pickLockFolder, pickLockPicture, type ChosenPicture } from "../../commands";
import { optionsTile } from "../../shared/controls";
import { change, read } from "../../shared/settings";
import { materials } from "./options";
import { picture } from "./preview";

type Source = (typeof sources)[number][0];

const sources = [
  ["desktop", "settings-lock-wallpaper", "monitor"],
  ["picture", "settings-lock-photo", "image"],
  ["folder", "settings-lock-folder", "folder"],
] as const;

const source = (): Source => {
  const path = read("luft.lock-screen-picture");
  if (!path) return "desktop";
  return path.endsWith("/") ? "folder" : "picture";
};

const show = ({ uri, shown }: ChosenPicture) =>
  change({ "luft.lock-screen-picture-shown": shown, "luft.lock-screen-picture": uri });

function Sources() {
  const [picking, pick] = createSignal<Source | null>(null);
  const { busy, run } = createTask(async (kind: Source) => {
    pick(kind);
    const picked = await (kind === "folder" ? pickLockFolder() : pickLockPicture());
    if (picked) show(picked);
  });
  return (
    <Tiles columns={3} narrowest={130}>
      {sources.map(([kind, title, icon]) => {
        const selected = () => source() === kind;
        return (
          <OptionTile
            label={t(title)}
            selected={selected}
            disabled={() => busy() || (kind !== "desktop" && computer().preview)}
            onClick={() => {
              if (kind === "desktop") show({ uri: "", shown: "" });
              else void run(kind);
            }}
          >
            {() =>
              busy() && picking() === kind ? (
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

const named = (material: (typeof materials)[number]) =>
  material === "luca" || material === "maris" || material === "rina"
    ? t(`settings-appearance-glass-${material}`)
    : t(`settings-lock-${material}`);

export function Background() {
  const path = createMemo(picture);
  const dark = createMemo(() => read("interface.color-scheme") === "prefer-dark");
  createEffect(() => void drawLockMaterials(path(), dark()));
  onCleanup(() => void drawLockMaterials(null, false));
  const material = () => read("luft.lock-screen-material");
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
              <image class="w-full h-16 rounded-small" src={"frame:lock-screen-" + id} fit="cover" />
            </OptionTile>
          ))}
        </Tiles>
      </Section>
      {() =>
        material() !== "clear" &&
        optionsTile("luft.lock-screen-transition", "settings-lock-transition", "lock-open", [
          ["fade", "settings-lock-fade"],
          ["slide", "settings-lock-slide"],
        ])
      }
    </>
  );
}
