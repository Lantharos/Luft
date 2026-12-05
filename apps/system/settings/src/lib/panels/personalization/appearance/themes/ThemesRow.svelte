<script lang="ts">
	import { t } from '@luft/i18n';
	import { ConfirmDialog, basename } from '@luft/ui';
	import type { Theme } from '#lib/bindings.js';
	import { useScreenShape } from '../../wallpaper/screen.svelte.js';
	import NameDialog from './NameDialog.svelte';
	import ThemeCard from './ThemeCard.svelte';
	import { themes, type ThemeAction } from './themes.svelte';

	type Asking = { kind: 'save' } | { kind: 'rename' | 'delete'; theme: Theme };

	const screen = useScreenShape();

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

<section class="flex flex-col gap-3" aria-label={t('settings-themes')}>
	<div class="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4 gap-y-3 px-1">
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
	<div class="flex flex-wrap items-center justify-end gap-2 px-1">
		{#if changed && applied}
			<span class="mr-auto text-[13px] text-[var(--text-muted)]">{t('settings-themes-changed', { name: applied.name })}</span>
			{#if applied.user}
				<button type="button" class="button" onclick={() => themes.update(applied)}>{t('settings-themes-update')}</button>
			{/if}
		{/if}
		<button type="button" class="button" onclick={() => themes.import()}>{t('settings-themes-import')}</button>
		<button type="button" class="button" onclick={() => (asking = { kind: 'save' })}>
			{changed ? t('settings-themes-save-new') : t('settings-themes-save-as')}
		</button>
	</div>
</section>

{#if asking?.kind === 'save'}
	<NameDialog title={t('settings-themes-save-as')} name="" onsave={(name) => themes.save(name)} onclose={() => (asking = null)} />
{:else if asking?.kind === 'rename'}
	{@const theme = asking.theme}
	<NameDialog title={t('settings-themes-rename')} name={theme.name} onsave={(name) => themes.rename(theme, name)} onclose={() => (asking = null)} />
{:else if asking?.kind === 'delete'}
	{@const theme = asking.theme}
	<ConfirmDialog
		title={t('settings-themes-delete-title', { name: theme.name })}
		description={t('settings-themes-delete-description')}
		action={t('settings-themes-delete')}
		danger
		run={async () => void (await themes.delete(theme))}
		onclose={() => (asking = null)} />
{/if}

{#if themes.offered}
	{@const path = themes.offered}
	<ConfirmDialog
		title={t('settings-themes-install-title', { name: basename(path).replace(/\.luft-theme$/, '') })}
		description={t('settings-themes-install-description')}
		action={t('settings-themes-install')}
		run={() => themes.install(path)}
		onclose={() => (themes.offered = null)} />
{/if}
