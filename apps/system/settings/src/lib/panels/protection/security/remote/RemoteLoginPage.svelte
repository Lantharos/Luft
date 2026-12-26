<script lang="ts">
	import Fingerprint from '@luft/symbols/icons/fingerprint-pattern';
	import Lock from '@luft/symbols/icons/lock';
	import TerminalSquare from '@luft/symbols/icons/square-terminal';
	import { t } from '@luft/i18n';
	import { ConfirmDialog, errorText, Switch } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { RemoteLogin } from '#lib/bindings.js';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import CopyField from '#lib/components/values/CopyField.svelte';
	import { policy } from '#lib/state/policy.svelte.js';
	import { remoteLoginSummary } from './describe';
	import HostKeysDialog from './HostKeysDialog.svelte';
	import KeyCards from './KeyCards.svelte';
	import ReachCards from './ReachCards.svelte';
	import type { RemoteLoginState } from './state.svelte';
	import WhoCanConnect from './WhoCanConnect.svelte';

	type Warning = 'turn-on' | 'passwords' | 'public';

	interface Props {
		remote: RemoteLoginState;
		current: RemoteLogin;
		privateHomes: boolean | undefined;
		onclose: () => void;
	}

	let { remote, current, privateHomes, onclose }: Props = $props();

	let warning = $state<Warning | null>(null);
	let checking = $state(false);
	let busy = $state(false);
	let error = $state('');

	let command = $derived(`ssh ${remote.me?.userName ?? ''}@${current.hostname}.local`);

	const WAIT_FOR_PERSON = { timeoutMs: 300_000 };

	const WARNINGS: Record<Warning, { title: string; description: string; action: string; run: () => Promise<unknown> }> = {
		'turn-on': {
			title: 'settings-remote-login-turn-on-title',
			description: 'settings-remote-login-turn-on-description',
			action: 'settings-protection-turn-on',
			run: () => commands.remoteLoginSetEnabled({ on: true }, WAIT_FOR_PERSON)
		},
		passwords: {
			title: 'settings-remote-login-passwords-title',
			description: 'settings-remote-login-passwords-warning',
			action: 'settings-remote-login-passwords-allow',
			run: () => commands.remoteLoginSetPasswords({ on: true }, WAIT_FOR_PERSON)
		},
		public: {
			title: 'settings-remote-login-public-title',
			description: 'settings-remote-login-public-warning',
			action: 'settings-remote-login-public-allow',
			run: () => commands.remoteLoginSetPublic({ on: true }, WAIT_FOR_PERSON)
		}
	};

	async function run(change: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await change();
			await remote.refresh();
		} catch (reason) {
			error = errorText(reason);
		}
		busy = false;
	}

	function turn(on: boolean) {
		if (on) warning = 'turn-on';
		else void run(() => commands.remoteLoginSetEnabled({ on: false }));
	}

	async function warned(chosen: Warning) {
		await WARNINGS[chosen].run();
		await remote.refresh();
	}
</script>

<SubPage title={t('settings-page-remote-login')} {onclose}>
	<StateHero
		title={t('settings-remote-login')}
		detail={current.enabled ? remoteLoginSummary(current) : t('settings-remote-login.description')}
		icon={TerminalSquare}
		tint="protection"
	>
		{#snippet trailing()}
			{#if policy.current?.['remote-login'].allowed === false}
				<span class="flex items-center gap-1.5 text-[12.5px] text-[var(--text-muted)]"><Lock size={12} />{t('ui-row-managed')}</span>
			{:else}
				<Switch label={t('settings-remote-login')} checked={current.enabled} disabled={busy} onchange={turn} />
			{/if}
		{/snippet}
		{#if current.enabled}
			<CopyField text={command}>
				{#snippet extra()}
					<button type="button" class="plain-button" onclick={() => (checking = true)}><Fingerprint size={15} />{t('settings-remote-login-host-keys')}</button>
				{/snippet}
			</CopyField>
		{/if}
	</StateHero>

	{#if error}
		<p class="-mt-4 px-2 text-[13px] text-[var(--danger)]">{error}</p>
	{/if}

	{#if privateHomes}
		<p class="-mt-4 px-2 text-[13px] text-[var(--text-muted)]">{t('settings-remote-login-after-start')}</p>
	{/if}

	{#if current.enabled}
		<ReachCards {remote} />
		<KeyCards {remote} />
		<WhoCanConnect {remote} {current} {busy} {run} onwarn={(chosen) => (warning = chosen)} />
	{/if}
</SubPage>

{#if checking}
	<HostKeysDialog keys={current.hostKeys} onclose={() => (checking = false)} />
{/if}

{#if warning}
	{const chosen = $derived(warning)}
	<ConfirmDialog
		title={t(WARNINGS[chosen].title)}
		description={t(WARNINGS[chosen].description)}
		action={t(WARNINGS[chosen].action)}
		danger={chosen !== 'turn-on'}
		run={() => warned(chosen)}
		onclose={() => (warning = null)}
	/>
{/if}
