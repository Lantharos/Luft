<script lang="ts">
	import { t } from '@luft/i18n';
	import { onMount, tick } from 'svelte';
	import Check from '@luft/symbols/icons/check';
	import { Dialog, SearchField, TextField, VirtualScroller, type VirtualHandle } from '@luft/ui';
	import { app } from '#lib/state/app.svelte.js';
	import { UNTIL_CHOSEN } from '#lib/state/chooser.js';
	import { toast } from '#lib/state/toast.svelte.js';
	import { commands } from '#lib/bindings.js';
	import type { Layout, LayoutEntry, Origin } from '#lib/bindings.js';

	interface Props {
		from: string | null;
		oncreated: (layout: Layout) => void;
		onclose: () => void;
	}

	let { from, oncreated, onclose }: Props = $props();

	interface Choice {
		key: string;
		name: string;
		origin: Origin;
	}

	let system = $state.raw<LayoutEntry[]>([]);
	let query = $state('');
	let typed = $state<string | null>(null);
	let chosen = $state<Choice | null>(null);
	let busy = $state(false);
	let list = $state<VirtualHandle>();
	let field = $state<TextField>();

	let choices = $derived<Choice[]>([
		...app.layouts.map((layout) => ({ key: `user:${layout.id}`, name: layout.name, origin: { kind: 'user', id: layout.id } as Origin })),
		...system.map((layout) => ({ key: `system:${layout.id}`, name: layout.name, origin: { kind: 'system', id: layout.id } as Origin }))
	]);
	let name = $derived(typed ?? (chosen ? t('keyboards-new-layout-default-name', { name: chosen.name }) : ''));
	let results = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		return needle ? choices.filter((choice) => choice.name.toLowerCase().includes(needle)) : choices;
	});

	void commands.layoutsSystem().then(async (layouts) => {
		system = layouts;
		const preferred = from ?? app.sources.find(([type]) => type === 'xkb')?.[1] ?? 'us';
		const found = choices.find((choice) => choice.origin.id === preferred);
		if (found) {
			chosen = found;
			await tick();
			list?.scrollToIndex(results.indexOf(found), 'center');
		}
	});

	onMount(() => field?.focus());

	function keydown(event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		event.preventDefault();
		void create();
	}

	async function create() {
		if (!chosen || busy) return;
		busy = true;
		try {
			oncreated(await commands.layoutCreate({ name, from: chosen.origin }));
		} catch (error) {
			toast.fail(error);
		} finally {
			busy = false;
		}
	}

	async function importFile() {
		try {
			const imported = await commands.layoutImport(UNTIL_CHOSEN);
			if (imported) oncreated(imported);
		} catch (error) {
			toast.fail(error);
		}
	}
</script>

<Dialog title={t('keyboards-new-layout')} wide {onclose}>
	<div class="flex flex-col gap-4">
		<TextField bind:this={field} label={t('keyboards-name')} showLabel bind:value={() => name, (value) => (typed = value)} onkeydown={keydown} />
		<div class="flex flex-col gap-2">
			<span class="px-1 text-[13px] text-[var(--text-soft)]">{t('keyboards-new-layout-start-from')}</span>
			<SearchField label={t('keyboards-new-layout-search')} bind:value={query} />
			<VirtualScroller bind:this={list} class="hidden-scroll scroll-fade h-[260px]" items={results} key={(choice) => choice.key} layout={{ itemHeight: 36, gap: 2 }}>
				{#snippet children(choice)}
					<button type="button" class="option" aria-selected={chosen?.key === choice.key} role="option" onclick={() => (chosen = choice)} ondblclick={() => void create()}>
						<span class="truncate">{choice.name}</span>
						{#if chosen?.key === choice.key}
							<Check size={16} class="shrink-0" />
						{/if}
					</button>
				{/snippet}
			</VirtualScroller>
		</div>
	</div>
	{#snippet actions()}
		<button type="button" class="plain-button mr-auto" onclick={() => void importFile()}>{t('keyboards-import-file')}</button>
		<button type="button" class="button" onclick={onclose}>{t('keyboards-cancel')}</button>
		<button type="button" class="button primary" disabled={!chosen || !name.trim() || busy} onclick={() => void create()}>{t('keyboards-create')}</button>
	{/snippet}
</Dialog>

<style>
	.option {
		display: flex;
		width: 100%;
		height: 36px;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		border-radius: 12px;
		padding-inline: 10px;
		text-align: left;
		font-size: 13px;
		color: var(--text-soft);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.option:hover,
	.option[aria-selected='true'] {
		background: var(--surface-hover);
		color: var(--text);
	}
</style>
