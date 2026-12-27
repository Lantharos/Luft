import {
	edgeNear,
	edgeOf,
	islandOf,
	isVerticalEdge,
	moveBar,
	moveElement,
	moveIsland,
	rearranged,
	spotNear,
	stepElement,
	stepIsland,
	type Box,
	type Direction,
	type Edge,
	type IslandBox,
	type Layout,
	type Spot
} from '@luft/ui/taskbar';

const THRESHOLD = 4;
const AROUND_ISLAND = 6;
const REACH = 0.3;
const KEYS: Record<string, Direction> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export interface ShownIsland {
	spot: Spot;
	elements: string[];
	box: Box;
}

export type Grip = { bar: Edge } | { island: Spot } | { element: string };

export interface ArrangingHost {
	layout(): Layout;
	islands(): ShownIsland[];
	targets(): IslandBox[];
	screen(): HTMLElement;
	middles(spot: Spot): { element: string; middle: number }[];
	select(edge: Edge): void;
	save(layout: Layout): void;
}

export class Arranging {
	draft = $state.raw<Layout | null>(null);
	grip = $state<Grip | null>(null);
	pointer = $state({ x: 0, y: 0 });
	offset = $state({ x: 0, y: 0 });
	aimed = $state<Spot | null>(null);
	#edge: Edge = 'bottom';
	#pressed: { grip: Grip; x: number; y: number; offset: { x: number; y: number } } | null = null;

	constructor(private readonly host: ArrangingHost) {}

	get dragging() {
		return this.grip !== null;
	}

	press(event: PointerEvent, grip: Grip, edge: Edge, box: Box) {
		if (event.button !== 0) return;
		const { x, y } = this.#local(event);
		this.#pressed = { grip, x, y, offset: { x: x - box.x, y: y - box.y } };
		this.#edge = edge;
		this.host.screen().setPointerCapture(event.pointerId);
	}

	move(event: PointerEvent) {
		const pressed = this.#pressed;
		if (!pressed) return;
		const { x, y } = this.#local(event);
		if (!this.grip && Math.hypot(x - pressed.x, y - pressed.y) < THRESHOLD) return;
		if (!this.grip) {
			this.grip = pressed.grip;
			this.offset = pressed.offset;
		}
		this.pointer = { x, y };
		this.draft = this.#aim(pressed.grip, x, y);
	}

	release() {
		if (!this.#pressed) return;
		const { draft } = this;
		this.cancel();
		if (draft) this.host.save(draft);
		this.host.select(this.#edge);
	}

	cancel() {
		this.#pressed = null;
		this.grip = null;
		this.aimed = null;
		this.draft = null;
	}

	key(event: KeyboardEvent, grip: { island: Spot } | { element: string }) {
		const direction = KEYS[event.key];
		if (!direction) return;
		event.preventDefault();
		const layout = this.host.layout();
		const { arrangement } = layout;
		const element = 'element' in grip ? grip.element : arrangement.find(({ spot }) => spot === grip.island)!.elements[0];
		const moved =
			'element' in grip
				? stepElement(arrangement, element, direction, this.host.targets(), document.dir === 'rtl')
				: stepIsland(arrangement, grip.island, direction, this.host.targets());
		this.host.save(rearranged(layout, moved, edgeOf(islandOf(arrangement, element)!.spot)));
		this.host.select(edgeOf(islandOf(moved, element)!.spot));
	}

	#local(event: PointerEvent) {
		const origin = this.host.screen().getBoundingClientRect();
		return { x: event.clientX - origin.x, y: event.clientY - origin.y };
	}

	#aim(grip: Grip, x: number, y: number): Layout {
		const layout = this.host.layout();
		const { arrangement } = layout;
		const { clientWidth: width, clientHeight: height } = this.host.screen();
		const reach = Math.min(width, height) * REACH;
		if ('bar' in grip) {
			this.#edge = edgeNear({ width, height }, x, y, reach) ?? grip.bar;
			return this.#edge === grip.bar ? layout : moveBar(layout, grip.bar, this.#edge);
		}
		const spot = spotNear(this.host.targets(), x, y, reach);
		if ('island' in grip) {
			this.aimed = spot;
			this.#edge = edgeOf(spot ?? grip.island);
			return spot ? rearranged(layout, moveIsland(arrangement, grip.island, spot), edgeOf(grip.island)) : layout;
		}
		const home = edgeOf(islandOf(arrangement, grip.element)!.spot);
		const island = this.host.islands().find(({ box }) => within(box, x, y, AROUND_ISLAND));
		this.aimed = island ? null : spot;
		const to = island?.spot ?? spot;
		this.#edge = to ? edgeOf(to) : home;
		if (!to) return layout;
		return rearranged(layout, moveElement(arrangement, grip.element, to, island ? this.#indexIn(island.spot, grip.element, x, y) : Infinity), home);
	}

	#indexIn(spot: Spot, element: string, x: number, y: number) {
		const along = isVerticalEdge(edgeOf(spot)) ? y : x;
		return this.host.middles(spot).filter((other) => other.element !== element && other.middle < along).length;
	}
}

function within({ x, y, width, height }: Box, px: number, py: number, around: number) {
	return px >= x - around && px < x + width + around && py >= y - around && py < y + height + around;
}
