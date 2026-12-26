<script lang="ts">
	import PenLine from '@luft/symbols/icons/pen-line';
	import { t } from '@luft/i18n';
	import { tooltip } from '@luft/ui';
	import { describe, shown } from '#lib/keyboard/describe.js';
	import { levelNames, levelShortNames } from '#lib/keyboard/names.js';
	import { commands } from '#lib/bindings.js';
	import type { Symbol } from '#lib/bindings.js';
	import { EMPTY } from '#lib/layout/levels.js';
	import type { LayoutEditor } from '../editor.svelte';
	import SymbolPicker from './SymbolPicker.svelte';

	interface Props {
		editor: LayoutEditor;
		onescape: () => void;
	}

	let { editor, onescape }: Props = $props();

	const ARRANGED = [1, 3, 0, 2];

	let slots = $state<HTMLButtonElement[]>([]);
	let picking = $state<number | null>(null);
	let names = $state<string[]>(['', '', '', '']);

	let levels = $derived(editor.levels(editor.selected));

	$effect(() => {
		const current = levels;
		const dead = editor.layout.dead;
		void Promise.all(current.map((symbol) => describe(symbol, dead))).then((described) => {
			if (current === levels) names = described;
		});
	});

	export function focus() {
		slots[editor.level]?.focus();
	}

	function pick(level: number, symbol: Symbol) {
		editor.assign(symbol, editor.selected, level);
		picking = null;
		slots[level]?.focus();
	}

	function open(level: number) {
		editor.level = level;
		if (editor.placing) editor.place(editor.placing, editor.selected, level);
		else picking = level;
	}

	function editDead(symbol: Symbol) {
		editor.chosenDead = symbol.keysym;
		editor.tab = 'dead';
	}

	async function keydown(event: KeyboardEvent, level: number) {
		editor.level = level;
		if (event.key === 'Escape') {
			event.preventDefault();
			onescape();
		} else if (event.key === 'Backspace' || event.key === 'Delete') {
			event.preventDefault();
			editor.assign(EMPTY, editor.selected, level);
		} else if ([...event.key].length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== ' ') {
			event.preventDefault();
			editor.assign(await commands.layoutDescribe({ text: event.key }), editor.selected, level);
		}
	}
</script>

<div class="grid grid-cols-2 gap-1" role="group" aria-label={t('keyboards-inspector-label')}>
	{#each ARRANGED as level (level)}
		{const symbol = $derived(levels[level])}
		<div class={['slot', { current: editor.level === level, placing: editor.placing }]}>
			<button
				bind:this={slots[level]}
				type="button"
				class="pick"
				aria-label={t('keyboards-level-described', { level: levelNames()[level], name: names[level] })}
				{@attach tooltip(names[level] ? t('keyboards-level-described', { level: levelNames()[level], name: names[level] }) : levelNames()[level])}
				onclick={() => open(level)}
				onkeydown={(event) => void keydown(event, level)}
			>
				<span class="level">{levelShortNames()[level]}</span>
				<span class={['glyph', { dead: symbol.kind === 'dead', named: symbol.kind === 'function' }]}>{shown(symbol)}</span>
			</button>
			{#if symbol.kind === 'dead' && editor.dead(symbol.keysym)}
				<button type="button" class="edit" aria-label={t('keyboards-inspector-edit', { name: names[level] })} {@attach tooltip(t('keyboards-inspector-edit-dead'))} onclick={() => editDead(symbol)}><PenLine size={13} /></button>
			{/if}
		</div>
	{/each}
</div>

{#if picking !== null && slots[picking]}
	{const level = $derived(picking)}
	<SymbolPicker {editor} anchor={slots[level]} onpick={(symbol) => pick(level, symbol)} onclose={() => (picking = null)} />
{/if}

<style>
	.slot {
		position: relative;
		min-width: 0;
		border-radius: 14px;
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.slot:hover {
		background: var(--surface-hover);
	}

	.slot.placing {
		box-shadow: inset 0 0 0 1px var(--accent-line);
	}

	.pick {
		display: flex;
		height: 64px;
		width: 100%;
		min-width: 0;
		flex-direction: column;
		justify-content: space-between;
		border-radius: 14px;
		padding: 8px 10px;
		text-align: left;
		outline: none;
	}

	.pick:focus-visible,
	.current .pick:focus {
		box-shadow: inset 0 0 0 1.5px var(--accent);
	}

	.level {
		font-size: 11.5px;
		color: var(--text-muted);
	}

	.current .level {
		color: var(--text-soft);
	}

	.glyph {
		height: 28px;
		overflow: hidden;
		font-size: 24px;
		line-height: 28px;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.dead {
		color: var(--secondary);
	}

	.named {
		font-size: 13px;
	}

	.edit {
		position: absolute;
		top: 6px;
		right: 6px;
		display: grid;
		height: 24px;
		width: 24px;
		place-items: center;
		border-radius: var(--radius-pill);
		color: var(--text-muted);
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			color var(--motion-tap) var(--ease-decelerate);
	}

	.edit:hover {
		background: var(--control);
		color: var(--text);
	}
</style>
