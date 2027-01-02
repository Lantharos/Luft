import { tone, type Accessor, type Color } from "@lantharos/adler";
import { colors } from "@lantharos/kontur";

const LOWER =
  "M119.718 130.99C159.986 113.061 161.602 43.9304 179.53 84.1989C197.459 124.467 179.349 171.645 139.081 189.574C98.8128 207.503 51.6341 189.393 33.7053 149.125C15.7766 108.856 79.4495 148.919 119.718 130.99Z";
const UPPER =
  "M78.4133 63.6013C118.682 45.6726 131.515 -28.4531 149.444 11.8151C167.372 52.0837 149.262 99.2624 108.993 117.191C68.7249 135.12 21.5471 117.009 3.61838 76.7409C-14.3103 36.4724 38.1448 81.5298 78.4133 63.6013Z";
const TALL = 197;

const drawing = (ink: string, filled: number) => {
  const leaves = (fade: number) =>
    `<path d="${LOWER}" fill="${ink}" fill-opacity="${0.5 * fade}"/><path d="${UPPER}" fill="${ink}" fill-opacity="${fade}"/>`;
  const top = TALL * (1 - filled);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 187 ${TALL}"><defs><clipPath id="c"><rect x="0" y="${top}" width="187" height="${TALL}"/></clipPath></defs>${leaves(0.14)}<g clip-path="url(#c)">${leaves(1)}</g></svg>`;
};

/** Luft’s mark, filled from the ground up. */
export function Mark({
  height,
  ink = colors.text,
  fraction = () => 1,
}: {
  height: number;
  ink?: Color;
  fraction?: Accessor<number>;
}) {
  return (
    <image
      class="shrink-0"
      style={{ width: (height * 187) / TALL, height }}
      src={() => drawing(tone(ink), fraction())}
    />
  );
}
