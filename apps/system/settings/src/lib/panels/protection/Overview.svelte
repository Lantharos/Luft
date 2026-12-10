<script lang="ts" module>
	export type Page = 'encryption' | 'keyring' | 'remote-login' | 'secure-boot' | 'sharing' | 'protections';
</script>

<script lang="ts">
	import HardDrive from '@luft/symbols/icons/hard-drive';
	import KeyRound from '@luft/symbols/icons/key-round';
	import MonitorUp from '@luft/symbols/icons/monitor-up';
	import ShieldCheck from '@luft/symbols/icons/shield-check';
	import TerminalSquare from '@luft/symbols/icons/square-terminal';
	import { t } from '@luft/i18n';
	import MoreButton from '#lib/components/tiles/MoreButton.svelte';
	import NavGrid from '#lib/components/tiles/NavGrid.svelte';
	import NavTile from '#lib/components/tiles/NavTile.svelte';
	import AccessSection from './privacy/AccessSection.svelte';
	import CleanupSection from './privacy/CleanupSection.svelte';
	import CrashReports from './privacy/CrashReports.svelte';
	import HistorySection from './privacy/HistorySection.svelte';
	import LockSection from './privacy/LockSection.svelte';
	import LookupsSection from './privacy/LookupsSection.svelte';
	import SafetyHero from './SafetyHero.svelte';
	import { encryptionSummary } from './security/encryption/describe';
	import { protection } from './security/keyring/describe';
	import type { KeyringState } from './security/keyring/state.svelte';
	import { remoteLoginSummary } from './security/remote/describe';
	import type { RemoteLoginState } from './security/remote/state.svelte';
	import type { SecurityState } from './security/state.svelte';
	import { summarize } from './security/summary';

	interface Props {
		security: SecurityState;
		keyring: KeyringState;
		remote: RemoteLoginState;
		onopen: (page: Page) => void;
	}

	let { security, keyring, remote, onopen }: Props = $props();

	let summary = $derived(security.trust && summarize(security.trust, security.firmwareUpdates));
	let protections = $derived(Boolean(security.trust || security.host || security.firmwareUpdates || security.usb));

	function keyringSummary() {
		const current = keyring.current;
		if (current === null) return t('settings-passwords-not-running');
		if (!current) return undefined;
		return current.locked ? t('settings-passwords-locked') : protection(current);
	}
</script>

{#if summary}
	<SafetyHero {summary} onsecureboot={() => onopen('secure-boot')} />
{/if}

<NavGrid>
	{#if security.trust?.disk.device}
		<NavTile
			title={t('settings-encryption')}
			icon={HardDrive}
			tint="protection"
			value={encryptionSummary(security.trust.disk, security.trust.startup.withoutKey)}
			onclick={() => onopen('encryption')}
		/>
	{/if}
	<NavTile title={t('settings-passwords-title')} icon={KeyRound} tint="protection" value={keyringSummary()} onclick={() => onopen('keyring')} />
	{#if remote.current}
		<NavTile title={t('settings-remote-login')} icon={TerminalSquare} tint="protection" value={remoteLoginSummary(remote.current)} onclick={() => onopen('remote-login')} />
	{/if}
	<NavTile title={t('settings-sharing')} icon={MonitorUp} tint="protection" onclick={() => onopen('sharing')} />
	{#if protections}
		<NavTile title={t('settings-security-protections')} icon={ShieldCheck} tint="protection" onclick={() => onopen('protections')} />
	{/if}
</NavGrid>

<AccessSection />
<LockSection />

<MoreButton title={t('settings-privacy-more')}>
	<LookupsSection />
	<CrashReports />
	<HistorySection />
	<CleanupSection />
</MoreButton>
