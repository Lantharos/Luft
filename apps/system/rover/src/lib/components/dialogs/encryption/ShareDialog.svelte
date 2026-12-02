<script lang="ts">
	import KeyRound from '@luft/symbols/icons/key-round';
	import { t } from '@luft/i18n';
	import { Dialog, errorText, Segmented, Spinner, TextField } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { FileEntry, ShareTo, Unlocking, Ways } from '#lib/bindings.js';
	import { isLuft, KEY_WAIT } from '#lib/features/encryption.svelte.js';
	import MyKeyDialog from './MyKeyDialog.svelte';
	import NewPassword from './NewPassword.svelte';
	import UnlockDialog from './UnlockDialog.svelte';

	interface Props {
		entry: FileEntry;
		ways: Ways | null;
		notify: (caught: unknown) => void;
		onclose: () => void;
	}

	let { entry, ways, notify, onclose }: Props = $props();

	let lockedWith = $state<'password' | 'person'>('password');
	let password = $state('');
	let passwordReady = $state(false);
	let recipient = $state('');
	let showingMine = $state(false);
	let unlocking = $state(false);
	let busy = $state(false);
	let problem = $state('');

	let ready = $derived(!busy && (lockedWith === 'password' ? passwordReady : recipient.trim().length > 0));
	let to = $derived<ShareTo>(lockedWith === 'password' ? { kind: 'password', password } : { kind: 'person', recipient });

	async function save(unlocked: Unlocking | null) {
		const shared = await commands.encryptionShare({ path: entry.path, unlocking: unlocked, to: $state.snapshot(to) }, KEY_WAIT);
		if (shared) {
			notify(t('rover-share-saved'));
			onclose();
		}
	}

	async function share() {
		if (!ready) return;
		if (ways && isLuft(ways)) {
			unlocking = true;
			return;
		}
		busy = true;
		problem = '';
		await save(ways ? { kind: 'mine' } : null).catch((caught) => (problem = errorText(caught)));
		busy = false;
	}
</script>

<Dialog title={t('rover-share-title', { name: entry.name })} {onclose}>
	<Segmented
		label={t('rover-share-with')}
		options={[
			{ value: 'password', label: t('rover-share-password') },
			{ value: 'person', label: t('rover-share-person') }
		]}
		value={lockedWith}
		onchange={(chosen) => (lockedWith = chosen)}
	/>
	{#if lockedWith === 'password'}
		<NewPassword bind:password bind:ready={passwordReady} onsubmit={share} />
	{:else}
		<TextField label={t('rover-share-person-field')} showLabel bind:value={recipient} placeholder="age1…" live onkeydown={(event) => event.key === 'Enter' && void share()} />
		<button type="button" class="plain-button self-start" onclick={() => (showingMine = true)}><KeyRound size={16} />{t('rover-share-my-key')}</button>
	{/if}
	{#if problem}
		<p class="text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('rover-cancel')}</button>
		<button type="button" class="button primary" disabled={!ready} onclick={share}>{#if busy}<Spinner />{/if}{t('rover-share-save')}</button>
	{/snippet}
</Dialog>

{#if showingMine}
	<MyKeyDialog onclose={() => (showingMine = false)} />
{/if}

{#if unlocking && ways}
	<UnlockDialog
		request={{ entry, ways, title: t('rover-unlock-title', { name: entry.name }), action: t('rover-share-save'), run: save }}
		onclose={() => (unlocking = false)}
	/>
{/if}
