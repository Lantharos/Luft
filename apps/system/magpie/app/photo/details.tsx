import { createMemo, createResource, createSignal, open, type Accessor } from "@lantharos/adler";
import {
  bytes,
  colors,
  enter,
  FigureTile,
  formats,
  Icon,
  localized,
  Panel,
  Scroll,
  Selectable,
  t,
  Tiles,
  type IconName,
} from "@lantharos/kontur";
import { photoDetails, type Coordinates, type ImageDetails, type Item } from "../commands.ts";
import { extension } from "../shell/kinds.ts";

const WIDTH = 288;

const [shown, show] = createSignal(false);
/** Whether what's known about a photo is shown beside it. */
export const detailed = shown;
export const showDetails = show;

const days = localized((formats) => new Intl.DateTimeFormat(formats, { dateStyle: "long" }));
const times = localized((formats) => new Intl.DateTimeFormat(formats, { weekday: "long", hour: "numeric", minute: "numeric" }));
const number = (value: number, digits: number) =>
  new Intl.NumberFormat(formats(), { maximumFractionDigits: digits }).format(value);

const shutter = (seconds: number) =>
  seconds >= 1
    ? t("magpie-details-seconds", { seconds: number(seconds, 1) })
    : t("magpie-details-fraction", { denominator: String(Math.round(1 / seconds)) });

function place({ latitude, longitude }: Coordinates) {
  const [north, east] = [number(Math.abs(latitude), 5), number(Math.abs(longitude), 5)];
  return t("magpie-details-coordinates", {
    latitude: t(latitude < 0 ? "magpie-details-south" : "magpie-details-north", { degrees: north }),
    longitude: t(longitude < 0 ? "magpie-details-west" : "magpie-details-east", { degrees: east }),
  });
}

const onMap = ({ latitude, longitude }: Coordinates) =>
  open(`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=15/${latitude}/${longitude}`);

function Fact({ icon, title, detail }: { icon: IconName; title: string; detail?: string | null }) {
  return (
    <view class="rounded-group bg-raised items-center gap-3 px-4 py-3" style={{ minHeight: 62 }}>
      <Icon name={icon} size={19} color={colors.muted} />
      <Selectable style={{ grow: 1 }}>
        <view class="text-body font-medium">{title}</view>
        {detail && <view class="text-caption text-muted">{detail}</view>}
      </Selectable>
    </view>
  );
}

function Facts({ item, details }: { item: Item; details: ImageDetails }) {
  const { width, height, aperture, exposure, iso, focalLength, camera, lens, location } = details;
  const taken = new Date(details.taken ?? item.modified);
  const at = Number.isNaN(taken.getTime()) ? new Date(item.modified) : taken;
  const figures = [
    aperture && <FigureTile label={t("magpie-details-aperture-label")} value={t("magpie-details-aperture", { aperture: number(aperture, 1) })} />,
    exposure && <FigureTile label={t("magpie-details-shutter")} value={shutter(exposure)} />,
    iso && <FigureTile label="ISO" value={String(iso)} />,
    focalLength && (
      <FigureTile
        label={t("magpie-details-focal-length")}
        value={t("magpie-details-millimetres", { length: number(focalLength, 1) })}
      />
    ),
  ].filter(Boolean);
  const size = `${extension(item.name).toUpperCase()}, ${bytes(item.size)}`;
  const millions = ((width ?? 0) * (height ?? 0)) / 1e6;
  return (
    <view class="flex-col gap-2" style={enter(0, 4, 1, 160)}>
      <view class="flex-col px-1 pb-1 gap-0.5">
        <view class="text-page font-semibold">{days().format(at)}</view>
        <view class="text-body text-muted">{times().format(at)}</view>
      </view>
      {figures.length > 0 && (
        <Tiles columns={2} narrowest={110}>
          {figures}
        </Tiles>
      )}
      {(camera ?? lens) && <Fact icon="camera" title={(camera ?? lens)!} detail={camera && lens} />}
      <Fact
        icon="image"
        title={width && height ? t("magpie-details-dimensions-value", { width, height }) : size}
        detail={
          width && height
            ? t("magpie-details-file", { file: size, megapixels: number(millions, millions < 10 ? 1 : 0) })
            : null
        }
      />
      {location && (
        <view
          class="rounded-group bg-raised items-center gap-3 px-4 py-3 hover:bg-hover"
          style={{ minHeight: 62 }}
          accessibility={{ role: "button", label: t("magpie-details-map") }}
          onClick={() => onMap(location)}
        >
          <Icon name="map-pin" size={19} color={colors.muted} />
          <view class="grow min-w-0 flex-col">
            <view class="text-body font-medium">{t("magpie-details-map")}</view>
            <view class="text-caption text-muted truncate">{place(location)}</view>
          </view>
          <Icon name="arrow-up-right" size={15} color={colors.muted} />
        </view>
      )}
    </view>
  );
}

/** What's known about a photo, beside it. */
export function Details({ item, docked }: { item: Accessor<Item>; docked: () => boolean }) {
  const path = createMemo(() => item().path);
  const details = createResource(path, photoDetails);
  return (
    <view
      class="shrink-0 flex-col"
      style={() => ({ width: WIDTH, margin: [0, 8, docked() ? 0 : 8, 0], ...enter(24, 0, 1, 200) })}
      accessibility={{ role: "group", label: t("magpie-photo-details") }}
    >
      <Panel margin={[0, 0, 0, 0]}>
        <Scroll aside>
          <view class="flex-col px-3.5 pt-4 pb-3.5">{() => details() && <Facts item={item()} details={details()!} />}</view>
        </Scroll>
      </Panel>
    </view>
  );
}
