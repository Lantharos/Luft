<script lang="ts">
	import { t } from '@luft/i18n';
	import { tooltip } from '@luft/ui';
	import { labels, parts, places, type Lock, type Part, type Place } from './lock.svelte';

	let { lock, onmove }: { lock: Lock; onmove: (part: Part) => void } = $props();
	const key = (part: Part) => `lock-screen-${part}-place` as const;
	const current = (part: Part) => lock.value[key(part)];

	function move(part: Part, position: Place) {
		onmove(part);
		const displaced = parts.find(item => current(item) === position);
		if (displaced === part) return;
		if (displaced) void lock.set(key(displaced), current(part));
		void lock.set(key(part), position);
	}
</script>

<div class="grid grid-cols-3 gap-2">
	{#each parts as part (part)}
		{const label = $derived(t(labels[part]))}
		<div class="flex flex-col items-center gap-3 rounded-[18px] bg-[var(--card)] py-4" role="radiogroup" aria-label={label}>
			<div class="grid w-3/4 grid-cols-3 gap-1">
				{#each places as place (place)}
					{const active = $derived(current(part) === place)}
					{const hint = $derived(t(labels[place]))}
					<button type="button" class="spot" role="radio" aria-label={hint} aria-checked={active}
						onclick={() => move(part, place)} {@attach tooltip(hint)}>
						{#if active}<span class="size-1.5 rounded-full bg-[var(--accent-text)]"></span>{/if}
					</button>
				{/each}
			</div>
			<span class="text-[13px] font-medium">{label}</span>
		</div>
	{/each}
</div>

<style>
	.spot {
		display: grid;
		aspect-ratio: 1.65;
		place-items: center;
		background: var(--control);
		border-radius: 6px;
	}
	.spot:nth-child(6) { grid-column: 1; }
	.spot:hover { background: var(--control-hover); }
	.spot[aria-checked='true'] { background: var(--accent); }
</style>
