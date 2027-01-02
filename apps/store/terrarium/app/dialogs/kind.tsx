import { scheme } from "@lantharos/adler";
import { Icon, OptionTile, t, type PlainMessageId } from "@lantharos/kontur";
import { machines, type Kind } from "../commands.ts";
import { pictureOf } from "../state/machines.ts";

export const kinds: readonly Kind[] = ["luft", "windows", "disc"];

const names: Record<Kind, PlainMessageId> = {
  luft: "terrarium-kind-luft",
  windows: "terrarium-kind-windows",
  disc: "terrarium-kind-disc",
};

const WALLPAPERS = "/usr/share/backgrounds/luft/Luft/";

function luftPicture() {
  const seen = machines()?.find(({ id, kind, state }) => kind === "luft" && state !== "off" && pictureOf(id));
  return seen ? pictureOf(seen.id)! : `${WALLPAPERS}${scheme() === "dark" ? "Night" : "Sand"}.jpg`;
}

const Picture = ({ kind, height }: { kind: Kind; height: number }) => (
  <view class="grow rounded-row overflow-hidden" style={{ height }}>
    {kind === "luft" ? (
      <image class="size-full" src={luftPicture} fit="cover" />
    ) : kind === "windows" ? (
      <view class="absolute inset-0 items-center justify-center" style={{ background: "#0a63c9" }}>
        <Icon name="windows" size={height * 0.42} color="#ffffff" />
      </view>
    ) : (
      <view class="absolute inset-0 items-center justify-center bg-control">
        <Icon name="disc-3" size={height * 0.5} />
      </view>
    )}
  </view>
);

interface KindTileProps {
  kind: Kind;
  selected?: () => boolean;
  height?: number;
  onClick: () => void;
}

export const KindTile = ({ kind, selected = () => false, height = 104, onClick }: KindTileProps) => (
  <OptionTile framed label={t(names[kind])} selected={selected} onClick={onClick}>
    <Picture kind={kind} height={height} />
  </OptionTile>
);
