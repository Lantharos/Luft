import type { Matrix } from '#lib/gpu/matrix.js';
import { normalAngle, stepped } from './turning';

export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 64;
const FIT_MARGIN = 48;

export class Viewport {
	scale = $state(1);
	angle = $state(0);
	x = $state(0);
	y = $state(0);
	width = $state(0);
	height = $state(0);
	ratio = $state(1);
	onchange: () => void = () => {};
	#waiting: (() => void) | null = null;

	whenSized(run: () => void) {
		if (this.width) run();
		else this.#waiting = run;
	}

	get rotated() {
		return this.angle !== 0;
	}

	matrix(): Matrix {
		const { scale, ratio, angle } = this;
		const cos = Math.cos(angle) * scale * ratio;
		const sin = Math.sin(angle) * scale * ratio;
		return [cos, sin, -sin, cos, this.x * ratio, this.y * ratio];
	}

	toDocument(localX: number, localY: number): [number, number] {
		const cos = Math.cos(this.angle);
		const sin = Math.sin(this.angle);
		const dx = localX - this.x;
		const dy = localY - this.y;
		return [(cos * dx + sin * dy) / this.scale, (cos * dy - sin * dx) / this.scale];
	}

	toScreen(x: number, y: number): [number, number] {
		const cos = Math.cos(this.angle) * this.scale;
		const sin = Math.sin(this.angle) * this.scale;
		return [cos * x - sin * y + this.x, sin * x + cos * y + this.y];
	}

	resize(width: number, height: number, ratio: number) {
		const [centerX, centerY] = this.toDocument(this.width / 2, this.height / 2);
		const first = this.width === 0;
		this.width = width;
		this.height = height;
		this.ratio = ratio;
		if (!first) this.centerOn(centerX, centerY);
		this.#waiting?.();
		this.#waiting = null;
		this.onchange();
	}

	centerOn(x: number, y: number) {
		this.#pin(x, y, this.width / 2, this.height / 2);
	}

	fit(width: number, height: number, upscale = false) {
		const cos = Math.abs(Math.cos(this.angle));
		const sin = Math.abs(Math.sin(this.angle));
		const fitting = Math.min((this.width - FIT_MARGIN * 2) / (width * cos + height * sin), (this.height - FIT_MARGIN * 2) / (width * sin + height * cos));
		this.scale = Math.max(MIN_ZOOM, upscale ? fitting : Math.min(1, fitting));
		this.centerOn(width / 2, height / 2);
	}

	actualSize(width: number, height: number) {
		this.scale = 1 / this.ratio;
		this.centerOn(width / 2, height / 2);
	}

	zoomAt(scale: number, localX: number, localY: number) {
		const [x, y] = this.toDocument(localX, localY);
		this.scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
		this.#pin(x, y, localX, localY);
	}

	zoomBy(factor: number, localX = this.width / 2, localY = this.height / 2) {
		this.zoomAt(this.scale * factor, localX, localY);
	}

	rotateAt(angle: number, localX = this.width / 2, localY = this.height / 2) {
		const [x, y] = this.toDocument(localX, localY);
		this.angle = normalAngle(angle);
		this.#pin(x, y, localX, localY);
	}

	turn(direction: 1 | -1) {
		this.rotateAt(stepped(this.angle, direction));
	}

	panBy(dx: number, dy: number) {
		this.x += dx;
		this.y += dy;
		this.onchange();
	}

	#pin(x: number, y: number, localX: number, localY: number) {
		const cos = Math.cos(this.angle) * this.scale;
		const sin = Math.sin(this.angle) * this.scale;
		this.x = localX - (cos * x - sin * y);
		this.y = localY - (sin * x + cos * y);
		this.onchange();
	}
}
