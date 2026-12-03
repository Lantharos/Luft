export const DEGREE = Math.PI / 180;
const QUARTER = Math.PI / 2;
const SNAP = 6 * DEGREE;
const STEP = 15 * DEGREE;
const EPSILON = 1e-6;
const TURN = Math.PI * 2;

export const DEAD_ZONE = 8 * DEGREE;

export function normalAngle(angle: number) {
	return angle - TURN * Math.round(angle / TURN);
}

export function snapped(angle: number) {
	const quarter = Math.round(angle / QUARTER) * QUARTER;
	return Math.abs(angle - quarter) < SNAP ? quarter : angle;
}

export function stepped(angle: number, direction: 1 | -1) {
	const steps = angle / STEP;
	const next = direction > 0 ? Math.floor(steps + EPSILON) + 1 : Math.ceil(steps - EPSILON) - 1;
	return snapped(next * STEP);
}

export function degrees(angle: number) {
	return Math.round(angle / DEGREE);
}
