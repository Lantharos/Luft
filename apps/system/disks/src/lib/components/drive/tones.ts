import type { Drive } from '#lib/bindings.js';

const TONES = ['var(--accent)', 'var(--tertiary)', 'var(--secondary)'];

export function tones(drive: Drive) {
	const volumes = drive.segments.filter((segment) => segment.kind === 'volume');
	return new Map(volumes.map((volume, index) => [volume.block, TONES[index % TONES.length]]));
}
