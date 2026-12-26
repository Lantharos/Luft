<script lang="ts">
	import Network from '@luft/symbols/icons/network';
	import { t } from '@luft/i18n';
	import { ago, ConfirmDialog } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { SshSession } from '#lib/bindings.js';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import ValueChips from '#lib/components/values/ValueChips.svelte';
	import type { RemoteLoginState } from './state.svelte';

	let { remote }: { remote: RemoteLoginState } = $props();

	const WAIT_FOR_PERSON = { timeoutMs: 300_000 };

	let disconnecting = $state<SshSession | null>(null);

	async function disconnect(session: SshSession) {
		await commands.remoteLoginDisconnect({ id: session.id }, WAIT_FOR_PERSON);
		await remote.refreshSessions();
	}
</script>

{#if remote.addresses.length || remote.sessions.length}
	<Dash>
		{#if remote.addresses.length}
			{const [first, ...rest] = $derived(remote.addresses)}
			<Card title={t('settings-remote-login-reachable')} icon={Network} span={3}>
				<BigValue value={first} mono />
				{#if rest.length}
					<div class="mt-auto">
						<ValueChips title={t('settings-remote-login-addresses')} values={rest} />
					</div>
				{/if}
			</Card>
		{/if}
		{#each remote.sessions as session (session.id)}
			<Card span={3}>
				<div class="flex items-center gap-2 text-[13px] text-[var(--text-muted)]">
					<span class="live"></span>
					{t('settings-remote-login-sessions')}
				</div>
				<span class="truncate text-[17px] font-semibold" data-selectable>{t('settings-remote-login-session', { account: session.account, address: session.address })}</span>
				<div class="mt-auto flex items-center gap-3">
					<span class="flex-1 truncate text-[13px] text-[var(--text-muted)]">{t('settings-remote-login-session-since', { when: ago(session.since) })}</span>
					<button type="button" class="button" onclick={() => (disconnecting = session)}>{t('settings-remote-login-disconnect')}</button>
				</div>
			</Card>
		{/each}
	</Dash>
{/if}

{#if disconnecting}
	{const session = $derived(disconnecting)}
	<ConfirmDialog
		title={t('settings-remote-login-disconnect-title', { account: session.account, address: session.address })}
		description={t('settings-remote-login-disconnect-description')}
		action={t('settings-remote-login-disconnect')}
		danger
		run={() => disconnect(session)}
		onclose={() => (disconnecting = null)}
	/>
{/if}

<style>
	.live {
		width: 9px;
		height: 9px;
		flex: none;
		border-radius: var(--radius-pill);
		background: var(--success);
		box-shadow: 0 0 0 4px color-mix(in oklab, var(--success) 22%, transparent);
	}
</style>
