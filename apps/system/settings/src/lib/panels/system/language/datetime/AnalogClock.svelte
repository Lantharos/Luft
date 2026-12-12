<script lang="ts">
	import { wallTime } from './zones';

	let { zone, now }: { zone: string; now: number } = $props();

	const TICKS = Array.from({ length: 12 }, (_, index) => index);

	let time = $derived(wallTime(zone, now));
	let minute = $derived(time.minute * 6);
	let hour = $derived((time.hour % 12) * 30 + time.minute / 2);
</script>

<svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
	<circle cx="48" cy="48" r="46" class="face" />
	{#each TICKS as tick (tick)}
		<rect x="47" y="7" width="2" height={tick % 3 ? 4 : 8} rx="1" class="tick" transform="rotate({tick * 30} 48 48)" />
	{/each}
	<rect x="46" y="24" width="4" height="26" rx="2" class="hand" transform="rotate({hour} 48 48)" />
	<rect x="46.75" y="14" width="2.5" height="36" rx="1.25" class="hand" transform="rotate({minute} 48 48)" />
	<circle cx="48" cy="48" r="4" class="pin" />
</svg>

<style>
	svg {
		flex: none;
	}

	.face {
		fill: color-mix(in oklab, var(--ink) 6%, transparent);
	}

	.tick {
		fill: var(--text-muted);
	}

	.hand {
		fill: var(--text);
	}

	.pin {
		fill: var(--accent);
	}
</style>
