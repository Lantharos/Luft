<script lang="ts">
	import { t } from '@luft/i18n';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import { percent } from '#lib/format.js';
	import { swatch } from '../describe';

	let { markers }: { markers: [name: string, level: number, color: string][] } = $props();

	const SOME_LEFT = -3;
</script>

<Group title={t('settings-printers-supplies')}>
	<Dash>
		{#each markers as [name, level, color] (name)}
			<Card title={name} span={2}>
				<div class="flex items-end gap-3.5">
					<span class="tank" style:--ink={swatch(color)}><i style:height="{Math.max(level, 0)}%"></i></span>
					{#if level >= 0}
						<BigValue value={percent(level / 100)} />
					{:else}
						<BigValue value={t(level === SOME_LEFT ? 'settings-printers-supply-some' : 'settings-printers-supply-unknown')} size="medium" />
					{/if}
				</div>
			</Card>
		{/each}
	</Dash>
</Group>

<style>
	.tank {
		display: flex;
		width: 18px;
		height: 40px;
		flex: none;
		align-items: flex-end;
		overflow: hidden;
		border-radius: 6px;
		background: var(--control);
	}

	i {
		width: 100%;
		background: var(--ink);
	}
</style>
