<script lang="ts">
	import { t } from '@luft/i18n';
	import Check from '@luft/symbols/icons/check';
	import { AppIcon, Dialog, SearchField } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { App } from '#lib/bindings.js';
	import { matches } from './api';

	interface Props {
		title: string;
		description?: string;
		exclude?: string[];
		offered?: App[];
		current?: string | null;
		onchoose: (id: string) => void;
		onclose: () => void;
	}

	let { title, description, exclude = [], offered, current = null, onchoose, onclose }: Props = $props();

	let installed = $state.raw<App[]>([]);
	const apps = $derived(offered ?? installed);
	let query = $state('');

	let shown = $derived(apps.filter((app) => !exclude.includes(app.id) && matches(app, query)));

	$effect(() => {
		if (!offered) void commands.appsInstalled().then((list) => (installed = list));
	});
</script>

<Dialog {title} {description} {onclose}>
	<SearchField label={t('settings-apps-search')} bind:value={query} />
	<div class="list">
		{#each shown as app (app.id)}
			<button type="button" class={['app', { current: app.id === current }]} onclick={() => onchoose(app.id)}>
				<AppIcon icon={app.icon} id={app.id} size={28} />
				<span class="flex-1 truncate">{app.name}</span>
				{#if app.id === current}<Check size={16} class="text-[var(--accent)]" />{/if}
			</button>
		{:else}
			{#if apps.length}
				<p class="empty">{t('settings-apps-no-match')}</p>
			{/if}
		{/each}
	</div>
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('settings-apps-cancel')}</button>
	{/snippet}
</Dialog>

<style>
	.list {
		display: flex;
		height: 320px;
		flex-direction: column;
		gap: 2px;
		overflow-y: auto;
		margin-inline: -6px;
	}

	.app {
		display: flex;
		min-height: 44px;
		flex: none;
		align-items: center;
		gap: 12px;
		border-radius: 12px;
		padding-inline: 8px;
		text-align: left;
		font-size: 13.5px;
		color: var(--text-soft);
		transition: background-color var(--motion-tap) var(--ease-decelerate), color var(--motion-tap) var(--ease-decelerate);
	}

	.app.current {
		background: var(--sidebar-active);
		color: var(--text);
	}

	.app:hover {
		background: var(--surface-hover);
		color: var(--text);
	}

	.empty {
		padding: 24px 8px;
		text-align: center;
		font-size: 13px;
		color: var(--text-muted);
	}
</style>
