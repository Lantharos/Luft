<script lang="ts">
	import RefreshCw from '@luft/symbols/icons/refresh-cw';
	import Store from '@luft/symbols/icons/store';
	import { t } from '@luft/i18n';
	import { commands } from '#lib/bindings.js';
	import type { About } from '#lib/bindings.js';
	import NavGrid from '#lib/components/tiles/NavGrid.svelte';
	import NavTile from '#lib/components/tiles/NavTile.svelte';
	import ManagedTile from '../organization/ManagedTile.svelte';
	import { openApps } from '../updates/api';
	import { useUpdateSettings } from '../updates/settings.svelte';
	import ComputerHero from './ComputerHero.svelte';
	import Specs from './Specs.svelte';
	import SystemMore from './SystemMore.svelte';

	let { onupdates }: { onupdates: () => void } = $props();

	const settings = useUpdateSettings();

	let about = $state<About | null>(null);

	let apps = $state<number | null>(null);

	const load = async () => void (about = await commands.about());

	const countUpdates = async () => void (apps = await commands.updatesApps());

	void load();
	void countUpdates();
</script>

<svelte:window onfocus={countUpdates} />

{#if about}
	<ComputerHero {about} onrenamed={load} />
	<Specs {about} />
{/if}

<NavGrid>
	<NavTile title={t('settings-page-update-settings')} icon={RefreshCw} tint="system" value={settings.summary} alert={settings.firmware.length > 0} onclick={onupdates} />
	<NavTile title={t('settings-updates-app-updates')} icon={Store} tint="system" value={apps === null ? null : t('settings-updates-apps-count', { count: apps })} onclick={openApps} />
	<ManagedTile />
</NavGrid>

{#if about}
	<SystemMore {about} />
{/if}
