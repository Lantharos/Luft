<script lang="ts">
	import { t } from '@luft/i18n';
	import { MenuButton, MenuItem, MenuSeparator, tooltip } from '@luft/ui';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import type { Snippet } from 'svelte';
	import { send, showInFolder } from '#lib/bridge/index.js';
	import { openFile } from '#lib/app/actions.js';
	import { library } from '#lib/library/library.svelte.js';

	let { children: extra }: { children?: Snippet<[() => void]> } = $props();
</script>

<MenuButton class="icon-button" label={t('magpie-more')} align="end" {@attach tooltip(t('magpie-more'))}>
	{#snippet trigger()}<Ellipsis size={18} />{/snippet}
	{#snippet children(close)}
		{#if extra}
			{@render extra(close)}
			<MenuSeparator />
		{/if}
		{#if library.current}
			<MenuItem
				onclick={() => {
					close();
					void send(library.current!.path);
				}}>{t('magpie-send')}</MenuItem
			>
			<MenuItem
				leaves
				onclick={() => {
					close();
					void showInFolder(library.current!.path);
				}}>{t('magpie-show-in-folder')}</MenuItem
			>
		{/if}
		<MenuItem
			onclick={() => {
				close();
				void openFile();
			}}>{t('magpie-open')}</MenuItem
		>
	{/snippet}
</MenuButton>
