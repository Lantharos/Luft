<script lang="ts">
	import { t } from '@luft/i18n';
	import ArrowRight from '@luft/symbols/icons/arrow-right';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import { MenuButton, MenuItem, MenuSeparator, TextCell, tooltip } from '@luft/ui';
	import type { DeadKey, Pair } from '#lib/bindings.js';
	import type { LayoutEditor } from '../editor.svelte';

	interface Props {
		editor?: LayoutEditor;
		key: DeadKey;
		pair: Pair;
		index: number;
		problem?: string;
		readonly: boolean;
	}

	let { editor, key, pair, index, problem, readonly }: Props = $props();

	let next = $derived(pair.next ? editor?.dead(pair.next) : undefined);
	let others = $derived(editor?.layout.dead.filter((other) => other.keysym !== key.keysym) ?? []);

	function lastCharacter(value: string) {
		return [...value].slice(-1).join('');
	}

	function setBase(event: Event & { currentTarget: HTMLInputElement }) {
		const base = lastCharacter(event.currentTarget.value);
		event.currentTarget.value = base;
		editor?.updatePair(key.keysym, index, { base });
	}
</script>

<div class={['cell', { problem }]} data-index={index} {@attach problem ? tooltip(problem) : undefined}>
	{#if readonly}
		<span class="base">{pair.base}</span>
		<ArrowRight size={14} class="flex-none text-[var(--text-muted)]" />
		<span class="result truncate">{pair.text}</span>
	{:else}
		<TextCell value={pair.base} label={t('keyboards-pair-key')} placeholder="a" single large invalid={Boolean(problem)} oninput={setBase} />
		<ArrowRight size={14} class="flex-none text-[var(--text-muted)]" />
		{#if next}
			<span class="result chained truncate" {@attach tooltip(t('keyboards-pair-leads-into', { name: next.name }))}>{next.symbol}</span>
		{:else}
			<TextCell value={pair.text} label={t('keyboards-pair-makes')} placeholder="ž" large oninput={(event) => editor?.updatePair(key.keysym, index, { text: event.currentTarget.value })} />
		{/if}
		<MenuButton label={t('keyboards-pair-options')} class="more" align="end" minWidth={220}>
			{#snippet trigger()}
				<Ellipsis size={15} />
			{/snippet}
			{#snippet children(close)}
				{#each others as other (other.keysym)}
					<MenuItem
						checked={pair.next === other.keysym}
						onclick={() => {
							close();
							editor?.updatePair(key.keysym, index, { next: other.keysym, text: '' });
						}}>{t('keyboards-pair-lead-into', { name: other.name })}</MenuItem
					>
				{/each}
				{#if next}
					<MenuItem
						onclick={() => {
							close();
							editor?.updatePair(key.keysym, index, { next: undefined });
						}}>{t('keyboards-pair-make-text')}</MenuItem
					>
				{/if}
				{#if others.length || next}
					<MenuSeparator />
				{/if}
				<MenuItem
					danger
					onclick={() => {
						close();
						editor?.removePair(key.keysym, index);
					}}>{t('keyboards-remove')}</MenuItem
				>
			{/snippet}
		</MenuButton>
	{/if}
</div>

<style>
	.cell {
		display: flex;
		height: 100%;
		min-width: 0;
		align-items: center;
		gap: 6px;
		border-radius: 14px;
		padding-inline: 6px;
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			box-shadow var(--motion-tap) var(--ease-decelerate);
	}

	.cell:hover,
	.cell:focus-within {
		background: var(--surface-hover);
	}

	.cell.problem .base {
		color: var(--danger);
	}

	.base,
	.result {
		height: 34px;
		min-width: 0;
		border-radius: 10px;
		background: transparent;
		font-size: 17px;
		line-height: 34px;
		color: var(--text);
		outline: none;
	}

	.base {
		width: 34px;
		flex: none;
		text-align: center;
	}

	.result {
		flex: 1;
		padding-inline: 6px;
	}

	.chained {
		color: var(--secondary);
		text-decoration: underline 1.5px var(--accent);
		text-underline-offset: 5px;
	}

	.cell :global(.more) {
		display: grid;
		height: 28px;
		width: 28px;
		flex: none;
		place-items: center;
		border-radius: var(--radius-pill);
		color: var(--text-muted);
		opacity: 0;
		transition:
			opacity var(--motion-tap) var(--ease-decelerate),
			background-color var(--motion-tap) var(--ease-decelerate);
	}

	.cell:hover :global(.more),
	.cell:focus-within :global(.more),
	.cell :global(.more[aria-expanded='true']) {
		opacity: 1;
	}

	.cell :global(.more:hover) {
		background: var(--control);
		color: var(--text);
	}
</style>
