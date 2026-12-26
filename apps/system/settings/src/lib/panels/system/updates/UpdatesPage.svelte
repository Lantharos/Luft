<script lang="ts">
	import Calendar from '@luft/symbols/icons/calendar';
	import Download from '@luft/symbols/icons/download';
	import RefreshCw from '@luft/symbols/icons/refresh-cw';
	import Sun from '@luft/symbols/icons/sun';
	import { t } from '@luft/i18n';
	import type { Component } from 'svelte';
	import type { Schedule } from '#lib/bindings.js';
	import Dash from '#lib/components/cards/Dash.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { policy } from '#lib/state/policy.svelte.js';
	import { updates } from '#lib/state/updates.svelte.js';
	import FirmwareCards from './FirmwareCards.svelte';
	import ChannelCard from './image/ChannelCard.svelte';
	import VersionCards from './image/VersionCards.svelte';
	import { SCHEDULES, useUpdateSettings } from './settings.svelte';

	let { onclose }: { onclose: () => void } = $props();

	const settings = useUpdateSettings();
	const ICONS: Record<Schedule, Component> = { daily: Sun, weekly: Calendar, never: RefreshCw };

	let failure = $state<string | null>(null);

	let system = $derived(updates.overview?.system ?? null);
	let options = $derived((Object.keys(SCHEDULES) as Schedule[]).map((value) => ({ value, label: t(SCHEDULES[value]) })));

	async function attempt(action: () => Promise<unknown>) {
		failure = null;
		await action().catch((reason) => (failure = String(reason)));
	}
</script>

<SubPage title={t('settings-page-update-settings')} {onclose}>
	{#if settings.preferences}
		{const preferences = $derived(settings.preferences)}
		<OptionTiles
			title={t('settings-updates-look')}
			{options}
			value={preferences.schedule}
			disabled={policy.current?.updates.schedule != null}
			onchange={(schedule) => settings.change({ schedule })}
		>
			{#snippet visual(option)}
				{const Icon = $derived(ICONS[option.value])}
				<Icon size={26} />
			{/snippet}
		</OptionTiles>
		<Dash>
			<ToggleTile
				title={t('settings-updates-background')}
				description={t('settings-updates-background-description')}
				icon={Download}
				span={6}
				checked={preferences.download}
				disabled={preferences.schedule === 'never'}
				locked={policy.current?.updates.download != null}
				onchange={(download) => settings.change({ download })}
			/>
		</Dash>
	{/if}

	{#if system}
		<Dash>
			{#if system.channel}
				<ChannelCard choice={system.channel} activity={updates.activity} {attempt} />
			{/if}
			<VersionCards overview={system} activity={updates.activity} {attempt} />
		</Dash>
	{/if}

	{#if failure}
		<p class="-mt-4 px-2 text-[13px] text-[var(--danger)]">{failure}</p>
	{/if}

	{#if settings.firmware.length}
		<FirmwareCards devices={settings.firmware} activity={updates.activity} />
	{/if}
</SubPage>
