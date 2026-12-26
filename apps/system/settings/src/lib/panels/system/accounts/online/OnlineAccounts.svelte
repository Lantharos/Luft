<script lang="ts">
	import { onDestroy } from 'svelte';
	import CloudOff from '@luft/symbols/icons/cloud-off';
	import { t } from '@luft/i18n';
	import { commands, events } from '#lib/bindings.js';
	import type { Account, OnlineAccounts } from '#lib/bindings.js';
	import AddTile from '#lib/components/cards/AddTile.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import SubscribeDialog from '../calendars/SubscribeDialog.svelte';
	import AccountCard from './AccountCard.svelte';
	import SignInDialog from './SignInDialog.svelte';

	let online = $state<OnlineAccounts | undefined>();
	let adding = $state(false);
	let subscribing = $state(false);
	let again = $state<Account | null>(null);

	const stop = events.accountsChanged((snapshot) => (online = { state: 'ready', snapshot }));
	onDestroy(stop);

	$effect(() => {
		if (app.section !== 'add' || online === undefined) return;
		app.section = null;
		adding = true;
	});

	void commands.accounts().then((next) => (online = next));
</script>

{#if online}
	<Group title={t('settings-accounts-online')}>
		<Dash>
			{#if online.state === 'ready'}
				{const snapshot = $derived(online.snapshot)}
				{#each snapshot.accounts as account (account.id)}
					<AccountCard {account} drive={snapshot.drives.find((drive) => drive.account === account.id)} onsigninagain={() => (again = account)} />
				{/each}
				<AddTile title={t('settings-page-add-account')} span={snapshot.accounts.length ? 2 : 6} onclick={() => (adding = true)} />
			{:else}
				<Card title={online.state === 'notInstalled' ? t('settings-accounts-unavailable') : online.state === 'refused' ? t('settings-accounts-refused') : t('settings-accounts-failed')} icon={CloudOff} span={6} alert>
					<p class="text-[13px] text-[var(--text-muted)]">
						{online.state === 'notInstalled'
							? t('settings-accounts-unavailable.description')
							: online.state === 'refused'
								? t('settings-accounts-refused.description')
								: online.error}
					</p>
				</Card>
			{/if}
		</Dash>
	</Group>
{/if}

{#if adding}
	<SignInDialog onclose={() => (adding = false)} onsubscribe={() => ((adding = false), (subscribing = true))} />
{/if}

{#if subscribing}
	<SubscribeDialog onclose={() => (subscribing = false)} />
{/if}

{#if again}
	<SignInDialog again={again} onclose={() => (again = null)} />
{/if}
