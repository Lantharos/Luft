<script lang="ts">
	import Download from '@luft/symbols/icons/download';
	import Gauge from '@luft/symbols/icons/gauge';
	import RefreshCw from '@luft/symbols/icons/refresh-cw';
	import Sparkles from '@luft/symbols/icons/sparkles';
	import UsersRound from '@luft/symbols/icons/users-round';
	import { t } from '@luft/i18n';
	import type { Metered, Profile } from '@luft/network';
	import Dash from '#lib/components/cards/Dash.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';

	const AUTOCONNECT: Record<Profile['kind'], string> = {
		wifi: 'settings-network-autoconnect-wifi',
		wired: 'settings-network-autoconnect-wired',
		vpn: 'settings-network-autoconnect-vpn',
		other: 'settings-network-autoconnect-other'
	};
	const METERED_ICONS = { automatic: Sparkles, yes: Gauge, no: Download };

	let { profile = $bindable() }: { profile: Profile } = $props();

	let physical = $derived(profile.kind === 'wired' || profile.kind === 'wifi');
	let meteredOptions = $derived<{ value: Metered; label: string }[]>([
		{ value: 'automatic', label: t('settings-network-metered-automatic') },
		{ value: 'yes', label: t('settings-network-metered-yes') },
		{ value: 'no', label: t('settings-network-metered-no') }
	]);
</script>

<Dash>
	{#if physical}
		<ToggleTile
			title={t('settings-network-autoconnect')}
			description={t(AUTOCONNECT[profile.kind])}
			icon={RefreshCw}
			checked={profile.autoconnect}
			onchange={(on) => (profile.autoconnect = on)}
		/>
	{/if}
	<ToggleTile
		title={t('settings-network-all-users')}
		description={t('settings-network-all-users.description')}
		icon={UsersRound}
		checked={profile.allUsers}
		onchange={(on) => (profile.allUsers = on)}
	/>
</Dash>

{#if physical}
	<OptionTiles title={t('settings-network-metered')} options={meteredOptions} value={profile.metered} onchange={(metered) => (profile.metered = metered)}>
		{#snippet visual(option)}
			{const Icon = $derived(METERED_ICONS[option.value])}
			<Icon size={26} />
		{/snippet}
	</OptionTiles>
{/if}
