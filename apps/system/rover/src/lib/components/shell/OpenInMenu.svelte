<script lang="ts">
	import { t } from '@luft/i18n';
	import AppWindow from '@luft/symbols/icons/app-window';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import { AppIcon, MenuItem, MenuSeparator, MenuSubmenu, Spinner, errorText } from '@luft/ui';
	import { commands, type App } from '#lib/bindings.js';

	let { path, choose }: { path: string; choose: (id: string) => void } = $props();

	async function suggested() {
		const { default: preferred, others } = await commands.appsForFile({ path });
		return { apps: preferred ? [preferred, ...others] : others, preferred };
	}

	async function otherApps(suggestions: App[]) {
		const known = new Set(suggestions.map((app) => app.id));
		return (await commands.fileApps()).filter((app) => !known.has(app.id));
	}
</script>

{#snippet choice(app: App, preferred = false)}
	<MenuItem onclick={() => choose(app.id)}>
		<AppIcon icon={app.icon} id={app.id} size={20} />
		<span class="max-w-48 truncate">{app.name}</span>
		{#if preferred}
			<span class="ml-auto text-xs text-[var(--text-muted)]">{t('rover-open-in-default')}</span>
		{/if}
	</MenuItem>
{/snippet}

{#snippet note(text: string)}
	<p class="p-2 text-sm text-[var(--text-muted)]">{text}</p>
{/snippet}

<MenuSubmenu>
	{#snippet label()}
		<AppWindow size={16} />
		<span>{t('rover-menu-open-in')}</span>
	{/snippet}
	{#await suggested()}
		<Spinner />
	{:then { apps, preferred }}
		{#each apps as app (app.id)}
			{@render choice(app, app.id === preferred?.id)}
		{:else}
			{@render note(t('rover-open-in-no-suggestions'))}
		{/each}
		<MenuSeparator />
		<MenuSubmenu>
			{#snippet label()}
				<Ellipsis size={16} />
				<span>{t('rover-open-in-other')}</span>
			{/snippet}
			{#await otherApps(apps)}
				<Spinner />
			{:then more}
				{#each more as app (app.id)}
					{@render choice(app)}
				{:else}
					{@render note(t('rover-open-in-none'))}
				{/each}
			{:catch error}
				{@render note(errorText(error))}
			{/await}
		</MenuSubmenu>
	{:catch error}
		{@render note(errorText(error))}
	{/await}
</MenuSubmenu>
