import type { TouchpadRotateEvent } from '@lantharos/sabine';
import { DEAD_ZONE, DEGREE, normalAngle, snapped } from './turning';
import type { Viewport } from './viewport.svelte';

const LINE = 40;
const ZOOM_SPEED = 0.0025;
const TOUCHPAD_GESTURE_GAP_MS = 150;

type Point = { x: number; y: number };

export interface NavigationOptions {
	fingerPans: boolean;
	rotates: boolean;
}

interface Pinch {
	distance: number;
	center: Point;
	scale: number;
	turn: number;
	angle: number;
	turning: boolean;
}

interface TouchpadTurn {
	turned: number;
	angle: number;
	turning: boolean;
	at: number;
}

export class Navigation {
	spaceHeld = false;
	#drag: { id: number; x: number; y: number } | null = null;
	#touches = new Map<number, Point>();
	#pinch: Pinch | null = null;
	#touchpadTurn: TouchpadTurn | null = null;

	constructor(
		private readonly element: HTMLElement,
		private readonly viewport: Viewport,
		private readonly options: NavigationOptions
	) {}

	local(event: { clientX: number; clientY: number }): Point {
		const rect = this.element.getBoundingClientRect();
		return { x: event.clientX - rect.left, y: event.clientY - rect.top };
	}

	wheel = (event: WheelEvent) => {
		event.preventDefault();
		const unit = event.deltaMode === 1 ? LINE : 1;
		const { x, y } = this.local(event);
		if (event.ctrlKey || event.metaKey) {
			this.viewport.zoomBy(Math.exp(-event.deltaY * unit * ZOOM_SPEED * (event.deltaMode === 1 ? 1 : 1.6)), x, y);
			return;
		}
		const dx = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
		const dy = event.shiftKey && !event.deltaX ? 0 : event.deltaY;
		this.viewport.panBy(-dx * unit, -dy * unit);
	};

	touchpadRotate = ({ degrees, x, y }: TouchpadRotateEvent) => {
		if (!this.options.rotates) return;
		const rect = this.element.getBoundingClientRect();
		if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return;
		const now = performance.now();
		if (!this.#touchpadTurn || now - this.#touchpadTurn.at > TOUCHPAD_GESTURE_GAP_MS) {
			this.#touchpadTurn = { turned: 0, angle: this.viewport.angle, turning: false, at: now };
		}
		const turn = this.#touchpadTurn;
		turn.at = now;
		turn.turned += degrees * DEGREE;
		if (!turn.turning) {
			if (Math.abs(turn.turned) < DEAD_ZONE) return;
			turn.turning = true;
			turn.turned = 0;
		}
		this.viewport.rotateAt(snapped(normalAngle(turn.angle + turn.turned)), x - rect.left, y - rect.top);
	};

	get panning() {
		return this.#drag !== null || this.#touches.size > 0;
	}

	claims(event: PointerEvent) {
		if (event.pointerType === 'touch') return this.options.fingerPans || this.#touches.size > 0;
		return event.button === 1 || (event.button === 0 && this.spaceHeld);
	}

	adopt(touch: PointerEvent) {
		this.#touches.set(touch.pointerId, this.local(touch));
	}

	down(event: PointerEvent) {
		this.element.setPointerCapture(event.pointerId);
		if (event.pointerType === 'touch') {
			this.#touches.set(event.pointerId, this.local(event));
			this.#startPinch();
			return;
		}
		this.#drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
	}

	move(event: PointerEvent) {
		if (event.pointerType === 'touch' && this.#touches.has(event.pointerId)) {
			const before = this.#centroid();
			this.#touches.set(event.pointerId, this.local(event));
			if (this.#touches.size === 1) {
				const after = this.#centroid();
				this.viewport.panBy(after.x - before.x, after.y - before.y);
				return;
			}
			this.#pinchMove();
			return;
		}
		if (this.#drag?.id !== event.pointerId) return false;
		this.viewport.panBy(event.clientX - this.#drag.x, event.clientY - this.#drag.y);
		this.#drag = { ...this.#drag, x: event.clientX, y: event.clientY };
	}

	up(event: PointerEvent) {
		this.#touches.delete(event.pointerId);
		this.#startPinch();
		if (this.#drag?.id === event.pointerId) this.#drag = null;
	}

	#centroid(): Point {
		const points = [...this.#touches.values()];
		return { x: points.reduce((sum, point) => sum + point.x, 0) / points.length, y: points.reduce((sum, point) => sum + point.y, 0) / points.length };
	}

	#fingers() {
		const [a, b] = [...this.#touches.values()];
		return { spread: Math.hypot(a.x - b.x, a.y - b.y), turn: Math.atan2(b.y - a.y, b.x - a.x) };
	}

	#startPinch() {
		if (this.#touches.size < 2) return void (this.#pinch = null);
		const { spread, turn } = this.#fingers();
		this.#pinch = { distance: spread, center: this.#centroid(), scale: this.viewport.scale, turn, angle: this.viewport.angle, turning: false };
	}

	#pinchMove() {
		const pinch = this.#pinch;
		if (!pinch) return;
		const center = this.#centroid();
		const { spread, turn } = this.#fingers();
		this.viewport.panBy(center.x - pinch.center.x, center.y - pinch.center.y);
		this.viewport.zoomAt(pinch.scale * (spread / pinch.distance), center.x, center.y);
		pinch.center = center;
		if (!this.options.rotates) return;
		const turned = normalAngle(turn - pinch.turn);
		if (pinch.turning) return this.viewport.rotateAt(snapped(normalAngle(pinch.angle + turned)), center.x, center.y);
		if (Math.abs(turned) < DEAD_ZONE) return;
		pinch.turning = true;
		pinch.turn = turn;
	}
}
