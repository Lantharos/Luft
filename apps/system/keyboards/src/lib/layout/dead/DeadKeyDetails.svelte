<script lang="ts">
	import { t } from '@luft/i18n';
	import PenLine from '@luft/symbols/icons/pen-line';
	import { Popover, TextField, tooltip } from '@luft/ui';
	import type { DeadKey } from '#lib/bindings.js';
	import type { LayoutEditor } from '../editor.svelte';

	interface Props {
		editor: LayoutEditor;
		key: DeadKey;
	}

	let { editor, key }: Props = $props();

	let button = $state<HTMLButtonElement>();
	let open = $state(false);
	let name = $state<TextField>();

	$effect(() => {
		if (open && name) requestAnimationFrame(() => name?.focus());
	});
</script>

<button bind:this={button} type="button" class="icon-button" aria-label={t('keyboards-dead-edit-details')} aria-expanded={open} {@attach tooltip(t('keyboards-dead-edit-details'))} onclick={() => (open = !open)}>
	<PenLine size={17} />
</button>

{#if open && button}
	<Popover anchor={button} label={t('keyboards-dead-details', { name: key.name })} role="dialog" align="end" minWidth={320} maxHeight={360} onclose={() => (open = false)}>
		<div class="flex flex-col gap-3 p-2.5" data-own-undo>
			<TextField bind:this={name} label={t('keyboards-name')} showLabel bind:value={() => key.name, (value) => editor.updateDead(key.keysym, 'name', value)} />
			<div class="grid grid-cols-2 gap-3">
				<TextField label={t('keyboards-dead-symbol')} showLabel bind:value={() => key.symbol, (value) => editor.updateDead(key.keysym, 'symbol', value)} />
				<TextField label={t('keyboards-dead-spacing')} showLabel bind:value={() => key.spacing, (value) => editor.updateDead(key.keysym, 'spacing', value)} />
			</div>
		</div>
	</Popover>
{/if}
