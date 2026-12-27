import type { Bars, BarSettings, Layout } from './bars';
import { spotToward, type IslandBox } from './geometry';
import {
	ALONGS,
	completeArrangement,
	DEFAULT_ARRANGEMENT,
	edgeOf,
	islandAt,
	islandOf,
	isVerticalEdge,
	joinedGroups,
	mainEdge,
	sameArrangement,
	spotAt,
	SYSTEM_ELEMENTS,
	type Arrangement,
	type Edge,
	type Spot
} from './model';

export function moveIsland(arrangement: Arrangement, from: Spot, to: Spot): Arrangement {
	if (from === to || !islandAt(arrangement, from)) return arrangement;
	return arrangement.map((island) => {
		if (island.spot === from) return { ...island, spot: to };
		if (island.spot === to) return { ...island, spot: from };
		return island;
	});
}

export function moveElement(arrangement: Arrangement, element: string, spot: Spot, index = Infinity): Arrangement {
	if (!islandOf(arrangement, element)) return arrangement;
	const without = arrangement
		.map((island) => ({ ...island, elements: island.elements.filter((other) => other !== element) }))
		.filter((island) => island.elements.length);
	const target = islandAt(without, spot);
	if (!target) return [...without, { spot, elements: [element] }];
	const at = Math.max(0, Math.min(index, target.elements.length));
	return without.map((island) => (island === target ? { ...island, elements: island.elements.toSpliced(at, 0, element) } : island));
}

export function gatherOn(arrangement: Arrangement, edge: Edge): Arrangement {
	const groups = joinedGroups(arrangement, mainEdge(arrangement));
	return ALONGS.filter((along) => groups[along].length).map((along) => ({ spot: spotAt(edge, along), elements: groups[along] }));
}

export type Direction = [number, number];

export function stepIsland(arrangement: Arrangement, spot: Spot, direction: Direction, targets: IslandBox[]): Arrangement {
	const to = spotToward(targets, spot, direction);
	return to ? moveIsland(arrangement, spot, to) : arrangement;
}

export function stepElement(
	arrangement: Arrangement,
	element: string,
	[dx, dy]: Direction,
	targets: IslandBox[],
	rightToLeft: boolean
): Arrangement {
	const island = islandOf(arrangement, element);
	if (!island) return arrangement;
	const vertical = isVerticalEdge(edgeOf(island.spot));
	const along = vertical ? dy : dx * (rightToLeft ? -1 : 1);
	const index = island.elements.indexOf(element);
	const across = vertical ? dx : dy;
	if (!across && index + along >= 0 && index + along < island.elements.length)
		return moveElement(arrangement, element, island.spot, index + along);
	const to = spotToward(targets, island.spot, [dx, dy]);
	return to ? moveElement(arrangement, element, to, along < 0 ? Infinity : 0) : arrangement;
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
		bars: { bottom: { shape: 'separate', look: 'glass', size: 54 }, top: { shape: 'bar', look: 'transparent', size: 30 } }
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
	const others = arrangement
		.map((island) => ({ ...island, elements: island.elements.filter((other) => other !== element) }))
		.filter((island) => island.elements.length);
	const edge = mainEdge(others);
	const beside = (neighbours: string[], after: boolean): [Spot, number] | null => {
		const island = others.find(({ elements }) => neighbours.some((neighbour) => elements.includes(neighbour)));
		if (!island) return null;
		const indices = neighbours.map((neighbour) => island.elements.indexOf(neighbour)).filter((index) => index >= 0);
		return [island.spot, after ? Math.max(...indices) + 1 : Math.min(...indices)];
	};
	const target: [Spot, number] | null =
		place === 'before-apps' ? beside(APPS, false)
		: place === 'after-apps' ? beside(['dock'], true)
		: place === 'beside-tray' ? beside(['tray'], false)
		: place === 'start' ? [spotAt(edge, 'start'), 0]
		: [spotAt(edge, 'end'), Infinity];
	return target ? moveElement(arrangement, element, ...target) : arrangement;
}

export function placeOf(arrangement: Arrangement, element: string): ElementPlace | null {
	return ELEMENT_PLACES.find((place) => sameArrangement(placeElement(arrangement, element, place), arrangement)) ?? null;
}
