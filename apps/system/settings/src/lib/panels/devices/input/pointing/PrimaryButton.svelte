<script lang="ts">
	import { t } from '@luft/i18n';
	import Card from '#lib/components/cards/Card.svelte';

	interface Props {
		left: boolean;
		onchange: (left: boolean) => void;
	}

	let { left, onchange }: Props = $props();

	let sides = $derived([
		{ left: true, label: t('settings-mouse-primary-button-left') },
		{ left: false, label: t('settings-mouse-primary-button-right') }
	]);
</script>

<Card title={t('settings-mouse-primary-button')} span={2}>
	<div class="flex items-center gap-4" role="radiogroup" aria-label={t('settings-mouse-primary-button')}>
		<div class="mouse">
			{#each sides as side (side.left)}
				<button type="button" role="radio" class={['half', { chosen: side.left === left }]} aria-checked={side.left === left} aria-label={side.label} onclick={() => onchange(side.left)}></button>
			{/each}
		</div>
		<span class="text-[17px] font-semibold">{left ? sides[0].label : sides[1].label}</span>
	</div>
</Card>

<style>
	.mouse {
		display: grid;
		width: 40px;
		height: 58px;
		flex: none;
		grid-template-columns: 1fr 1fr;
		grid-template-rows: 24px 1fr;
		gap: 2px;
		overflow: hidden;
		border-radius: 20px 20px 18px 18px;
		background: var(--control);
	}

	.mouse::after {
		content: '';
		grid-column: 1 / -1;
		background: var(--control-hover);
	}

	.half {
		background: var(--control-hover);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.half:hover:not(.chosen) {
		background: color-mix(in oklab, var(--accent) 35%, var(--control-hover));
	}

	.half.chosen {
		background: var(--accent);
	}
</style>
