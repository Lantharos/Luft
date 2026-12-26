<script lang="ts">
	import Building from '@luft/symbols/icons/building-2';
	import { managed } from '@luft/organization';
	import { t } from '@luft/i18n';
	import { Dialog, Spinner } from '@luft/ui';
	import NavTile from '#lib/components/tiles/NavTile.svelte';
	import { commands, type Member } from '#lib/bindings.js';
	import { policy } from '#lib/state/policy.svelte.js';

	const WAIT_FOR_PERSON = { timeoutMs: 300_000 };

	let showing = $state(false);
	let leaving = $state(false);
	let problem = $state('');
	let member = $state<Member | null>(null);

	const name = $derived(policy.current?.organization.name ?? null);
	const decided = $derived(policy.current ? managed(policy.current) : []);

	$effect(() => {
		void policy.current;
		void commands.organizationCurrent().then((current) => (member = current)).catch(() => {});
	});

	async function leave(organization: string) {
		leaving = true;
		problem = '';
		try {
			const left = await commands.organizationLeave({ title: t('settings-about-leave-choose', { organization }), files: t('settings-about-leave-files') }, WAIT_FOR_PERSON);
			if (left) showing = false;
		} catch (error) {
			problem = String(error);
		} finally {
			leaving = false;
		}
	}
</script>

{#if name || decided.length}
	<NavTile title={name ? t('settings-about-managed', { organization: name }) : t('settings-about-managed-unnamed')} icon={Building} tint="system" onclick={() => (showing = true)} />
{/if}

{#if showing}
	<Dialog title={name ? t('settings-about-managed-title', { organization: name }) : t('settings-about-managed-title-unnamed')} onclose={() => (showing = false)}>
		{#if decided.length}
			<ul class="flex flex-col gap-2.5 text-[14px] text-[var(--text-soft)]">
				{#each decided as line (line)}
					<li>{line}</li>
				{/each}
			</ul>
		{:else}
			<p class="text-[14px] text-[var(--text-soft)]">{t('settings-about-managed-nothing')}</p>
		{/if}
		{#if problem}
			<p class="mt-4 text-[13.5px] text-[var(--danger)]">{problem}</p>
		{/if}
		{#snippet actions()}
			{#if member?.name}
				{const organization = $derived(member.name)}
				<button type="button" class="button" disabled={leaving} onclick={() => leave(organization)}>{#if leaving}<Spinner />{/if}{t('settings-about-leave', { organization })}</button>
			{/if}
			<button type="button" class="button primary" onclick={() => (showing = false)}>{t('settings-about-done')}</button>
		{/snippet}
	</Dialog>
{/if}
