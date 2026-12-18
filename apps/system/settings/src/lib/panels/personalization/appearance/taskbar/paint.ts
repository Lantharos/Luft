import { appearance } from '@luft/ui';
import type { Look } from './options';

export function paintFor(look: Look) {
	const base = appearance.scheme === 'dark' ? 'var(--kestrel-dark-surface, #22211f)' : 'var(--kestrel-light-surface, #ecebe7)';
	const surfaces = {
		solid: base,
		transparent: 'transparent',
		accent: 'color-mix(in oklab, var(--accent) 38%, var(--card))',
		glass: `color-mix(in oklab, ${base} 64%, transparent)`
	};
	return {
		surface: surfaces[look],
		ink: 'var(--text)',
		focused: 'color-mix(in srgb, currentColor 14%, transparent)',
		backdrop: look === 'glass' || look === 'accent' ? 'blur(14px) saturate(1.2)' : 'none'
	};
}
