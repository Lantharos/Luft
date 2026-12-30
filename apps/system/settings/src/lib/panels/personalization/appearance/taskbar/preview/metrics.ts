import type { Shape } from '@luft/taskbar';
import type { paintFor } from '../paint';
import { SIZE_DETENTS } from '../../../../../../../adler/taskbar/options';

const HEIGHT = [18, 26, 31, 36];
const BUTTON = [15, 22, 26, 31];
const ICON = [11, 14, 16, 20];
const PLATE = [14, 14, 18, 22];
const FLAT_INSET = 0.25;

export interface PreviewMetrics {
	height: number;
	button: number;
	icon: number;
	plate: number;
}

function atSize(values: number[], size: number) {
	const next = Math.max(1, SIZE_DETENTS.findIndex((detent) => size <= detent));
	const [from, to] = [SIZE_DETENTS[next - 1], SIZE_DETENTS[next]];
	return Math.round(values[next - 1] + ((values[next] - values[next - 1]) * (size - from)) / (to - from));
}

export function metricsAt(size: number): PreviewMetrics {
	return { height: atSize(HEIGHT, size), button: atSize(BUTTON, size), icon: atSize(ICON, size), plate: atSize(PLATE, size) };
}

export const paddingOf = ({ height, button }: PreviewMetrics) => (height - button) / 2;

export const insetOf = (metrics: PreviewMetrics, shape: Shape) => (shape === 'bar' ? metrics.height * FLAT_INSET : paddingOf(metrics));

export function paintStyle({ surface, backdrop, ink, focused }: ReturnType<typeof paintFor>) {
	return `--surface:${surface};--backdrop:${backdrop};--ink:${ink};--focused:${focused}`;
}

export function barStyle(metrics: PreviewMetrics, paint: ReturnType<typeof paintFor>) {
	const pad = paddingOf(metrics);
	return `${paintStyle(paint)};--pad:${pad}px;--radius:${8 + pad}px`;
}
