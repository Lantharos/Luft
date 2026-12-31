import { after, createEffect, createSignal, displaysOn, onCleanup, type Accessor } from "@lantharos/adler";
import { Icon, t } from "@luft/kontur";
import type { Collection, Item } from "../catalog.ts";
import { path } from "../store/pictures.ts";

const sky = "#192e47";
const features = [
  { id: "com.lantharos.Strays", color: sky, copy: "feature-strays" },
  { id: "com.lantharos.magpie", color: "#433758", copy: "feature-magpie" },
  { id: "com.lantharos.easel", color: "#414573", copy: "feature-easel" },
];

const pets = [
  { name: "tuft", still: 2, row: 1, frames: 4 },
  { name: "pip", still: 2, row: 2, frames: 2 },
  { name: "dollop", still: 0, row: 3, frames: 2 },
];

function Strays({ data, preview, stop }: { data: Collection; preview: Accessor<boolean>; stop: () => void }) {
  const [step, advance] = createSignal(0);
  createEffect(() => {
    if (!preview() || !displaysOn()) return advance(0);
    let cancel: () => void;
    let tick = 0;
    function move() {
      if (tick === 32) return stop();
      advance(tick++);
      cancel = after(180, move);
    }
    move();
    onCleanup(() => cancel());
  });
  return (
    <view class="grow h-full items-center justify-center overflow-hidden">
      <image class="absolute inset-0 size-full" src={path(`${data.backgrounds}/Landscapes/Inversion.jpg`)} />
      <view class="absolute rounded-full" style={{ inset: [-151, null, -151, -528], width: 560, background: sky }} />
      <view class="flex-col items-center ml-7">
        <view class="flex-row gap-2 h-[72px] items-end">
          {pets.map(({ name, still, row, frames }) => (
            <view class="w-[68px] h-[69px] overflow-hidden">
              <image
                class="absolute left-0 top-0 w-[288px] h-[504px]"
                src={path(`${data.packs}/${name}/sheet.png`)}
                pixelated
                style={() => ({
                  x: -2 - 72 * (step() % frames),
                  y: -3 - 72 * (preview() ? row : still),
                  settle: "follow",
                })}
              />
            </view>
          ))}
        </view>
        <view class="flex-row w-[244px] h-[53px] items-center justify-evenly bg-[#122137]/75 rounded-group">
          <Icon name="view-grid" size={22} color="#ffffff" />
          {data.dock.map((icon) => (
            <image class="size-[34px]" src={path(icon)} fit="contain" />
          ))}
        </view>
      </view>
    </view>
  );
}

function Photographs({ folder }: { folder: string }) {
  const photos = [
    { src: "Concrete/Prow", rotate: 11, x: 50, y: -17 },
    { src: "Landscapes/Inversion", rotate: -10, x: -48, y: 4 },
    { src: "Landscapes/Dusk", rotate: 3, x: 0, y: 18 },
  ];
  return (
    <view class="grow h-full items-center justify-center">
      {photos.map(({ src, ...position }) => (
        <view
          class="absolute w-[230px] h-[158px] rounded-row"
          style={{ ...position, boxShadow: { y: 9, blur: 20, color: "#00000055" } }}
        >
          <image class="size-full rounded-row" src={path(`${folder}/${src}.jpg`)} />
        </view>
      ))}
    </view>
  );
}

interface SpotlightProps {
  data: Collection;
  selected: Accessor<number>;
  select: (index: number) => void;
  show: (item: Item) => void;
}

export function Spotlight({ data, selected, select, show }: SpotlightProps) {
  const available = features.flatMap((feature) => {
    const item = data.items.find((item) => item.id === feature.id);
    return item ? [{ ...feature, item }] : [];
  });
  const [playing, setPlaying] = createSignal(false);
  return () => {
    const feature = available[selected()];
    if (!feature) return null;
    const { item, color, copy } = feature;
    const strays = item.id === "com.lantharos.Strays";
    const action = () => (strays ? t(playing() ? "discover-stop" : "discover-play") : t("discover-show"));
    return (
      <view class="h-[258px] flex-row items-center rounded-group overflow-hidden" style={{ background: color }}>
        <view class="flex-col w-[310px] justify-center items-start pl-[30px] pr-3 pb-3">
          <image class="size-[51px]" src={path(item.icon)} fit="contain" />
          <view class="text-white text-page font-semibold mt-2 mb-1">{item.name}</view>
          <view class="text-white/90 text-label">{t(copy)}</view>
          <view class="flex-row gap-3 items-center mt-5">
            <view
              class="bg-white hover:bg-[#e5eafa] rounded-full px-5 h-9 justify-center items-center"
              onClick={() => (strays ? setPlaying((value) => !value) : show(item))}
              accessibility={() => ({ role: "button", label: action() })}
            >
              <view class="text-[#2c2835] text-body font-semibold">{action}</view>
            </view>
            {strays && (
              <view
                class="flex-row items-center px-2 gap-1 h-9 rounded-row hover:bg-white/10"
                accessibility={{ role: "button", label: t("app-details") }}
                onClick={() => show(item)}
              >
                <view class="text-white text-body font-medium">{t("app-details")}</view>
                <Icon name="go-next" size={15} color="#ffffff" />
              </view>
            )}
          </view>
        </view>
        {strays ? (
          <Strays data={data} preview={playing} stop={() => setPlaying(false)} />
        ) : item.id === "com.lantharos.magpie" ? (
          <Photographs folder={data.backgrounds} />
        ) : (
          <view class="grow h-full items-center justify-center">
            <image class="w-full h-[206px] rounded-row -rotate-3" fit="contain" src={path(item.screenshots![0]!)} />
          </view>
        )}
        <view class="absolute bottom-1 left-[212px] flex-row">
          {available.map(({ item }, index) => (
            <view
              class="size-6 items-center justify-center"
              accessibility={{ role: "button", label: item.name }}
              onClick={() => {
                setPlaying(false);
                select(index);
              }}
            >
              <view
                class="h-[6px] rounded-full"
                style={{
                  width: index === selected() ? 15 : 6,
                  background: index === selected() ? "#ffffff" : "#ffffff70",
                }}
              />
            </view>
          ))}
        </view>
      </view>
    );
  };
}
