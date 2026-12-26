<script lang="ts">
	import { t } from '@luft/i18n';
	import { AppIcon, Dialog, errorText, SearchField, Select } from '@luft/ui';
	import { commands, type AppSound } from '#lib/bindings.js';
	import { matches } from '#lib/panels/system/apps/api.js';

	let { onclose }: { onclose: () => void } = $props();

	const options = $derived([
		{ value: 'automatic', label: t('settings-sound-app-automatic') },
		{ value: 'luft', label: t('settings-sound-app-luft') },
		{ value: 'app', label: t('settings-sound-app-own') },
		{ value: 'none', label: t('settings-sound-app-none') }
	]);

	let query = $state('');
	let choices = $state<AppSound[]>([]);
	let problem = $state('');
	let shown = $derived(choices.filter(({ app }) => matches(app, query)));

	void commands.appsNotificationSounds().then((list) => (choices = list)).catch((error) => (problem = errorText(error)));

	async function set(choice: AppSound, sound: string) {
		problem = '';
		try {
			await commands.appsSetNotificationSound({ desktop: choice.app.id, sound });
			choice.sound = sound;
		} catch (error) {
			problem = errorText(error);
		}
	}
</script>

<Dialog title={t('settings-sound-notification-apps')} description={t('settings-sound-notification-apps-description')} {onclose}>
	<SearchField label={t('settings-apps-search')} bind:value={query} />
	<div class="flex h-80 flex-col gap-1 overflow-y-auto">
		{#each shown as choice (choice.app.id)}
			{const { app } = $derived(choice)}
			<div class="flex min-h-11 items-center gap-3">
				<AppIcon icon={app.icon} id={app.id} size={28} />
				<span class="flex-1 truncate">{app.name}</span>
				<Select label={app.name} {options} value={choice.sound} onchange={(value) => set(choice, value)} />
			</div>
		{:else}
			{#if choices.length}
				<p class="py-6 text-center text-[13px] text-[var(--text-muted)]">{t('settings-apps-no-match')}</p>
			{/if}
		{/each}
	</div>
	{#if problem}
		<p class="text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('settings-more-done')}</button>
	{/snippet}
</Dialog>
