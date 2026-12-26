<script lang="ts">
	import { t } from '@luft/i18n';
	import { ConfirmDialog, basename } from '@luft/ui';
	import { commands, type Theme } from '#lib/bindings.js';
	import { useScreenShape } from '../wallpaper/screen.svelte.js';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import NameDialog from './NameDialog.svelte';
	import ThemeCard from './ThemeCard.svelte';
	import { themes, type ThemeAction } from './themes.svelte';

	type Asking = { kind: 'save' } | { kind: 'rename' | 'delete'; theme: Theme };

	const screen = useScreenShape();

	let file = $derived(app.themeFiles[0]);
	let asking = $state<Asking | null>(null);
	let selected = $derived(themes.selected);
	let applied = $derived(themes.applied);
	let changed = $derived(themes.changed);

	function act(theme: Theme, action: ThemeAction) {
		if (action === 'rename' || action === 'delete') asking = { kind: action, theme };
		else if (action === 'duplicate') void themes.duplicate(theme);
		else void themes.export(theme);
	}

	themes.start();
</script>

<SubPage title={t('settings-page-themes')} onclose={() => (app.section = null)}>
	{#snippet actions()}
		<button type="button" class="button" onclick={() => themes.import()}>{t('settings-themes-import')}</button>
		<button type="button" class="button" onclick={() => (asking = { kind: 'save' })}>
			{changed ? t('settings-themes-save-new') : t('settings-themes-save-as')}
		</button>
	{/snippet}
	{#if changed && applied}
		<div class="flex items-center gap-2 px-1">
			<span class="mr-auto text-[13px] text-[var(--text-muted)]">{t('settings-themes-changed', { name: applied.name })}</span>
			{#if applied.user}
				<button type="button" class="button" onclick={() => themes.update(applied)}>{t('settings-themes-update')}</button>
			{/if}
		</div>
	{/if}
	<div class="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] gap-x-4 gap-y-3 px-1">
		{#each themes.themes as theme (theme.id)}
			<ThemeCard
				{theme}
				selected={theme.id === selected?.id}
				changed={changed && theme.id === applied?.id}
				shape={screen.aspect}
				onapply={() => themes.apply(theme)}
				onaction={(action) => act(theme, action)} />
		{/each}
	</div>
</SubPage>

{#if asking?.kind === 'save'}
	<NameDialog title={t('settings-themes-save-as')} name="" onsave={(name) => themes.save(name)} onclose={() => (asking = null)} />
{:else if asking?.kind === 'rename'}
	{const theme = $derived(asking.theme)}
	<NameDialog title={t('settings-themes-rename')} name={theme.name} onsave={(name) => themes.rename(theme, name)} onclose={() => (asking = null)} />
{:else if asking?.kind === 'delete'}
	{const theme = $derived(asking.theme)}
	<ConfirmDialog
		title={t('settings-themes-delete-title', { name: theme.name })}
		description={t('settings-themes-delete-description')}
		action={t('settings-themes-delete')}
		danger
		run={async () => void (await themes.delete(theme))}
		onclose={() => (asking = null)} />
{:else if file}
	{#key file}
		<ConfirmDialog
			title={t('settings-themes-install-title', { name: basename(file.path).replace(/\.luft-theme$/i, '') })}
			description={t('settings-themes-install-description')}
			action={t('settings-themes-install')}
			run={async () => void (await commands.appearanceImportTheme({ uri: file.uri }))}
			onclose={() => app.themeFiles.shift()} />
	{/key}
{/if}
