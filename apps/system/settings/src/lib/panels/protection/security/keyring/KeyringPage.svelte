<script lang="ts">
	import KeyRound from '@luft/symbols/icons/key-round';
	import { t } from '@luft/i18n';
	import { errorText } from '@luft/ui';
	import type { Access } from '#lib/bindings.js';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import AccessPage from './access/AccessPage.svelte';
	import { keyringAccess } from './api';
	import KeyringHero from './KeyringHero.svelte';
	import { Runner } from './runner.svelte';
	import SshKeys from './ssh/SshKeys.svelte';
	import type { KeyringState } from './state.svelte';
	import UnlockTiles from './UnlockTiles.svelte';

	interface Props {
		keyring: KeyringState;
		fingerprintReader: boolean;
		onclose: () => void;
	}

	let { keyring, fingerprintReader, onclose }: Props = $props();

	const runner = new Runner(() => keyring.load());

	let access = $state<Access | null>(null);
	let accessProblem = $state('');
	let unlocked = $derived(!!keyring.current && !keyring.current.locked);
	let latestAccessRequest = 0;

	$effect(() => {
		if (!unlocked) closeAccess();
	});

	function closeAccess() {
		latestAccessRequest++;
		access = null;
		accessProblem = '';
	}

	async function loadAccess() {
		const asked = ++latestAccessRequest;
		accessProblem = '';
		try {
			const loaded = await keyringAccess();
			if (asked === latestAccessRequest && unlocked) access = loaded;
		} catch (reason) {
			if (asked === latestAccessRequest) accessProblem = errorText(reason);
		}
	}
</script>

{#if access && unlocked}
	<AccessPage {access} problem={accessProblem} refresh={loadAccess} onclose={closeAccess} />
{:else}
	<SubPage title={t('settings-passwords-title')} {onclose}>
		{#if keyring.current === null}
			<StateHero title={t('settings-passwords-title')} detail={t('settings-passwords-not-running')} icon={KeyRound} tint="protection" />
		{:else if keyring.current}
			<KeyringHero keyring={keyring.current} {runner} />
			{#if runner.error || accessProblem}
				<p class="-mt-4 px-2 text-[13px] text-[var(--danger)]">{runner.error || accessProblem}</p>
			{/if}
			<UnlockTiles keyring={keyring.current} {fingerprintReader} {runner} onaccess={loadAccess} />

			{#if keyring.current.ssh}
				<SshKeys ssh={keyring.current.ssh} refresh={keyring.load} />
			{/if}
		{/if}
	</SubPage>
{/if}
