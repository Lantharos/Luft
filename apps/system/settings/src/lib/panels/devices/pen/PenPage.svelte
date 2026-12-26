<script lang="ts">
	import Hand from '@luft/symbols/icons/hand';
	import { t } from '@luft/i18n';
	import { commands, events } from '#lib/bindings.js';
	import type { Monitor, PenDevice, PowerDevice, PowerState } from '#lib/bindings.js';
	import { percent } from '#lib/format.js';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import Meter from '#lib/components/cards/Meter.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { hardware } from '#lib/state/hardware.svelte.js';
	import { PEN_KEYS, PEN_SCHEMA, type PenSettings } from './actions';
	import ButtonsSection from './ButtonsSection.svelte';
	import FeelCard from './FeelCard.svelte';
	import TabletCards from './TabletCards.svelte';

	let { onclose }: { onclose: () => void } = $props();

	const pen = useSettings<PenSettings>(PEN_SCHEMA, PEN_KEYS);

	let devices = $state<PenDevice[]>([]);
	let batteries = $state<PowerDevice[]>([]);
	let monitors = $state<Monitor[]>([]);
	let notes = $state(false);

	let feelSpan = $derived(batteries.length ? 2 : 3);
	let tablets = $derived(devices.filter((device) => device.kind === 'tablet'));
	let choices = $derived({ notes, tablet: tablets.length > 0 });

	async function load() {
		devices = await commands.penDevices();
		notes = await commands.penNotesInstalled();
		monitors = (await commands.displayState()).monitors;
	}

	$effect(() => {
		void hardware.present;
		void load();
	});

	const pensIn = (state: PowerState) => (batteries = state.devices.filter((device) => device.kind === 'pen'));

	$effect(() => {
		void commands.powerState().then(pensIn);
		return events.powerChanged(pensIn);
	});
</script>

<svelte:window onfocus={load} />

<SubPage title={t('settings-page-pen')} {onclose}>
	<OptionTiles
		title={t('settings-pen-hand')}
		options={[
			{ value: 'left', label: t('settings-pen-hand-left') },
			{ value: 'right', label: t('settings-pen-hand-right') }
		]}
		value={pen.values.hand ?? 'right'}
		onchange={(hand) => pen.set('hand', hand)}
	>
		{#snippet visual(option)}
			<span class={{ '-scale-x-100': option.value === 'left' }}><Hand size={26} /></span>
		{/snippet}
	</OptionTiles>

	<Dash>
		<FeelCard title={t('settings-pen-tip-feel')} span={feelSpan} curve={pen.values['pressure-curve']} onchange={(curve) => pen.set('pressure-curve', curve)} />
		<FeelCard title={t('settings-pen-eraser-feel')} span={feelSpan} curve={pen.values['eraser-pressure-curve']} onchange={(curve) => pen.set('eraser-pressure-curve', curve)} />
		{#each batteries as battery (battery.id)}
			<Card title={t('settings-pen-battery')} span={2}>
				{#snippet action()}{#if battery.charging}<span class="text-[var(--success)]">{t('settings-pen-battery-charging')}</span>{/if}{/snippet}
				<BigValue value={percent(battery.level / 100)} />
				<Meter level={battery.level / 100} />
			</Card>
		{/each}
	</Dash>

	<ButtonsSection {pen} {choices} />

	{#if tablets.length}
		<Group title={t('settings-pen-tablets')}>
			<Dash>
				{#each tablets as tablet (tablet.id)}
					<TabletCards {tablet} {monitors} />
				{/each}
			</Dash>
		</Group>
	{/if}
</SubPage>
