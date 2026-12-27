import {
	edgeNear,
	edgeOf,
	islandOf,
	isVerticalEdge,
	joinElement,
	moveBar,
	moveIsland,
	rearranged,
	splitElement,
	spotNear,
	stepElement,
	stepIsland,
	type Arrangement,
	type Box,
	type Direction,
	type Drop,
	type Edge,
	type Island,
	type IslandBox,
	type Layout,
	type Spot
} from '@luft/ui/taskbar';

const THRESHOLD = 4;
const AROUND = 6;
const BESIDE = 32;
const REACH = 0.3;
const KEYS: Record<string, Direction> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export interface ShownIsland extends Island {
	box: Box;
}

export type Grip = { bar: Edge } | { island: string } | { element: string };

export interface ArrangingHost {
	layout(): Layout;
	islands(): ShownIsland[];
	targets(): IslandBox[];
	screen(): HTMLElement;
	boxOf(element: string): Box;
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

	key(event: KeyboardEvent, grip: { island: string } | { element: string }) {
		const direction = KEYS[event.key];
		if (!direction) return;
		event.preventDefault();
		const layout = this.host.layout();
		const { arrangement } = layout;
		const element = 'element' in grip ? grip.element : grip.island;
		const moved =
			'element' in grip
				? stepElement(arrangement, element, direction, {
						targets: this.host.targets(),
						rightToLeft: document.dir === 'rtl',
						separate: (edge) => layout.bars[edge].shape === 'separate'
					})
				: stepIsland(arrangement, element, direction, this.host.targets());
		this.host.save(rearranged(layout, moved, edgeOf(islandOf(arrangement, element)!.spot)));
		this.host.select(edgeOf(islandOf(moved, element)!.spot));
	}

	#local(event: PointerEvent) {
		const origin = this.host.screen().getBoundingClientRect();
		return { x: event.clientX - origin.x, y: event.clientY - origin.y };
	}

	#aim(grip: Grip, x: number, y: number): Layout {
		const layout = this.host.layout();
		const { clientWidth: width, clientHeight: height } = this.host.screen();
		const reach = Math.min(width, height) * REACH;
		if ('bar' in grip) {
			this.#edge = edgeNear({ width, height }, x, y, reach) ?? grip.bar;
			return this.#edge === grip.bar ? layout : moveBar(layout, grip.bar, this.#edge);
		}
		const element = 'element' in grip ? grip.element : grip.island;
		const home = edgeOf(islandOf(layout.arrangement, element)!.spot);
		const moved = 'element' in grip ? this.#aimElement(layout, element, x, y, reach) : this.#aimIsland(layout, element, x, y, reach);
		this.#edge = edgeOf(islandOf(moved, element)!.spot);
		return rearranged(layout, moved, home);
	}

	#aimElement({ arrangement }: Layout, element: string, x: number, y: number, reach: number): Arrangement {
		const shown = this.host.islands();
		const others = shown.map((island) => ({ ...island, elements: island.elements.filter((other) => other !== element) })).filter(({ elements }) => elements.length);
		const over = others.find(({ spot, box }) => within(box, x, y, this.#separate(spot) ? 0 : AROUND, spot));
		if (over) {
			this.aimed = null;
			return this.#joined(arrangement, element, over, x, y);
		}
		const alone = shown.find(({ elements }) => elements.length === 1 && elements[0] === element);
		if (alone && this.#separate(alone.spot) && within(alone.box, x, y, BESIDE, alone.spot)) {
			this.aimed = null;
			return (this.draft ?? this.host.layout()).arrangement;
		}
		const drop = this.#dropAt(others, x, y, reach);
		if (!drop) return arrangement;
		if ('spot' in drop) return splitElement(arrangement, element, drop);
		const beside = others.find(({ elements }) => elements.includes(drop.beside))!;
		return this.#separate(beside.spot) ? splitElement(arrangement, element, drop) : this.#joined(arrangement, element, beside, x, y);
	}

	#aimIsland({ arrangement }: Layout, element: string, x: number, y: number, reach: number): Arrangement {
		const others = this.host.islands().filter(({ elements }) => !elements.includes(element));
		const drop = this.#dropAt(others, x, y, reach);
		return drop ? moveIsland(arrangement, element, drop) : arrangement;
	}

	#dropAt(others: ShownIsland[], x: number, y: number, reach: number): Drop | null {
		const near = others.filter(({ spot, box }) => within(box, x, y, BESIDE, spot)).sort((a, b) => gapTo(a, x, y) - gapTo(b, x, y))[0];
		const spot = near?.spot ?? spotNear(this.host.targets(), x, y, reach);
		const row = others.filter((island) => island.spot === spot);
		this.aimed = row.length ? null : spot;
		if (!spot) return null;
		if (!row.length) return { spot };
		const next = row.find(({ box }) => middleOf(box, spot) > alongAt(x, y, spot));
		return next ? { beside: next.elements[0], after: false } : { beside: row.at(-1)!.elements[0], after: true };
	}

	#joined(arrangement: Arrangement, element: string, { spot, elements }: ShownIsland, x: number, y: number): Arrangement {
		const at = alongAt(x, y, spot);
		const mirrored = !isVerticalEdge(edgeOf(spot)) && document.dir === 'rtl';
		const next = elements.find((other) => {
			const middle = middleOf(this.host.boxOf(other), spot);
			return mirrored ? middle < at : middle > at;
		});
		return next ? joinElement(arrangement, element, next, false) : joinElement(arrangement, element, elements.at(-1)!, true);
	}

	#separate(spot: Spot) {
		return (this.draft ?? this.host.layout()).bars[edgeOf(spot)].shape === 'separate';
	}
}

const alongAt = (x: number, y: number, spot: Spot) => (isVerticalEdge(edgeOf(spot)) ? y : x);

const middleOf = ({ x, y, width, height }: Box, spot: Spot) => (isVerticalEdge(edgeOf(spot)) ? y + height / 2 : x + width / 2);

function gapTo({ box, spot }: ShownIsland, x: number, y: number) {
	const length = isVerticalEdge(edgeOf(spot)) ? box.height : box.width;
	return Math.abs(alongAt(x, y, spot) - middleOf(box, spot)) - length / 2;
}

function within({ x, y, width, height }: Box, px: number, py: number, along: number, spot: Spot) {
	const [aroundX, aroundY] = isVerticalEdge(edgeOf(spot)) ? [AROUND, along] : [along, AROUND];
	return px >= x - aroundX && px < x + width + aroundX && py >= y - aroundY && py < y + height + aroundY;
}
