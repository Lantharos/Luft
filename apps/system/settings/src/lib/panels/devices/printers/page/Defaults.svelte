<script lang="ts">
	import BookOpen from '@luft/symbols/icons/book-open';
	import File from '@luft/symbols/icons/file';
	import Files from '@luft/symbols/icons/files';
	import Star from '@luft/symbols/icons/star';
	import { t } from '@luft/i18n';
	import { Select } from '@luft/ui';
	import type { Printer } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { colorOptions, papers, sideOptions } from '../describe';

	interface Props {
		printer: Printer;
		onconfigure: (option: string, value: string) => void;
		ondefault: () => void;
	}

	let { printer, onconfigure, ondefault }: Props = $props();

	const SIDE_ICONS: Record<string, typeof File> = { 'one-sided': File, 'two-sided-long-edge': BookOpen, 'two-sided-short-edge': Files };
	const INKS: Record<string, string[]> = { color: ['#3fb6d9', '#d9468f', '#e8c43a'], monochrome: ['#2b2b2b', '#6f6f6f', '#b4b4b4'] };

	let paperChoices = $derived(papers(printer));
	let sides = $derived(sideOptions(printer));
	let colors = $derived(colorOptions(printer));
</script>

<Dash>
	<ToggleTile
		title={t('settings-printers-default')}
		description={t('settings-printers-make-default-description')}
		icon={Star}
		checked={printer.default}
		disabled={printer.default}
		onchange={ondefault}
	/>
	{#if paperChoices.length > 1}
		<Card title={t('settings-printers-paper')}>
			<Select label={t('settings-printers-paper')} options={paperChoices} value={printer.mediaDefault} onchange={(media) => onconfigure('media', media)} />
		</Card>
	{/if}
</Dash>

{#if sides.length > 1}
	<OptionTiles title={t('settings-printers-sides')} options={sides} value={printer.sidesDefault} onchange={(side) => onconfigure('sides', side)}>
		{#snippet visual(option)}
			{const Icon = $derived(SIDE_ICONS[option.value])}
			<Icon size={26} />
		{/snippet}
	</OptionTiles>
{/if}

{#if colors.length > 1}
	<OptionTiles title={t('settings-printers-color')} options={colors} value={printer.colorModeDefault} onchange={(mode) => onconfigure('print-color-mode', mode)}>
		{#snippet visual(option)}
			<span class="flex -space-x-1.5">
				{#each INKS[option.value] as ink (ink)}
					<span class="ink" style:background={ink}></span>
				{/each}
			</span>
		{/snippet}
	</OptionTiles>
{/if}

<style>
	.ink {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		box-shadow: 0 0 0 2px var(--card);
	}
</style>
