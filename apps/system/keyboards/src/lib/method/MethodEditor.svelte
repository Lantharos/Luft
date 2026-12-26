<script lang="ts">
	import { t } from '@luft/i18n';
	import { onDestroy, onMount } from 'svelte';
	import { Segmented } from '@luft/ui';
	import Page from '#lib/shell/Page.svelte';
	import SourceActions from '#lib/shell/SourceActions.svelte';
	import UndoButtons from '#lib/shell/UndoButtons.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import { UNTIL_CHOSEN } from '#lib/state/chooser.js';
	import { toast } from '#lib/state/toast.svelte.js';
	import { commands } from '#lib/bindings.js';
	import { MethodEditor, type Tab } from './editor.svelte';
	import EntryTable from './EntryTable.svelte';
	import MethodSettings from './MethodSettings.svelte';
	import TryMethod from './TryMethod.svelte';

	interface Props {
		id: string;
	}

	let { id }: Props = $props();

	const tabs: { value: Tab; label: string }[] = $derived([
		{ value: 'rules', label: t('keyboards-method-tab-rules') },
		{ value: 'words', label: t('keyboards-method-tab-words') },
		{ value: 'sequences', label: t('keyboards-method-tab-sequences') },
		{ value: 'settings', label: t('keyboards-tab-settings') }
	]);
	const TAB_SHORTCUTS: Record<string, Tab> = { Digit1: 'rules', Digit2: 'words', Digit3: 'sequences', Digit4: 'settings' };

	let editor = $state<MethodEditor | null>(null);

	onMount(() => {
		commands.methodOpen({ id })
			.then((method) => (editor = new MethodEditor(method, () => void app.refresh())))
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
		await commands.methodDelete({ id });
		await app.removed();
	}
</script>

<svelte:window onkeydown={switchTab} />

{#if editor}
	{const current = $derived(editor)}
	<Page title={current.method.name} wide>
		{#snippet actions()}
			<UndoButtons target={current} />
			<SourceActions
				selection={{ kind: 'method', id }}
				onuse={() => commands.methodUse({ id })}
				exports={[{ label: t('keyboards-method-export'), run: () => commands.methodExport({ id }, UNTIL_CHOSEN) }]}
				onremove={remove}
			/>
		{/snippet}
		<div class="grid items-start gap-8 min-[1100px]:grid-cols-[minmax(0,1fr)_340px]">
			<div class="flex min-w-0 flex-col gap-6">
				<div class="w-[440px] max-w-full">
					<Segmented label={t('keyboards-tabs')} options={tabs} value={current.tab} onchange={(tab) => (current.tab = tab)} />
				</div>
				{#if current.tab === 'rules'}
					<EntryTable editor={current} table="rules" add={t('keyboards-method-rules-add')} context empty={t('keyboards-method-rules-empty')} />
				{:else if current.tab === 'words'}
					<EntryTable editor={current} table="words" add={t('keyboards-method-words-add')} empty={t('keyboards-method-words-empty')} />
				{:else if current.tab === 'sequences'}
					<EntryTable editor={current} table="sequences" add={t('keyboards-method-sequences-add')} empty={t('keyboards-method-sequences-empty')} />
				{:else}
					<MethodSettings editor={current} />
				{/if}
			</div>
			<section class="min-[1100px]:sticky min-[1100px]:top-2">
				<TryMethod editor={current} />
			</section>
		</div>
	</Page>
{/if}
