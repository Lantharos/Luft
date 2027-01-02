import { windowScale } from "@lantharos/adler";
import type { Photo } from "../commands.ts";
import { stageRadius, stageShadow } from "../shell/stage.tsx";
import type { Viewport } from "./viewport.ts";

/** How many pixels of the screen a pixel of a photo covers once its edges show. */
const COARSE = 3;
const GLIDES = 200;

/** A photo, lying where its viewport says. */
export function Picture({ photo, viewport }: { photo: Photo; viewport: Viewport }) {
  const { stage, scale, place, turns, flipped, jumping } = viewport;
  /** As large as the photo is laid out. Turning and zooming happen on top of that. */
  const laid = () => Math.min(stage()[0] / photo.width, stage()[1] / photo.height, 1);
  const size = () => [photo.width * laid(), photo.height * laid()] as const;
  const larger = () => scale() / laid();
  const pixelated = () => !photo.drawing && scale() * windowScale() >= COARSE;
  const whole = photo.parts.length === 1;
  /** Drawings are laid out in units of their own, and have as many pixels as they get room for. */
  const unit = (pixels: number) => (photo.drawing ? pixels : pixels * laid());
  return (
    <view
      class="absolute"
      style={() => {
        const [width, height] = size();
        return {
          inset: [(stage()[1] - height) / 2, null, null, (stage()[0] - width) / 2],
          width,
          height,
          x: place().x,
          y: place().y,
          scale: larger(),
          rotate: turns() * 90,
          settle: jumping() ? "follow" : "smooth",
          settleDuration: jumping() ? 0 : GLIDES,
        };
      }}
    >
      {photo.parts.map(({ name, x, width, y, height }) => (
        <image
          class="absolute"
          src={`frame:${name}`}
          pixelated={pixelated}
          mirrored={flipped}
          style={() =>
            whole
              ? { inset: [0, 0, 0, 0], radius: stageRadius() / larger(), boxShadow: stageShadow }
              : {
                  inset: [unit(y), null, null, unit(flipped() ? photo.width - x - width : x)],
                  width: unit(width),
                  height: unit(height),
                }
          }
        />
      ))}
    </view>
  );
}
