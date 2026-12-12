<script lang="ts">
	import BatteryMedium from '@luft/symbols/icons/battery-medium';
	import { i18n, t } from '@luft/i18n';
	import type { Battery } from '#lib/bindings.js';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Meter from '#lib/components/cards/Meter.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { percent } from '#lib/format.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import ChargeLimit from './ChargeLimit.svelte';
	import { wattHours } from '../format';

	let { battery }: { battery: Battery } = $props();

	const desktop = useSettings<{ 'show-battery-percentage': boolean }>('org.gnome.desktop.interface', ['show-battery-percentage']);

	let health = $derived(battery.capacity ? Math.min(battery.capacity.full / battery.capacity.design, 1) : null);
	let wear = $derived(
		[
			battery.capacity && t('settings-power-capacity', { full: wattHours(battery.capacity.full), design: wattHours(battery.capacity.design) }),
			battery.cycles.length && cycles(battery.cycles)
		]
			.filter(Boolean)
			.join(' · ')
	);

	function cycles(counts: number[]) {
		const number = new Intl.NumberFormat(i18n.formats);
		const list = new Intl.ListFormat(i18n.formats).format(counts.map((count) => number.format(count)));
		return t('settings-power-cycles', { cycles: list, count: counts[counts.length - 1] });
	}
</script>

<Dash>
	{#if wear}
		<Card title={t('settings-power-health')} span={6}>
			<div class="flex items-end gap-5">
				{#if health !== null}
					<BigValue value={percent(health)} />
				{/if}
				<span class="min-w-0 flex-1 truncate pb-1 text-[13px] text-[var(--text-muted)]">{wear}</span>
			</div>
			{#if health !== null}<Meter level={health} />{/if}
		</Card>
	{/if}
	<ToggleTile
		title={t('settings-power-show-percentage')}
		description={t('settings-power-show-percentage-description')}
		icon={BatteryMedium}
		checked={desktop.values['show-battery-percentage'] ?? false}
		onchange={(on) => desktop.set('show-battery-percentage', on)}
	/>
	{#if battery.limit}
		<ChargeLimit limit={battery.limit} />
	{/if}
</Dash>
