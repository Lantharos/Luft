import type { Focus, Value } from '#lib/bindings.js';
import {
	alongOf,
	BUILT_IN_ELEMENTS,
	completeArrangement,
	DEFAULT_ARRANGEMENT,
	edgeOf,
	isVerticalEdge,
	layIslands,
	mainEdge,
	moveBar,
	parseArrangement,
	placeAlong,
	type Arrangement,
	type Box,
	type Edge,
	type StoredArrangement
} from '@luft/ui/taskbar';
import { KESTREL_SCHEMA } from '#lib/state/gsettings.svelte.js';
import { GLASS_SCHEMA, type GlassStyle } from '../glass/glass.js';
import type { Look, Style } from '../taskbar/options';

export const SCREEN_WIDTH = 1440;
const FLOATING_MARGIN = 8;
const BUTTON_SHARE = 0.84;
const DOCK_APPS = 5;
const ALONG: Record<string, number> = { gust: 1, dock: DOCK_APPS, tray: 0.9, status: 2.4, clock: 2.6 };
const ALONG_VERTICAL: Record<string, number> = { gust: 1, dock: 3, tray: 0.9, status: 2.4, clock: 1.4 };

export type Accent = 'wallpaper' | 'white' | 'custom';

export interface SceneTaskbar {
	arrangement: Arrangement;
	style: Style;
	look: Look;
	size: number;
	shown: boolean;
	gust: boolean;
}

export interface Scene {
	wallpaper: string | null;
	focus: Focus;
	dark: boolean;
	pureBlack: boolean;
	rounded: boolean;
	accent: Accent;
	accentColor: string;
	glass: GlassStyle;
	frost: number;
	taskbar: SceneTaskbar;
}

export type Read = (schema: string, key: string) => Value | undefined;

export function sceneOf(read: Read, wallpaper: string | null): Scene {
	const kestrel = (key: string) => read(KESTREL_SCHEMA, key);
	const dark = read('org.gnome.desktop.interface', 'color-scheme') === 'prefer-dark';
	const stored = (kestrel('taskbar-arrangement') as StoredArrangement | undefined) ?? null;
	return {
		wallpaper,
		focus: ((dark ? kestrel('wallpaper-focus-dark') : kestrel('wallpaper-focus')) as Focus | undefined) ?? [0.5, 0.5],
		dark,
		pureBlack: kestrel('pure-black') === true,
		rounded: kestrel('rounded-window-corners') !== false,
		accent: (kestrel('accent') as Accent | undefined) ?? 'wallpaper',
		accentColor: (kestrel('accent-color') as string | undefined) ?? '',
		glass: (read(GLASS_SCHEMA, 'material') as GlassStyle | undefined) ?? 'luca',
		frost: (read(GLASS_SCHEMA, 'rina-frost') as number | undefined) ?? 0,
		taskbar: {
			arrangement: completeArrangement(stored ? parseArrangement(stored) : DEFAULT_ARRANGEMENT, BUILT_IN_ELEMENTS),
			style: (kestrel('taskbar-style') as Style | undefined) ?? 'bar',
			look: (kestrel('taskbar-look') as Look | undefined) ?? 'glass',
			size: (kestrel('taskbar-size') as number | undefined) ?? 48,
			shown: kestrel('taskbar-shown') !== false,
			gust: kestrel('taskbar-gust-button') !== false
		}
	};
}

export interface LaidIsland {
	edge: Edge;
	elements: string[];
	box: Box;
	vertical: boolean;
}

export interface LaidTaskbar {
	bar: (Box & { edge: Edge }) | null;
	islands: LaidIsland[];
	button: number;
	pad: number;
}

const span = (elements: string[], vertical: boolean, button: number) =>
	elements.reduce((sum, element) => sum + button * ((vertical ? ALONG_VERTICAL : ALONG)[element] ?? 1), 0);

export function layTaskbar({ arrangement, style, size, gust }: SceneTaskbar, height: number): LaidTaskbar {
	const shown = arrangement.map((island) => ({ ...island, elements: island.elements.filter((element) => gust || element !== 'gust') })).filter((island) => island.elements.length);
	const button = size * BUTTON_SHARE;
	const pad = (size - button) / 2;
	const lengthOf = (elements: string[], vertical: boolean) => span(elements, vertical, button) + pad * 2;
	if (style === 'separate') {
		const boxes = layIslands(
			shown.map(({ spot, elements }) => ({ spot, length: lengthOf(elements, isVerticalEdge(edgeOf(spot))) })),
			{ width: SCREEN_WIDTH, height, thickness: size, margin: FLOATING_MARGIN, rightToLeft: false }
		);
		const islands = shown.map(({ spot, elements }) => ({ elements, edge: edgeOf(spot), box: boxes.find((box) => box.spot === spot)!, vertical: isVerticalEdge(edgeOf(spot)) }));
		return { bar: null, islands, button, pad };
	}
	const edge = mainEdge(shown);
	const vertical = isVerticalEdge(edge);
	const bar = band(edge, size, style === 'floating' ? FLOATING_MARGIN : 0, height);
	const groups = moveBar(shown, edge);
	const lengths = groups.map(({ elements }) => lengthOf(elements, vertical));
	const length = vertical ? bar.height : bar.width;
	const starts = placeAlong({ start: pad, end: length - pad }, groups.map(({ spot }, index) => ({ along: alongOf(spot), length: lengths[index] })), pad);
	const islands = groups.map(({ elements }, index) => ({
		elements,
		edge,
		vertical,
		box: vertical
			? { x: bar.x, y: bar.y + starts[index], width: bar.width, height: lengths[index] }
			: { x: bar.x + starts[index], y: bar.y, width: lengths[index], height: bar.height }
	}));
	return { bar: { ...bar, edge }, islands, button, pad };
}

function band(edge: Edge, thickness: number, margin: number, height: number): Box {
	if (edge === 'top') return { x: margin, y: margin, width: SCREEN_WIDTH - 2 * margin, height: thickness };
	if (edge === 'left') return { x: margin, y: margin, width: thickness, height: height - 2 * margin };
	if (edge === 'right') return { x: SCREEN_WIDTH - margin - thickness, y: margin, width: thickness, height: height - 2 * margin };
	return { x: margin, y: height - margin - thickness, width: SCREEN_WIDTH - 2 * margin, height: thickness };
}

export function accentOf(scene: Scene, wallpaperAccent: string | null): string {
	if (scene.accent === 'white') return '#ffffff';
	if (scene.accent === 'custom' && scene.accentColor) return scene.accentColor;
	return wallpaperAccent ?? 'var(--accent)';
}
