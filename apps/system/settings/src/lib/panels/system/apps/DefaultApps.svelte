<script lang="ts">
	import { t } from '@luft/i18n';
	import type { Component } from 'svelte';
	import Archive from '@luft/symbols/icons/archive';
	import Calendar from '@luft/symbols/icons/calendar';
	import FileText from '@luft/symbols/icons/file-text';
	import Film from '@luft/symbols/icons/film';
	import Folder from '@luft/symbols/icons/folder';
	import Globe from '@luft/symbols/icons/globe';
	import Image from '@luft/symbols/icons/image';
	import Mail from '@luft/symbols/icons/mail';
	import Music from '@luft/symbols/icons/music';
	import { AppIcon } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { AppCategory, Handler } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ChooseAppDialog from './ChooseAppDialog.svelte';

	const CATEGORIES: Record<AppCategory, { title: string; icon: Component }> = {
		browser: { title: 'settings-apps-browser', icon: Globe },
		email: { title: 'settings-apps-email', icon: Mail },
		calendar: { title: 'settings-apps-calendar', icon: Calendar },
		music: { title: 'settings-apps-music', icon: Music },
		video: { title: 'settings-apps-videos', icon: Film },
		photos: { title: 'settings-apps-photos', icon: Image },
		text: { title: 'settings-apps-text-editor', icon: FileText },
		files: { title: 'settings-apps-files', icon: Folder },
		archives: { title: 'settings-apps-archives', icon: Archive }
	};

	let handlers = $state<Handler[]>([]);
	let choosing = $state<Handler | null>(null);

	let choosable = $derived(handlers.filter((handler) => handler.apps.length));

	async function load() {
		handlers = await commands.appsDefaults();
	}

	async function choose(handler: Handler, app: string) {
		handler.current = app;
		try {
			await commands.appsSetDefault({ category: handler.category, app });
		} finally {
			await load();
		}
	}

	void load();
</script>

<Group title={t('settings-apps-defaults')}>
	<Dash>
		{#each choosable as handler (handler.category)}
			{const category = $derived(CATEGORIES[handler.category])}
			{const current = $derived(handler.apps.find((app) => app.id === handler.current))}
			<Card title={t(category.title)} icon={category.icon} span={2} onclick={() => (choosing = handler)}>
				<div class="flex min-w-0 items-center gap-2.5">
					{#if current}
						<AppIcon icon={current.icon} id={current.id} size={30} />
						<span class="truncate text-[14.5px] font-medium">{current.name}</span>
					{:else}
						<span class="truncate text-[14.5px] text-[var(--text-muted)]">{t('settings-apps-choose')}</span>
					{/if}
				</div>
			</Card>
		{/each}
	</Dash>
</Group>

{#if choosing}
	{const handler = $derived(choosing)}
	<ChooseAppDialog
		title={t(CATEGORIES[handler.category].title)}
		offered={handler.apps}
		current={handler.current}
		onchoose={(app) => ((choosing = null), void choose(handler, app))}
		onclose={() => (choosing = null)}
	/>
{/if}
