import type { State } from '#lib/bindings.js';

/** States in which a machine's screen is worth showing as it is. */
export const showsLive = (state: State) => state === 'running' || state === 'stopping';

const MIN_WIDTH = 1024;
const MIN_HEIGHT = 640;

/** The screen size to ask a machine for, in physical pixels, for a frame `width` by `height` CSS pixels. */
export function fitting(width: number, height: number, scale: number) {
	const even = (pixels: number, least: number) => Math.max(least, Math.floor((pixels * scale) / 2) * 2);
	return { width: even(width, MIN_WIDTH), height: even(height, MIN_HEIGHT), scale };
}
