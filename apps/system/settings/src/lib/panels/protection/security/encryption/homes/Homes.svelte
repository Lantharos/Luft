<script lang="ts">
	import { t } from '@luft/i18n';
	import { errorText } from '@luft/ui';
	import { commands, type Users } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Change from './Change.svelte';

	let { trusted, available }: { trusted: boolean; available: boolean } = $props();
	let accounts = $state<Users | null>(null);
	let problem = $state('');
	let request = $state<{ operation: 'fingerprint' | 'add' | 'retire' | 'reset' | 'reseal' | 'enable' | 'replace'; user: string } | null>(null);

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
		{@const me = accounts.me}
		<div class="flex items-center gap-2">
			<span class="min-w-0 flex-1 truncate">{me.realName || me.userName}</span>
			{#if available && !trusted && me.administrator && !accounts.others.length}
				<button type="button" class="button" onclick={() => (request = { operation: 'enable', user: me.userName })}>{t('settings-homes-enable')}…</button>
			{/if}
			{#if trusted && me.administrator}
				<button type="button" class="button" onclick={() => (request = { operation: 'reseal', user: me.userName })}>{t('settings-homes-reseal')}…</button>
			{:else if !trusted}
				<button type="button" class="button" onclick={() => (request = { operation: 'replace', user: me.userName })}>{t('settings-homes-replace')}…</button>
			{/if}
		</div>
		{#if trusted}
			<button type="button" class="button self-start" onclick={() => (request = { operation: 'fingerprint', user: me.userName })}>{t('settings-homes-fingerprint')}…</button>
		{/if}
		{#if me.administrator}
			{#each accounts.others as user (user.userName)}
				<div class="flex items-center gap-2">
					<span class="min-w-0 flex-1 truncate">{user.realName || user.userName}</span>
					<button type="button" class="button" onclick={() => (request = { operation: 'reset', user: user.userName })}>{t('settings-homes-reset')}…</button>
					<button type="button" class="button" onclick={() => (request = { operation: 'retire', user: user.userName })}>{t('settings-homes-retire')}…</button>
				</div>
			{/each}
			<button type="button" class="button self-start" onclick={() => (request = { operation: 'add', user: '' })}>{t('settings-homes-add')}…</button>
		{/if}
	{/if}
	{#if problem}<p class="text-[var(--danger)]">{problem}</p>{/if}
</Card>

{#if request}
	<Change {...request} onclose={() => (request = null)} ondone={() => ((request = null), void load())} />
{/if}
