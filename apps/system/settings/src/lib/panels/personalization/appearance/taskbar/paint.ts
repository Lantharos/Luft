import { appearance } from '@luft/ui';
import type { GlassStyle } from '../glass/glass';
import { FADE, type Edge, type Look } from '@luft/ui/taskbar';

const FADE_STEPS = [0, 0.25, 0.5, 0.75, 1];

export function fadeToward(edge: Edge, dark: boolean) {
	const color = dark ? FADE.dark : FADE.light;
	return `linear-gradient(to ${edge}, ${FADE_STEPS.map((step) => `color-mix(in srgb, ${color} ${step ** 2 * 100}%, transparent) ${step * 100}%`).join(', ')})`;
}

export function paintFor(look: Look, material: GlassStyle, frost: number) {
	const base = appearance.scheme === 'dark' ? 'var(--luft-dark-surface, #22211f)' : 'var(--luft-light-surface, #ecebe7)';
	const tint = { luca: 64, maris: 86, rina: 30 };
	const blur = { luca: 14, maris: 24, rina: 14 * frost };
	const radius = look === 'glass' ? blur[material] : look === 'accent' ? 14 : 0;
	const surfaces = {
		solid: base,
		gradient: 'transparent',
		transparent: 'transparent',
		accent: 'color-mix(in oklab, var(--accent) 38%, var(--card))',
		glass: `color-mix(in oklab, ${base} ${tint[material]}%, transparent)`
	};
	return {
		surface: surfaces[look],
		ink: 'var(--text)',
		focused: 'color-mix(in srgb, currentColor 14%, transparent)',
		backdrop: radius ? `blur(${radius}px) saturate(1.2)` : 'none'
	};
}
