import { edgeOf, EDGES, isVerticalEdge, SPOTS, type Arrangement, type Edge, type Spot } from './model';

export type Shape = 'bar' | 'floating' | 'separate';
export type Look = 'glass' | 'gradient' | 'solid' | 'transparent' | 'accent';
export type AutoHide = 'never' | 'always' | 'windows';

export interface BarSettings {
	shape: Shape;
	look: Look;
	size: number;
	autoHide: AutoHide;
}

export type Bars = Record<Edge, BarSettings>;

export const DEFAULT_BAR: BarSettings = { shape: 'bar', look: 'glass', size: 48, autoHide: 'never' };

export const THINNEST = 28;
export const SMALLEST = 40;
export const LARGEST = 56;
const FLOATING_MARGIN = 8;

export const FADE = { light: '#ffffffc2', dark: '#0000009e' };

export const fadeDepth = (clearance: number) => Math.round(clearance * 1.5 + 50);

export const marginOf = (shape: Shape) => (shape === 'bar' ? 0 : FLOATING_MARGIN);

export function elementsOn(arrangement: Arrangement, edge: Edge): string[] {
	return arrangement.filter(({ spot }) => edgeOf(spot) === edge).flatMap(({ elements }) => elements);
}

export function edgesIn(arrangement: Arrangement): Edge[] {
	return EDGES.filter((edge) => arrangement.some(({ spot }) => edgeOf(spot) === edge));
}

export function smallestSize(arrangement: Arrangement, edge: Edge): number {
	return isVerticalEdge(edge) || elementsOn(arrangement, edge).includes('dock') ? SMALLEST : THINNEST;
}

export function sizeOf(bars: Bars, arrangement: Arrangement, edge: Edge): number {
	return Math.min(LARGEST, Math.max(smallestSize(arrangement, edge), Math.round(bars[edge].size)));
}

export function swapEdges(arrangement: Arrangement, from: Edge, to: Edge): Arrangement {
	const swapped: Partial<Record<Edge, Edge>> = { [from]: to, [to]: from };
	return arrangement
		.map(({ spot, elements }) => {
			const edge = edgeOf(spot);
			return { spot: spot.replace(edge, swapped[edge] ?? edge) as Spot, elements };
		})
		.sort((a, b) => SPOTS.indexOf(a.spot) - SPOTS.indexOf(b.spot));
}

export interface Layout {
	arrangement: Arrangement;
	bars: Bars;
}

export function moveBar({ arrangement, bars }: Layout, from: Edge, to: Edge): Layout {
	return { arrangement: swapEdges(arrangement, from, to), bars: { ...bars, [from]: bars[to], [to]: bars[from] } };
}

export function rearranged({ arrangement, bars }: Layout, next: Arrangement, from: Edge): Layout {
	const before = edgesIn(arrangement);
	const added = edgesIn(next).filter((edge) => !before.includes(edge));
	return { arrangement: next, bars: { ...bars, ...Object.fromEntries(added.map((edge) => [edge, bars[from]])) } };
}
