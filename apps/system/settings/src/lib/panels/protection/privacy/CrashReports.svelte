<script lang="ts">
	import Info from '@luft/symbols/icons/info';
	import Lock from '@luft/symbols/icons/lock';
	import Send from '@luft/symbols/icons/send';
	import Shuffle from '@luft/symbols/icons/shuffle';
	import { t } from '@luft/i18n';
	import { ConfirmDialog, Dialog, Select } from '@luft/ui';
	import { commands, type CrashReportsState } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import HeadButton from '#lib/components/cards/HeadButton.svelte';
	import { policy } from '#lib/state/policy.svelte.js';

	let reports = $state<CrashReportsState | null>(null);
	let explaining = $state(false);
	let resetting = $state(false);

	let locked = $derived(policy.current?.['crash-reports'].send != null);

	let choices = $derived([
		{ value: 'ask', label: t('settings-crash-reports-ask') },
		{ value: 'always', label: t('settings-crash-reports-always') },
		{ value: 'never', label: t('settings-crash-reports-never') }
	]);

	async function load() {
		reports = await commands.crashReportsState().catch(() => ({ available: false, choice: 'ask' }));
	}

	async function choose(choice: string) {
		await commands.crashReportsChoose({ choice });
		await load();
	}

	load();
</script>

<Group title={t('settings-crash-reports')}>
	{#snippet action()}
		<HeadButton label={t('settings-crash-reports-contents')} icon={Info} onclick={() => (explaining = true)} />
	{/snippet}
	<p class="-mt-1 px-2 text-[13px] text-[var(--text-muted)]">{t(reports?.available === false ? 'settings-crash-reports-unavailable' : 'settings-crash-reports-description')}</p>
	<Dash>
		<Card title={t('settings-crash-reports-send')} icon={Send} span={3}>
			<Select
				label={t('settings-crash-reports-send')}
				options={choices}
				value={reports?.choice ?? 'ask'}
				disabled={!reports?.available || locked}
				onchange={choose}
			/>
			{#if locked}
				<span class="flex items-center gap-1.5 text-[12.5px] text-[var(--text-muted)]"><Lock size={11} />{t('ui-row-managed')}</span>
			{/if}
		</Card>
		<Card title={t('settings-crash-reports-install')} icon={Shuffle} span={3}>
			<span class="text-[13px] text-[var(--text-muted)]">{t('settings-crash-reports-install-hint')}</span>
			<div class="mt-auto flex">
				<button type="button" class="button" disabled={!reports?.available} onclick={() => (resetting = true)}>{t('settings-crash-reports-reset')}</button>
			</div>
		</Card>
	</Dash>
</Group>

{#if explaining}
	<Dialog title={t('settings-crash-reports-contents')} onclose={() => (explaining = false)}>
		<ul class="flex list-disc flex-col gap-1.5 pl-5 text-[13px] text-[var(--text-soft)]">
			<li>{t('settings-crash-reports-holds-program')}</li>
			<li>{t('settings-crash-reports-holds-failure')}</li>
			<li>{t('settings-crash-reports-holds-stack')}</li>
			<li>{t('settings-crash-reports-holds-system')}</li>
			<li>{t('settings-crash-reports-holds-install')}</li>
		</ul>
		<p class="mt-3 text-[13px] text-[var(--text-soft)]">{t('settings-crash-reports-never-holds')}</p>
		{#snippet actions()}
			<button type="button" class="button primary" onclick={() => (explaining = false)}>{t('settings-crash-reports-close')}</button>
		{/snippet}
	</Dialog>
{/if}

{#if resetting}
	<ConfirmDialog
		title={t('settings-crash-reports-reset-title')}
		description={t('settings-crash-reports-reset-description')}
		action={t('settings-crash-reports-reset')}
		run={async () => {
			await commands.crashReportsResetInstall();
		}}
		onclose={() => (resetting = false)}
	/>
{/if}
