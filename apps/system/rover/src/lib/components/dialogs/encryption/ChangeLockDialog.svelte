<script lang="ts">
	import KeyRound from '@luft/symbols/icons/key-round';
	import Plus from '@luft/symbols/icons/plus';
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { Dialog } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { FileEntry, PasswordChange, SecurityKey, Ways } from '#lib/bindings.js';
	import { KEY_WAIT } from '#lib/features/encryption.svelte.js';
	import AddKeyDialog from './AddKeyDialog.svelte';
	import KeyList from './KeyList.svelte';
	import NewPasswordDialog from './NewPasswordDialog.svelte';
	import UnlockDialog from './UnlockDialog.svelte';

	interface Props {
		entry: FileEntry;
		ways: Ways;
		onclose: () => void;
	}

	let { entry, ways, onclose }: Props = $props();

	let password = $state<PasswordChange>({ kind: 'keep' });
	let keys = $state<SecurityKey[]>(untrack(() => [...ways.keys]));
	let choosingPassword = $state(false);
	let adding = $state(false);
	let unlocking = $state(false);

	let hasPassword = $derived(password.kind === 'set' || (password.kind === 'keep' && ways.password));
	let changed = $derived(password.kind !== 'keep' || keys.length !== ways.keys.length || keys.some((key, index) => key.credential !== ways.keys[index]?.credential));
	let ready = $derived(changed && (hasPassword || keys.length > 0));
</script>

<Dialog title={t('rover-change-lock-title', { name: entry.name })} {onclose}>
	<div class="flex h-10 items-center gap-3 rounded-[12px] bg-[var(--surface)] pr-1 pl-3 text-[13.5px]">
		<KeyRound size={16} />
		<span class="flex-1">{hasPassword ? t('rover-change-password-set') : t('rover-change-password-none')}</span>
		<button type="button" class="plain-button" onclick={() => (choosingPassword = true)}>{hasPassword ? t('rover-change-password') : t('rover-change-password-add')}</button>
		{#if hasPassword}
			<button type="button" class="plain-button" onclick={() => (password = { kind: 'remove' })}>{t('rover-change-password-remove')}</button>
		{/if}
	</div>
	<KeyList {keys} onremove={(removed) => (keys = keys.filter((key) => key !== removed))} />
	<button type="button" class="plain-button self-start" onclick={() => (adding = true)}><Plus size={16} />{t('rover-encrypt-add-key')}</button>
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('rover-cancel')}</button>
		<button type="button" class="button primary" disabled={!ready} onclick={() => (unlocking = true)}>{t('rover-change-save')}</button>
	{/snippet}
</Dialog>

{#if choosingPassword}
	<NewPasswordDialog
		title={hasPassword ? t('rover-change-password') : t('rover-change-password-add')}
		action={t('rover-continue')}
		onchosen={(chosen) => {
			password = { kind: 'set', password: chosen };
			choosingPassword = false;
		}}
		onclose={() => (choosingPassword = false)}
	/>
{/if}

{#if adding}
	<AddKeyDialog
		onadded={(key) => {
			keys = [...keys.filter((known) => known.credential !== key.credential), key];
			adding = false;
		}}
		onclose={() => (adding = false)}
	/>
{/if}

{#if unlocking}
	<UnlockDialog
		request={{
			entry,
			ways,
			title: t('rover-unlock-title', { name: entry.name }),
			action: t('rover-change-save'),
			run: async (unlocked) => {
				await commands.encryptionChange({ path: entry.path, unlocking: unlocked, password: $state.snapshot(password), keys: $state.snapshot(keys) }, KEY_WAIT);
				onclose();
			}
		}}
		onclose={() => (unlocking = false)}
	/>
{/if}
