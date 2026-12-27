import type { Shape } from './bars';
import { alongOf, edgeOf, EDGES, isVerticalEdge, SPOTS, type Along, type Edge, type Spot } from './model';

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface Span {
	start: number;
	end: number;
}

export interface Placed {
	along: Along;
	length: number;
}

export function placeAlong(span: Span, items: Placed[], gap: number, middle = (span.start + span.end) / 2): number[] {
	const rows: Record<Along, number> = { start: 0, center: 0, end: 0 };
	for (const { along, length } of items) if (length) rows[along] += length + gap;
	const centre = rows.center - gap;
	const next: Record<Along, number> = {
		start: span.start,
		center: Math.max(span.start + rows.start, Math.min(middle - centre / 2, span.end - rows.end - centre)),
		end: span.end + gap - rows.end
	};
	return items.map(({ along, length }) => {
		const at = next[along];
		if (length) next[along] += length + gap;
		return at;
	});
}

export interface Screen {
	width: number;
	height: number;
}

export interface BarFrame {
	edge: Edge;
	shape: Shape;
	thickness: number;
	margin: number;
	hides: boolean;
}

export interface IslandBox extends Box {
	id: string;
	spot: Spot;
	edge: Edge;
}

export interface Sized {
	id: string;
	spot: Spot;
	length: number;
}

const ENDS = { bottom: ['left', 'right'], top: ['left', 'right'], left: ['top', 'bottom'], right: ['top', 'bottom'] } as const;

const depthOf = ({ thickness, margin }: BarFrame) => thickness + margin;

function yieldsTo(bar: BarFrame, other: BarFrame): boolean {
	if (other.shape === 'separate') return false;
	if (bar.hides !== other.hides) return bar.hides;
	return isVerticalEdge(bar.edge) || bar.shape === 'separate';
}

export type Ends = [number, number];

export function endsOf(bar: BarFrame, bars: BarFrame[]): Ends {
	const taken = (end: Edge) => {
		const other = bars.find(({ edge }) => edge === end);
		return other && yieldsTo(bar, other) ? depthOf(other) : 0;
	};
	const [before, after] = ENDS[bar.edge];
	return [taken(before), taken(after)];
}

export function spanOf(bar: BarFrame, bars: BarFrame[], screen: Screen): Span {
	const [before, after] = endsOf(bar, bars);
	return { start: before + bar.margin, end: (isVerticalEdge(bar.edge) ? screen.height : screen.width) - after - bar.margin };
}

export function boxOf({ edge, thickness, margin }: BarFrame, { start, end }: Span, { width, height }: Screen): Box {
	switch (edge) {
		case 'bottom':
			return { x: start, y: height - margin - thickness, width: end - start, height: thickness };
		case 'top':
			return { x: start, y: margin, width: end - start, height: thickness };
		case 'left':
			return { x: margin, y: start, width: thickness, height: end - start };
		case 'right':
			return { x: width - margin - thickness, y: start, width: thickness, height: end - start };
	}
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function layAlong(bar: BarFrame, islands: Sized[], span: Span, screen: Screen, gap: number): IslandBox[] {
	const starts = placeAlong(span, islands.map(({ spot, length }) => ({ along: alongOf(spot), length })), gap);
	return islands.map(({ id, spot, length }, index) => ({
		id,
		spot,
		edge: bar.edge,
		...boxOf(bar, { start: starts[index], end: starts[index] + length }, screen)
	}));
}

export function layIslands(islands: Sized[], bars: BarFrame[], screen: Screen): IslandBox[] {
	const separate = bars.filter(({ shape }) => shape === 'separate');
	const on = (edge: Edge) => islands.filter(({ spot }) => edgeOf(spot) === edge);
	const across = separate.filter(({ edge }) => !isVerticalEdge(edge));
	const boxes = across.flatMap((bar) => layAlong(bar, on(bar.edge), spanOf(bar, bars, screen), screen, bar.margin));
	const down = separate.filter(({ edge }) => isVerticalEdge(edge));
	return boxes.concat(
		down.flatMap((bar) => {
			const span = spanOf(bar, bars, screen);
			const column = boxOf(bar, { start: 0, end: screen.height }, screen);
			const first = layAlong(bar, on(bar.edge), span, screen, bar.margin);
			for (const other of across) {
				const row = boxOf(other, { start: 0, end: screen.width }, screen);
				const crowded = boxes.some((box) => box.edge === other.edge && overlaps(box, column)) && first.some((box) => overlaps(box, row));
				if (!crowded) continue;
				if (other.edge === 'top') span.start = depthOf(other) + bar.margin;
				else span.end = screen.height - depthOf(other) - bar.margin;
			}
			return layAlong(bar, on(bar.edge), span, screen, bar.margin);
		})
	);
}

export interface Laid {
	bands: (Box & { edge: Edge })[];
	islands: IslandBox[];
}

export function layBars(islands: Sized[], bars: (BarFrame & { inset: number })[], screen: Screen): Laid {
	const joined = bars.filter(({ shape }) => shape !== 'separate').map((bar) => ({ bar, span: spanOf(bar, bars, screen) }));
	return {
		bands: joined.map(({ bar, span }) => ({ edge: bar.edge, ...boxOf(bar, span, screen) })),
		islands: [
			...joined.flatMap(({ bar, span }) =>
				layAlong(
					bar,
					islands.filter(({ spot }) => edgeOf(spot) === bar.edge),
					{ start: span.start + bar.inset, end: span.end - bar.inset },
					screen,
					bar.inset
				)
			),
			...layIslands(islands, bars, screen)
		]
	};
}

export function edgeNear({ width, height }: Screen, x: number, y: number, reach: number): Edge | null {
	const distances: Record<Edge, number> = { bottom: height - y, left: x, top: y, right: width - x };
	const nearest = EDGES.reduce((best, edge) => (distances[edge] < distances[best] ? edge : best));
	return distances[nearest] <= reach ? nearest : null;
}

export function spotTargets(thickness: number, margin: number, length: number, screen: Screen): IslandBox[] {
	return layIslands(
		SPOTS.map((spot) => ({ id: spot, spot, length })),
		EDGES.map((edge) => ({ edge, shape: 'separate', thickness, margin, hides: false })),
		screen
	);
}

const middleOf = ({ x, y, width, height }: Box): [number, number] => [x + width / 2, y + height / 2];

export function spotNear(targets: IslandBox[], x: number, y: number, reach: number): Spot | null {
	let nearest: Spot | null = null;
	let distance = reach;
	for (const target of targets) {
		const [targetX, targetY] = middleOf(target);
		const away = Math.hypot(targetX - x, targetY - y);
		if (away < distance) {
			distance = away;
			nearest = target.spot;
		}
	}
	return nearest;
}

export function spotToward(targets: IslandBox[], spot: Spot, [dx, dy]: [number, number]): Spot | null {
	const [fromX, fromY] = middleOf(targets.find((target) => target.spot === spot)!);
	let best: Spot | null = null;
	let bestScore = Infinity;
	for (const target of targets) {
		const [x, y] = middleOf(target);
		const along = (x - fromX) * dx + (y - fromY) * dy;
		if (target.spot === spot || along <= 0) continue;
		const score = along + 2 * Math.abs((x - fromX) * dy - (y - fromY) * dx);
		if (score < bestScore) {
			bestScore = score;
			best = target.spot;
		}
	}
	return best;
}
