<script lang="ts">
	import { t } from '@luft/i18n';
	import { tooltip } from '@luft/ui';
	import GalleryHorizontalEnd from '@luft/symbols/icons/gallery-horizontal-end';
	import ListMusic from '@luft/symbols/icons/list-music';
	import PanelLeft from '@luft/symbols/icons/panel-left';
	import { chrome } from '#lib/app/chrome.svelte.js';
	import type { Group } from '#lib/library/kinds.js';

	let { group }: { group: Group } = $props();

	let pressed = $derived(group === 'visual' ? chrome.strip : chrome.panel);
	let label = $derived(group === 'visual' ? t('magpie-panel-thumbnails') : group === 'audio' ? t('magpie-panel-queue') : t('magpie-panel-pages'));
	let Icon = $derived(group === 'visual' ? GalleryHorizontalEnd : group === 'audio' ? ListMusic : PanelLeft);

	function toggle() {
		if (group === 'visual') chrome.toggleStrip();
		else chrome.panel = !chrome.panel;
	}
</script>

<button type="button" class={['icon-button', { on: pressed }]} aria-label={label} aria-pressed={pressed} onclick={toggle} {@attach tooltip(label)}>
	<Icon size={17} />
</button>

<style>
	.on {
		background: var(--surface-hover);
		color: var(--text);
	}
</style>
