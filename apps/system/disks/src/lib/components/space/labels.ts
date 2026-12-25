import { bytes } from '@luft/ui';
import type { Rect } from './squarify';
import type { Tile } from './tiles';

const PADDING = 10;
const NAME_SIZE = 12.5;
const SIZE_SIZE = 11.5;
const FIRST_LINE = 19;
const LINE = 16;
const SIZE_LINE = 17;
const BELOW_LAST_LINE = 11;
const BOTTOM_ROOM = 20;
const INLINE_GAP = 10;
const SMALLEST_NAME = 24;
const SMALLEST_WIDTH = 64;
const SMALLEST_HEIGHT = 40;
const MOST_LINES = 2;

export interface Lettering {
	name: string;
	size: string;
	scale: number;
}

export const lettering = (family: string, scale: number): Lettering => ({
	name: `500 ${NAME_SIZE * scale}px ${family}`,
	size: `400 ${SIZE_SIZE * scale}px ${family}`,
	scale
});

interface Line {
	text: string;
	x: number;
	y: number;
}

export interface Label {
	lines: Line[];
	size: Line | null;
	height: number;
}

const context = document.createElement('canvas').getContext('2d')!;

const widthOf = (text: string, font: string) => {
	context.font = font;
	return context.measureText(text).width;
};

function fitted(text: string, font: string, room: number) {
	if (widthOf(text, font) <= room) return text;
	let end = text.length;
	while (end > 1 && widthOf(`${text.slice(0, end)}…`, font) > room) end -= 1;
	return `${text.slice(0, end)}…`;
}

function wrapped(text: string, font: string, room: number, most: number) {
	const lines: string[] = [];
	let rest = text.split(' ');
	while (rest.length && lines.length < most - 1) {
		let taken = 1;
		while (taken < rest.length && widthOf(rest.slice(0, taken + 1).join(' '), font) <= room) taken += 1;
		if (widthOf(rest.slice(0, taken).join(' '), font) > room) break;
		lines.push(rest.slice(0, taken).join(' '));
		rest = rest.slice(taken);
	}
	if (rest.length) lines.push(fitted(rest.join(' '), font, room));
	return lines;
}

/** Where a tile's name and size go in `box`, or none when the tile is too small for a name. */
export function layoutLabel(tile: Tile, box: Rect, { name, size: small, scale }: Lettering): Label | null {
	if (box.w <= SMALLEST_WIDTH * scale || box.h <= SMALLEST_HEIGHT * scale) return null;
	const baseline = (line: number) => (FIRST_LINE + line * LINE) * scale;
	const placed = (lines: string[]) => lines.map((text, index) => ({ text, x: PADDING, y: baseline(index) }));
	const room = box.w - PADDING * 2;
	const size = bytes(tile.size);
	const sizeWidth = widthOf(size, small);
	const beside = tile.kind === 'dir' || tile.kind === 'part';
	const inline = { text: size, x: box.w - PADDING - sizeWidth, y: baseline(0) };
	const belowFirst = baseline(0) + BELOW_LAST_LINE * scale;
	if (beside && widthOf(tile.label, name) + INLINE_GAP + sizeWidth <= room) {
		return { lines: placed([tile.label]), size: inline, height: belowFirst };
	}
	const fitsBelow = (lines: number) => box.h >= baseline(lines - 1) + (SIZE_LINE + BOTTOM_ROOM) * scale;
	const lines = wrapped(tile.label, name, room, fitsBelow(MOST_LINES) ? MOST_LINES : 1);
	if (fitsBelow(lines.length)) {
		const y = baseline(lines.length - 1) + SIZE_LINE * scale;
		return { lines: placed(lines), size: { text: size, x: PADDING, y }, height: y + BELOW_LAST_LINE * scale };
	}
	const nameRoom = room - sizeWidth - INLINE_GAP;
	if (beside && nameRoom > SMALLEST_NAME * scale) return { lines: placed([fitted(tile.label, name, nameRoom)]), size: inline, height: belowFirst };
	return { lines: placed(lines), size: null, height: baseline(lines.length - 1) + BELOW_LAST_LINE * scale };
}
