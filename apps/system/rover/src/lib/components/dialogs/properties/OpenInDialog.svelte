<script lang="ts">
	import { t } from '@luft/i18n';
	import { AppIcon, Dialog, errorText, Spinner } from '@luft/ui';
	import { commands, type App } from '#lib/bindings.js';
	import type { FileManager } from '#lib/file-manager/manager.svelte.js';

	interface Props {
		path: string;
		manager: FileManager;
		onclose: () => void;
	}

	let { path, manager, onclose }: Props = $props();
	let more = $state(false);
	let recommended = $derived(commands.appsForFile({ path }));
	let choices = $derived(load(recommended, more));

	async function load(result: typeof recommended, other: boolean) {
		const { default: preferred, others } = await result;
		const apps = preferred ? [preferred, ...others] : others;
		if (!other) return { apps, preferred };
		const known = new Set(apps.map((app) => app.id));
		return { apps: (await commands.fileApps()).filter((app) => !known.has(app.id)), preferred: null };
	}

	function choose(app: App) {
		void manager.openFile(path, app.id);
		onclose();
	}
</script>

<Dialog title={t(more ? 'rover-open-in-other' : 'rover-open-with')} {onclose}>
	{#await choices}
		<Spinner />
	{:then { apps, preferred }}
		<div class="flex max-h-80 flex-col overflow-y-auto">
			{#each apps as app (app.id)}
				<button type="button" class="flex h-10 shrink-0 items-center gap-3 rounded-[10px] px-2 text-left text-sm hover:bg-[var(--surface-hover)]" onclick={() => choose(app)}>
					<AppIcon icon={app.icon} id={app.id} size={24} />
					<span class="min-w-0 flex-1 truncate">{app.name}</span>
					{#if app.id === preferred?.id}
						<span class="text-[13px] text-[var(--text-muted)]">{t('rover-open-in-default')}</span>
					{/if}
				</button>
			{:else}
				<p class="text-sm text-[var(--text-muted)]">{t(more ? 'rover-open-in-none' : 'rover-no-app')}</p>
			{/each}
		</div>
	{:catch error}
		<p class="text-sm text-[var(--danger)]">{errorText(error)}</p>
	{/await}
	{#snippet actions()}
		<button type="button" class="button" onclick={() => (more = !more)}>{t(more ? 'rover-toolbar-back' : 'rover-open-in-other')}</button>
		<button type="button" class="button" onclick={onclose}>{t('rover-cancel')}</button>
	{/snippet}
</Dialog>
