<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, TextField } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Users } from '#lib/bindings.js';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import FingerprintCard from './FingerprintCard.svelte';
	import OthersCard from './OthersCard.svelte';
	import PasswordDialog from './PasswordDialog.svelte';
	import ProfileHero from './ProfileHero.svelte';
	import SignInCards from './signIn/SignInCards.svelte';
	import { choosePicture } from './api';

	let accounts = $state<Users | null>(null);
	let version = $state(0);
	let problem = $state('');
	let renaming = $state(false);
	let changingPassword = $state(false);
	let draft = $state('');
	let renameError = $state('');

	async function load() {
		accounts = await commands.users();
		version += 1;
	}

	async function attempt(change: () => Promise<unknown>) {
		problem = '';
		try {
			await change();
		} catch (reason) {
			problem = String(reason);
		}
		await load();
	}

	function startRename() {
		draft = accounts?.me.realName ?? '';
		renameError = '';
		renaming = true;
	}

	async function saveName() {
		try {
			await commands.usersRename({ name: draft });
			renaming = false;
			await load();
		} catch (reason) {
			renameError = String(reason);
		}
	}

	void load();
</script>

{#if accounts}
	{const me = $derived(accounts.me)}
	<Dash>
		<ProfileHero
			{me}
			{version}
			alone={!accounts.others.length}
			onpicture={() => attempt(choosePicture)}
			onrename={startRename}
			onpassword={() => (changingPassword = true)}
		/>
		{#if accounts.others.length}
			<OthersCard others={accounts.others} {version} />
		{/if}
	</Dash>

	{#if problem}
		<p class="-mt-4 px-2 text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}

	<Group title={t('settings-users-sign-in')}>
		<Dash>
			<FingerprintCard />
			<SignInCards />
		</Dash>
	</Group>
{/if}

{#if renaming}
	<Dialog title={t('settings-users-name-title')} onclose={() => (renaming = false)}>
		<TextField label={t('settings-users-name')} bind:value={draft} error={renameError} live onkeydown={(event) => event.key === 'Enter' && draft.trim() && saveName()} />
		{#snippet actions()}
			<button type="button" class="button" onclick={() => (renaming = false)}>{t('settings-users-cancel')}</button>
			<button type="button" class="button primary" disabled={!draft.trim()} onclick={saveName}>{t('settings-users-save')}</button>
		{/snippet}
	</Dialog>
{/if}

{#if changingPassword && accounts}
	<PasswordDialog user={accounts.me} onclose={() => ((changingPassword = false), void load())} />
{/if}
