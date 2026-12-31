import { createMemo, createSignal, onKey, scheme, type Accessor } from "@lantharos/adler";
import { colors, DialogSurface, Icon, IconButton, openDialog, Spinner, Strip, t } from "@luft/kontur";
import { picture } from "../store/pictures.ts";

const TALL = 400;
const TALLEST = 520;
/** The shape a screenshot is taken to have until it’s here. */
const USUAL = 1.6;
const EDGE = 20;

/** The largest a picture gets in a space without being cropped. */
function within([wide, tall]: [number, number], [width, height]: [number, number]) {
  const scale = Math.min(width / wide, height / tall);
  return { width: Math.round(wide * scale), height: Math.round(tall * scale) };
}

function Viewer({ images, first, close }: { images: string[]; first: number; close: () => void }) {
  const [index, select] = createSignal(first);
  const [room, measure] = createSignal<[width: number, height: number]>([0, 0]);
  const step = (by: number) => select((at) => (at + by + images.length) % images.length);
  onKey(({ key }) => {
    if (key === "Left") step(-1);
    if (key === "Right") step(1);
  });
  const arrow = (by: 1 | -1) =>
    images.length > 1 && (
      <IconButton
        icon={by > 0 ? "go-next" : "go-previous"}
        label={t(by > 0 ? "screenshots-next" : "screenshots-previous")}
        onClick={() => step(by)}
      />
    );
  return (
    <DialogSurface title={t("screenshots-one")} width={1120} height={740} onClose={close}>
      <view class="items-center shrink-0 h-[60px] pl-5 pr-3">
        <view class="grow min-w-0 truncate text-label font-semibold">
          {() => t("screenshots-numbered", { number: index() + 1 })}
        </view>
        <IconButton icon="x" size={16} label={t("ui-dialog-close")} onClick={close} />
      </view>
      <view class="grow items-center gap-2 min-h-0 px-3 pb-5">
        {arrow(-1)}
        <view
          class="grow min-w-0 h-full items-center justify-center"
          onLayout={(width, height) => measure([width, height])}
        >
          {() => {
            const shot = picture(images[index()]!)();
            return shot ? (
              <image
                class="shrink-0 rounded-row"
                style={() => within(shot.size ?? [USUAL, 1], room())}
                src={shot.path}
                fit="cover"
                accessibility={{ role: "image", label: t("screenshots-numbered", { number: index() + 1 }) }}
              />
            ) : (
              <Spinner />
            );
          }}
        </view>
        {arrow(1)}
      </view>
    </DialogSurface>
  );
}

function Shot({ url, height }: { url: string; height: Accessor<number> }) {
  const shot = picture(url);
  const shape = createMemo(() => {
    const size = shot()?.size;
    return size ? size[0] / size[1] : USUAL;
  });
  return (
    <view
      class="items-center justify-center rounded-group overflow-hidden bg-raised"
      style={() => ({ height: height(), width: Math.round(height() * shape()) })}
    >
      {() => {
        const src = shot()?.path;
        return src ? (
          <image class="size-full" src={src} fit="cover" />
        ) : (
          <Icon name="image" size={40} color={colors.muted} />
        );
      }}
    </view>
  );
}

/** Screenshots side by side, with the ones in the colours in use first. */
export function Screenshots({ images }: { images: string[] }) {
  const [width, resize] = createSignal(0);
  const mine = images.findIndex((url) => url.endsWith(`/${scheme()}.webp`));
  const ordered = mine > 0 ? [images[mine]!, ...images.filter((_, index) => index !== mine)] : images;
  const height = createMemo(() => {
    if (ordered.length > 1) return Math.round(Math.min(TALL, Math.max(200, width() * 0.6)));
    const size = picture(ordered[0]!)()?.size;
    return Math.round(Math.min(TALLEST, width() / (size ? size[0] / size[1] : USUAL)));
  });
  return (
    <view class="flex-col" onLayout={(span) => resize(span)}>
      <Strip
        bleed={EDGE}
        items={ordered.map((url, index) => ({
          label: t("screenshots-numbered", { number: index + 1 }),
          onClick: () => openDialog((close) => <Viewer images={ordered} first={index} close={close} />),
          content: <Shot url={url} height={height} />,
        }))}
      />
    </view>
  );
}
