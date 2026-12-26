<script lang="ts">
	import { t } from '@luft/i18n';
	import { onMount } from 'svelte';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import { MenuButton } from '@luft/ui';
	import { PHYSICAL, TYPING } from '#lib/keyboard/geometry.js';
	import Keyboard from '#lib/keyboard/Keyboard.svelte';
	import ShapeItems from '#lib/keyboard/ShapeItems.svelte';
	import { commands } from '#lib/bindings.js';
	import Page from '#lib/shell/Page.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import { toast } from '#lib/state/toast.svelte.js';
	import KeyLevels from './KeyLevels.svelte';
	import { LayoutViewer } from './viewer.svelte';

	interface Props {
		id: string;
	}

	let { id }: Props = $props();

	let viewer = $state<LayoutViewer | null>(null);
	let custom = $state(false);

	onMount(() => {
		commands.layoutView({ id })
			.then(({ custom: editable, ...layout }) => {
				custom = editable;
				viewer = new LayoutViewer(layout, app.sources.find(([type]) => type === 'xkb')?.[1] ?? null);
			})
			.catch((error) => {
				toast.fail(error);
				app.select(app.first());
			});
	});

	function key(event: KeyboardEvent, down: boolean) {
		const name = PHYSICAL[event.code];
		if (!viewer || !name || app.creating || event.repeat) return;
		viewer.press(name, down);
		if (!TYPING.has(name) || event.ctrlKey || event.metaKey) return;
		event.preventDefault();
		if (down) viewer.select(name);
	}
</script>

<svelte:window onkeydown={(event) => key(event, true)} onkeyup={(event) => key(event, false)} onblur={() => viewer?.release()} />

{#if viewer}
	{const current = $derived(viewer)}
	<Page title={current.layout.name}>
		{#snippet actions()}
			{#if custom}
				<button type="button" class="button" onclick={() => app.select({ kind: 'layout', id })}>{t('keyboards-view-edit')}</button>
			{:else}
				<button type="button" class="button" onclick={() => (app.creating = { kind: 'layout', from: id })}>{t('keyboards-view-copy')}</button>
			{/if}
			<MenuButton label={t('keyboards-more')} class="icon-button" align="end" minWidth={200}>
				{#snippet trigger()}
					<Ellipsis size={18} />
				{/snippet}
				{#snippet children(close)}
					<ShapeItems value={current.geometry} onchange={(geometry) => current.setGeometry(geometry)} {close} />
				{/snippet}
			</MenuButton>
		{/snippet}
		<section class="flex flex-col gap-6 pt-4">
			<Keyboard board={current} level={current.level || null} onlatch={(name) => current.latch(name)} />
			<KeyLevels levels={current.levels(current.selected)} level={current.level} thirdLevel={current.usesThirdLevel} dead={current.layout.dead} />
		</section>
	</Page>
{/if}
