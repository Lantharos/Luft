<script lang="ts">
	import RotateCcw from '@luft/symbols/icons/rotate-ccw';
	import { t } from '@luft/i18n';
	import { MenuButton, MenuItem, MenuSeparator, tooltip } from '@luft/ui';
	import { degrees } from '#lib/viewport/turning.js';
	import type { Viewport } from '#lib/viewport/viewport.svelte.js';
	import { TURN_KEYS } from './shortcuts';

	interface Props {
		viewport: Viewport;
		width: number;
		height: number;
	}

	let { viewport, width, height }: Props = $props();
	let percent = $derived(Math.round(viewport.scale * viewport.ratio * 100));
	let angle = $derived((degrees(viewport.angle) + 360) % 360);
</script>

{#if viewport.rotated}
	<button
		type="button"
		class="chip tabular-nums"
		aria-label={t('easel-view-straighten')}
		onclick={() => viewport.rotateAt(0)}
		{@attach tooltip(t('easel-board-shortcut', { name: t('easel-view-straighten'), keys: TURN_KEYS.upright }))}
	>
		<RotateCcw size={15} />{t('easel-view-angle', { degrees: angle })}
	</button>
{/if}
<MenuButton label={t('easel-zoom')} class="chip tabular-nums" align="end">
	{#snippet trigger()}<span class="tabular-nums">{percent}%</span>{/snippet}
	{#snippet children(close)}
		<MenuItem onclick={() => (close(), viewport.zoomBy(1.25))}>{t('easel-zoom-in')}</MenuItem>
		<MenuItem onclick={() => (close(), viewport.zoomBy(0.8))}>{t('easel-zoom-out')}</MenuItem>
		<MenuItem onclick={() => (close(), viewport.fit(width, height, true))}>{t('easel-zoom-fit')}</MenuItem>
		<MenuItem onclick={() => (close(), viewport.actualSize(width, height))}>{t('easel-zoom-actual')}</MenuItem>
		<MenuSeparator />
		<MenuItem onclick={() => (close(), viewport.turn(-1))}>{t('easel-view-rotate-left')}</MenuItem>
		<MenuItem onclick={() => (close(), viewport.turn(1))}>{t('easel-view-rotate-right')}</MenuItem>
	{/snippet}
</MenuButton>
