<script lang="ts">
	import { t } from '@luft/i18n';
	import { onDestroy, onMount } from 'svelte';
	import { Segmented } from '@luft/ui';
	import ShapeItems from '#lib/keyboard/ShapeItems.svelte';
	import Page from '#lib/shell/Page.svelte';
	import SourceActions from '#lib/shell/SourceActions.svelte';
	import UndoButtons from '#lib/shell/UndoButtons.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import { UNTIL_CHOSEN } from '#lib/state/chooser.js';
	import { toast } from '#lib/state/toast.svelte.js';
	import { commands } from '#lib/bindings.js';
	import DeadKeysPane from './dead/DeadKeysPane.svelte';
	import { LayoutEditor, type Tab } from './editor.svelte';
	import KeysPane from './keys/KeysPane.svelte';
	import KeysToolbar from './keys/KeysToolbar.svelte';
	import LayoutSettings from './settings/LayoutSettings.svelte';

	interface Props {
		id: string;
	}

	let { id }: Props = $props();

	const tabs: { value: Tab; label: string }[] = $derived([
		{ value: 'keys', label: t('keyboards-layout-tab-keys') },
		{ value: 'dead', label: t('keyboards-layout-tab-dead') },
		{ value: 'settings', label: t('keyboards-tab-settings') }
	]);
	const TAB_SHORTCUTS: Record<string, Tab> = { Digit1: 'keys', Digit2: 'dead', Digit3: 'settings' };

	let editor = $state<LayoutEditor | null>(null);
	let baseName = $state('');

	onMount(() => {
		commands.layoutOpen({ id })
			.then(async (layout) => {
				editor = new LayoutEditor(layout, () => void app.refresh());
				const base = layout.base?.replace(/\((.*)\)$/, '+$1');
				baseName = (base && (await commands.layoutsSystem()).find((entry) => entry.id === base)?.name) || '';
			})
			.catch((error) => {
				toast.fail(error);
				app.select(app.first());
			});
	});

	onDestroy(() => void editor?.save());

	function switchTab(event: KeyboardEvent) {
		const tab = TAB_SHORTCUTS[event.code];
		if (!editor || !tab || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
		event.preventDefault();
		editor.tab = tab;
	}

	async function remove() {
		editor?.discard();
		await commands.layoutDelete({ id });
		await app.removed();
	}
</script>

<svelte:window onkeydown={switchTab} />

{#if editor}
	{const current = $derived(editor)}
	<Page title={current.layout.name} wide>
		{#snippet actions()}
			<UndoButtons target={current} />
			<SourceActions
				selection={{ kind: 'layout', id }}
				onuse={() => commands.layoutUse({ id })}
				exports={[
					{ label: t('keyboards-layout-export-symbols'), run: () => commands.layoutExport({ id, format: 'symbols' }, UNTIL_CHOSEN) },
					{ label: t('keyboards-layout-export-keymap'), run: () => commands.layoutExport({ id, format: 'keymap' }, UNTIL_CHOSEN) },
					...(current.layout.dead.length ? [{ label: t('keyboards-layout-export-compose'), run: () => commands.layoutExport({ id, format: 'compose' }, UNTIL_CHOSEN) }] : []),
					{ label: t('keyboards-layout-export-klc'), run: () => commands.layoutExport({ id, format: 'klc' }, UNTIL_CHOSEN) }
				]}
				onremove={remove}
			>
				{#snippet menu(close)}
					<ShapeItems value={current.geometry} onchange={(geometry) => current.setGeometry(geometry)} {close} />
				{/snippet}
			</SourceActions>
		{/snippet}
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div class="w-[320px] max-w-full">
				<Segmented label={t('keyboards-tabs')} options={tabs} value={current.tab} onchange={(tab) => (current.tab = tab)} />
			</div>
			{#if current.tab === 'keys'}
				<KeysToolbar editor={current} />
			{/if}
		</div>
		{#if current.tab === 'keys'}
			<KeysPane editor={current} />
		{:else if current.tab === 'dead'}
			<DeadKeysPane editor={current} />
		{:else}
			<LayoutSettings editor={current} {baseName} />
		{/if}
	</Page>
{/if}
