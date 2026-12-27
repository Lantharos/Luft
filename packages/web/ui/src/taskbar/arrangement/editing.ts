import type { Bars, BarSettings, Layout } from './bars';
import { spotToward, type IslandBox } from './geometry';
import {
	ALONGS,
	completeArrangement,
	DEFAULT_ARRANGEMENT,
	edgeOf,
	islandOf,
	isVerticalEdge,
	joinedGroups,
	mainEdge,
	presentIn,
	sameArrangement,
	spotAt,
	SYSTEM_ELEMENTS,
	type Arrangement,
	type Edge,
	type Island,
	type Spot
} from './model';

export type Drop = { spot: Spot } | { beside: string; after: boolean };

const without = (arrangement: Arrangement, element: string) => presentIn(arrangement, (other) => other !== element);

function insertIsland(arrangement: Arrangement, elements: string[], drop: Drop): Arrangement {
	if ('spot' in drop) return [...arrangement, { spot: drop.spot, elements }];
	const index = arrangement.findIndex((island) => island.elements.includes(drop.beside));
	return arrangement.toSpliced(index + Number(drop.after), 0, { spot: arrangement[index].spot, elements });
}

export function moveIsland(arrangement: Arrangement, element: string, drop: Drop): Arrangement {
	const island = islandOf(arrangement, element)!;
	return insertIsland(
		arrangement.filter((other) => other !== island),
		island.elements,
		drop
	);
}

export function splitElement(arrangement: Arrangement, element: string, drop: Drop): Arrangement {
	return insertIsland(without(arrangement, element), [element], drop);
}

export function joinElement(arrangement: Arrangement, element: string, neighbour: string, after: boolean): Arrangement {
	return without(arrangement, element).map((island) => {
		const index = island.elements.indexOf(neighbour);
		return index < 0 ? island : { ...island, elements: island.elements.toSpliced(index + Number(after), 0, element) };
	});
}

export function gatherOn(arrangement: Arrangement, edge: Edge): Arrangement {
	const groups = joinedGroups(arrangement, mainEdge(arrangement));
	return ALONGS.filter((along) => groups[along].length).map((along) => ({ spot: spotAt(edge, along), elements: groups[along] }));
}

export type Direction = [number, number];

const islandsAt = (arrangement: Arrangement, spot: Spot) => arrangement.filter((island) => island.spot === spot);

const lengthwise = (spot: Spot, [dx, dy]: Direction) => (isVerticalEdge(edgeOf(spot)) ? dy : dx);

export function stepIsland(arrangement: Arrangement, element: string, direction: Direction, targets: IslandBox[]): Arrangement {
	const island = islandOf(arrangement, element)!;
	const step = lengthwise(island.spot, direction);
	const row = islandsAt(arrangement, island.spot);
	const neighbour = step && row[row.indexOf(island) + step];
	if (neighbour) return moveIsland(arrangement, element, { beside: neighbour.elements[0], after: step > 0 });
	const to = spotToward(targets, island.spot, direction);
	return to ? moveIsland(arrangement, element, entering(arrangement, to, step)) : arrangement;
}

function entering(arrangement: Arrangement, spot: Spot, step: number): Drop {
	const row = islandsAt(arrangement, spot);
	if (!row.length) return { spot };
	return step > 0 ? { beside: row[0].elements[0], after: false } : { beside: row.at(-1)!.elements[0], after: true };
}

export interface Stepping {
	targets: IslandBox[];
	rightToLeft: boolean;
	separate(edge: Edge): boolean;
}

export function stepElement(arrangement: Arrangement, element: string, direction: Direction, { targets, rightToLeft, separate }: Stepping): Arrangement {
	const island = islandOf(arrangement, element)!;
	const { spot, elements } = island;
	const step = lengthwise(spot, direction);
	const reading = isVerticalEdge(edgeOf(spot)) || !rightToLeft ? step : -step;
	const index = elements.indexOf(element);
	const neighbour = reading && elements[index + reading];
	if (neighbour) return joinElement(arrangement, element, neighbour, reading > 0);
	if (step && elements.length > 1 && separate(edgeOf(spot))) return splitElement(arrangement, element, { beside: elements[index - reading], after: step > 0 });
	const join = (other: Island) => joinElement(arrangement, element, reading > 0 ? other.elements[0] : other.elements.at(-1)!, reading <= 0);
	const row = islandsAt(arrangement, spot);
	const next = step && row[row.indexOf(island) + step];
	if (next) return join(next);
	const to = spotToward(targets, spot, direction);
	if (!to) return arrangement;
	const there = islandsAt(arrangement, to);
	if (!there.length || separate(edgeOf(to))) return splitElement(arrangement, element, entering(arrangement, to, step));
	return join(step > 0 ? there[0] : there.at(-1)!);
}

export type PresetName = 'classic' | 'centered' | 'mac' | 'two' | 'side';

type PresetBar = Omit<BarSettings, 'autoHide'>;

export interface Preset {
	arrangement: Arrangement;
	bars: Partial<Record<Edge, PresetBar>>;
}

const TASKBAR: PresetBar = { shape: 'bar', look: 'glass', size: 48 };

export const PRESETS: Record<PresetName, Preset> = {
	classic: {
		arrangement: [
			{ spot: 'bottom-start', elements: ['gust', 'dock'] },
			{ spot: 'bottom-end', elements: [...SYSTEM_ELEMENTS] }
		],
		bars: { bottom: TASKBAR }
	},
	centered: { arrangement: DEFAULT_ARRANGEMENT, bars: { bottom: TASKBAR } },
	mac: {
		arrangement: [
			{ spot: 'bottom-center', elements: ['dock'] },
			{ spot: 'top-start', elements: ['gust'] },
			{ spot: 'top-end', elements: [...SYSTEM_ELEMENTS] }
		],
		bars: { bottom: { shape: 'separate', look: 'glass', size: 54 }, top: { shape: 'bar', look: 'gradient-blur', size: 30 } }
	},
	two: {
		arrangement: [
			{ spot: 'bottom-start', elements: ['gust'] },
			{ spot: 'bottom-center', elements: ['dock'] },
			{ spot: 'top-center', elements: ['clock'] },
			{ spot: 'top-end', elements: ['tray', 'status'] }
		],
		bars: { bottom: TASKBAR, top: { shape: 'bar', look: 'solid', size: 30 } }
	},
	side: {
		arrangement: [
			{ spot: 'left-center', elements: ['gust', 'dock'] },
			{ spot: 'top-center', elements: ['clock'] },
			{ spot: 'top-end', elements: ['tray', 'status'] }
		],
		bars: { left: { shape: 'separate', look: 'glass', size: 48 }, top: { shape: 'bar', look: 'gradient-blur', size: 30 } }
	}
};

export function presetIn(arrangement: Arrangement, bars: Bars): PresetName | null {
	return (
		(Object.keys(PRESETS) as PresetName[]).find(
			(name) =>
				sameArrangement(presetArrangement(name, arrangement), arrangement) &&
				Object.entries(PRESETS[name].bars).every(([edge, { shape }]) => bars[edge as Edge].shape === shape)
		) ?? null
	);
}

export function presetLayout(name: PresetName, { arrangement, bars }: Layout): Layout {
	const next = presetArrangement(name, arrangement);
	const main = mainEdge(next);
	const { autoHide } = bars[mainEdge(arrangement)];
	const placed = Object.entries(PRESETS[name].bars).map(([edge, bar]) => [edge, { ...bar, autoHide: edge === main ? autoHide : 'never' }]);
	return { arrangement: next, bars: { ...bars, ...Object.fromEntries(placed) } };
}

export function presetArrangement(name: PresetName, current: Arrangement): Arrangement {
	return completeArrangement(PRESETS[name].arrangement, current.flatMap((island) => island.elements));
}

export type ElementPlace = 'before-apps' | 'after-apps' | 'beside-tray' | 'start' | 'end';

export const ELEMENT_PLACES: ElementPlace[] = ['before-apps', 'after-apps', 'beside-tray', 'start', 'end'];

const APPS = ['gust', 'dock'];

export function placeElement(arrangement: Arrangement, element: string, place: ElementPlace): Arrangement {
	const others = without(arrangement, element);
	const beside = (neighbours: string[], after: boolean) => {
		const elements = others.map((island) => island.elements.filter((other) => neighbours.includes(other))).find((found) => found.length);
		return elements ? joinElement(arrangement, element, after ? elements.at(-1)! : elements[0], after) : arrangement;
	};
	switch (place) {
		case 'before-apps':
			return beside(APPS, false);
		case 'after-apps':
			return beside(['dock'], true);
		case 'beside-tray':
			return beside(['tray'], false);
	}
	const spot = spotAt(mainEdge(others), place);
	const row = islandsAt(others, spot);
	if (!row.length) return splitElement(arrangement, element, { spot });
	return place === 'start' ? joinElement(arrangement, element, row[0].elements[0], false) : joinElement(arrangement, element, row.at(-1)!.elements.at(-1)!, true);
}

export function placeOf(arrangement: Arrangement, element: string): ElementPlace | null {
	return ELEMENT_PLACES.find((place) => sameArrangement(placeElement(arrangement, element, place), arrangement)) ?? null;
}
