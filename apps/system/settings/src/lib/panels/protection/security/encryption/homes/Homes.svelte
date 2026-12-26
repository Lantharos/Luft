<script lang="ts">
	import { t } from '@luft/i18n';
	import { bytes, errorText } from '@luft/ui';
	import { commands, type KeptHome, type Users } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Change from './Change.svelte';
	import { policy } from '#lib/state/policy.svelte.js';

	let { trusted, available, ready, kept }: { ready: string[]; kept: KeptHome[]; trusted: boolean; available: boolean } = $props();
	let required = $derived(trusted || policy.current?.encryption['trusted-startup-required'] || policy.current?.encryption['recovery-key-required']);
	let accounts = $state<Users | null>(null);
	let problem = $state('');
	let requested = $state(false);
	let request = $state<{ operation: 'fingerprint' | 'add' | 'retire' | 'reset' | 'reseal' | 'enable' | 'request' | 'create' | 'remove' | 'replace' | 'restore' | 'erase'; user: string; home?: string } | null>(null);

	async function load() {
		try {
			accounts = await commands.users();
		} catch (reason) {
			problem = errorText(reason);
		}
	}

	void load();
</script>

<Card title={t('settings-homes-title')} span={6}>
	{#if accounts}
		{const me = $derived(accounts.me)}
		{const hasKey = $derived(ready.includes(me.userName))}
		{const missing = $derived(accounts.others.filter((person) => !ready.includes(person.userName)))}
		<div class="flex items-center gap-2">
			<span class="min-w-0 flex-1 truncate">{me.realName || me.userName}</span>
			{#if available && !trusted && me.administrator && hasKey && !missing.length}
				<button type="button" class="button" onclick={() => (request = { operation: 'enable', user: me.userName })}>{t('settings-homes-enable-open')}</button>
			{/if}
			{#if trusted && me.administrator}
				<button type="button" class="button" onclick={() => (request = { operation: 'reseal', user: me.userName })}>{t('settings-homes-reseal-open')}</button>
			{/if}
			{#if hasKey && !required}
				<button type="button" class="button" onclick={() => (request = { operation: 'remove', user: me.userName })}>{t('settings-homes-remove-open')}</button>
			{/if}
			<button type="button" class="button" onclick={() => (request = { operation: hasKey ? 'replace' : 'create', user: me.userName })}>{t(hasKey ? 'settings-homes-replace-open' : 'settings-homes-create-open')}</button>
		</div>
		{#if available && !trusted && me.administrator && !hasKey}
			<p class="text-[var(--text-soft)]">{t('settings-homes-need-key')}</p>
		{/if}
		{#if available && !trusted && me.administrator && missing.length}
			<div class="flex items-center gap-2">
				<p class="min-w-0 flex-1 text-[var(--text-soft)]">{t('settings-homes-missing', { users: missing.map((person) => person.realName || person.userName).join(', ') })}</p>
				<button type="button" class="button" disabled={requested} onclick={() => (request = { operation: 'request', user: me.userName })}>{t(requested ? 'settings-homes-requested' : 'settings-homes-request')}</button>
			</div>
		{/if}
		{#if trusted}
			<button type="button" class="button self-start" onclick={() => (request = { operation: 'fingerprint', user: me.userName })}>{t('settings-homes-fingerprint-open')}</button>
		{/if}
		{#if me.administrator}
			{#each accounts.others as user (user.userName)}
				<div class="flex items-center gap-2">
					<span class="min-w-0 flex-1 truncate">{user.realName || user.userName}</span>
					{#if ready.includes(user.userName)}
						<button type="button" class="button" onclick={() => (request = { operation: 'reset', user: user.userName })}>{t('settings-homes-reset-open')}</button>
					{/if}
					<button type="button" class="button" onclick={() => (request = { operation: 'retire', user: user.userName })}>{t('settings-homes-retire-open')}</button>
				</div>
			{/each}
			{#each kept as home (home.id)}
				<div class="flex items-center gap-2">
					<span class="min-w-0 flex-1 truncate">{home.user}<span class="ml-2 text-[var(--text-soft)]">{t('settings-homes-kept', { size: bytes(home.size) })}</span></span>
					{#if policy.current?.accounts.add}
						<button type="button" class="button" onclick={() => (request = { operation: 'restore', user: home.user, home: home.id })}>{t('settings-homes-restore-open')}</button>
					{/if}
					<button type="button" class="button danger" onclick={() => (request = { operation: 'erase', user: home.user, home: home.id })}>{t('settings-homes-erase-open')}</button>
				</div>
			{/each}
			{#if policy.current?.accounts.add}
				<button type="button" class="button self-start" onclick={() => (request = { operation: 'add', user: '' })}>{t('settings-homes-add-open')}</button>
			{/if}
		{/if}
	{/if}
	{#if problem}<p class="text-[var(--danger)]">{problem}</p>{/if}
</Card>

{#if request}
	<Change {...request} recoveryRequired={required} onclose={() => (request = null)} ondone={() => {
		if (request?.operation === 'request') requested = true;
		request = null;
		void load();
	}} />
{/if}
