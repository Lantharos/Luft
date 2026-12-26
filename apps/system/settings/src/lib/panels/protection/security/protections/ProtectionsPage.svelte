<script lang="ts">
	import CircuitBoard from '@luft/symbols/icons/circuit-board';
	import Microchip from '@luft/symbols/icons/microchip';
	import RefreshCw from '@luft/symbols/icons/refresh-cw';
	import ShieldAlert from '@luft/symbols/icons/shield-alert';
	import ShieldCheck from '@luft/symbols/icons/shield-check';
	import { t } from '@luft/i18n';
	import Dash from '#lib/components/cards/Dash.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import type { SecurityState } from '../state.svelte';
	import AntiCheatCard from './AntiCheatCard.svelte';
	import DeveloperToolsTile from './DeveloperToolsTile.svelte';
	import FirewallCard from './FirewallCard.svelte';
	import HardwareDialog from './HardwareDialog.svelte';
	import { levelSentence } from './hsi';
	import StartupCard from './StartupCard.svelte';
	import StatusCard from './StatusCard.svelte';
	import UsbCards from './UsbCards.svelte';

	interface Props {
		security: SecurityState;
		onsecureboot: () => void;
		onclose: () => void;
	}

	let { security, onsecureboot, onclose }: Props = $props();

	let detailing = $state(false);

	let updates = $derived(security.firmwareUpdates);
</script>

<SubPage title={t('settings-security-protections')} {onclose}>
	<Dash>
		{#if security.trust}
			{const trust = $derived(security.trust)}
			{#if trust.secureBoot === 'on' && (trust.signingKey.state === 'enrolled' || !trust.signingKey.available)}
				<StatusCard title={t('settings-security-secure-boot')} detail={t('settings-security-secure-boot-description')} icon={ShieldCheck} />
			{:else if trust.secureBoot === 'on'}
				<StatusCard title={t('settings-security-secure-boot')} detail={t('settings-secure-boot-not-set-up')} icon={ShieldAlert} alert onclick={onsecureboot} />
			{/if}
			<StartupCard key={trust.signingKey} startup={trust.startup} {onsecureboot} />
			{#if trust.tpm.usable}
				<StatusCard title={t('settings-security-chip')} detail={t('settings-security-chip-description')} icon={Microchip} />
			{/if}
		{/if}
		{#if security.host}
			<StatusCard title={t('settings-security-hardware')} detail={levelSentence(security.host)} icon={CircuitBoard} onclick={() => (detailing = true)} />
		{/if}
		{#if updates}
			<StatusCard
				title={t('settings-firmware-updates-ready')}
				detail={t('settings-firmware-updates-count', { count: updates })}
				icon={RefreshCw}
				alert
				onclick={() => app.open('system')}
			/>
		{/if}
		<FirewallCard />
	</Dash>

	{#if security.usb}
		<Dash>
			<UsbCards {security} usb={security.usb} />
		</Dash>
	{/if}

	<Dash>
		{#if security.trust}
			<AntiCheatCard antiCheat={security.trust.antiCheat} key={security.trust.signingKey} />
		{/if}
		<DeveloperToolsTile />
	</Dash>
</SubPage>

{#if detailing && security.host}
	<HardwareDialog host={security.host} onclose={() => (detailing = false)} />
{/if}
