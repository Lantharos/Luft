<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, errorText, Row, Switch } from '@luft/ui';
	import { commands, type InstalledApp } from '#lib/bindings.js';
	import { SLOW } from '#lib/bridge/index.js';
	import { library } from '#lib/state/library.svelte.js';

	let { app }: { app: InstalledApp } = $props();

	let open = $state(false);
	let changing = $state<string | null>(null);
	let problem = $state('');

	const running = $derived(app.services.filter((service) => service.on).map((service) => service.unit));

	async function change(unit: string, on: boolean) {
		changing = unit;
		problem = '';
		try {
			await commands.librarySetService({ unit, on }, SLOW);
		} catch (reason) {
			problem = errorText(reason);
		}
		await library.refresh();
		changing = null;
	}
</script>

<Row title={t('app-services')} description={t(running.length ? 'app-services-description' : 'app-services-none')}>
	<div class="flex items-center gap-3">
		<span class="max-w-[240px] truncate" data-selectable>{running.join(', ')}</span>
		<button type="button" class="button" onclick={() => (open = true)}>{t('app-services-change')}</button>
	</div>
</Row>

{#if open}
	<Dialog title={t('app-services-title', { name: app.name })} wide onclose={() => (open = false)}>
		<div class="flex flex-col">
			{#each app.services as { unit, on } (unit)}
				<Row title={unit}>
					<Switch label={unit} checked={on} disabled={changing !== null} onchange={(wanted) => change(unit, wanted)} />
				</Row>
			{/each}
			{#if problem}
				<p class="px-4 pt-2 text-[13px] text-[var(--danger)]">{problem}</p>
			{/if}
		</div>
		{#snippet actions()}
			<button type="button" class="button primary" onclick={() => (open = false)}>{t('app-done')}</button>
		{/snippet}
	</Dialog>
{/if}
