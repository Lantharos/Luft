<script lang="ts">
	import { i18n, t } from '@luft/i18n';
	import { Row, Section, Switch } from '@luft/ui';
	import type { Battery } from '#lib/bindings.js';
	import { percent } from '#lib/format.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import ChargeLimit from './ChargeLimit.svelte';
	import { wattHours } from '../format';

	let { battery }: { battery: Battery } = $props();

	const desktop = useSettings<{ 'show-battery-percentage': boolean }>('org.gnome.desktop.interface', ['show-battery-percentage']);

	let health = $derived(battery.capacity ? battery.capacity.full / battery.capacity.design : null);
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

<Section title={t('settings-power-battery')}>
	{#if wear}
		<Row title={t('settings-power-health')} description={wear}>
			{#if health !== null}
				<span class="tabular-nums">{percent(Math.min(health, 1))}</span>
			{/if}
		</Row>
	{/if}
	<Row title={t('settings-power-show-percentage')} description={t('settings-power-show-percentage-description')}>
		<Switch
			label={t('settings-power-show-percentage')}
			checked={desktop.values['show-battery-percentage'] ?? false}
			onchange={(on) => desktop.set('show-battery-percentage', on)}
		/>
	</Row>
	{#if battery.limit}
		<ChargeLimit limit={battery.limit} />
	{/if}
</Section>
