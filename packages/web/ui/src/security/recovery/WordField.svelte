<script lang="ts">
	import { completeWord } from './words';

	interface Props {
		value: string;
		label: string;
		error?: string;
		onnext?: () => void;
		position?: number;
		onprevious?: () => void;
		onwords?: (words: string[]) => void;
	}

	let { value = $bindable(), label, error = '', onnext, position, onprevious, onwords }: Props = $props();

	const id = $props.id();

	let input = $state<HTMLInputElement>();
	const completed = $derived(completeWord(value));
	const rest = $derived(completed && value.length < completed.length ? completed.slice(value.length) : '');

	export function focus() {
		input?.focus({ preventScroll: true });
	}

	function change(event: Event & { currentTarget: HTMLInputElement }) {
		value = event.currentTarget.value.toLowerCase().replace(/[^a-z]/g, '');
		event.currentTarget.value = value;
	}

	function paste(event: ClipboardEvent) {
		if (!onwords || !event.clipboardData) return;
		const words = event.clipboardData
			.getData('text')
			.trim()
			.toLowerCase()
			.split(/\s+/)
			.map((token) => token.replace(/^\d+[.)]?/, ''))
			.filter(Boolean);
		if (words.length < 2) return;
		event.preventDefault();
		onwords(words);
	}

	function keydown(event: KeyboardEvent) {
		if (event.key === 'Backspace' && !value && onprevious) {
			event.preventDefault();
			onprevious();
			return;
		}
		if (event.key !== ' ' && event.key !== 'Enter' && event.key !== 'Tab') return;
		if (event.key === ' ') event.preventDefault();
		if (completed) value = completed;
		if (event.key !== 'Tab' && onnext) {
			event.preventDefault();
			onnext();
		}
	}
</script>

<div class={['field', { cell: position !== undefined }]}>
	<label class="label" for={id}>{position ? position + '.' : label}</label>
	<div class="control">
		<input
			bind:this={input}
			aria-label={label}
			onpaste={paste}
			{id}
			class={['text-field', { invalid: Boolean(error) || Boolean(position && !completed && value.length >= 4) }]}
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			aria-invalid={Boolean(error)}
			{value}
			oninput={change}
			onkeydown={keydown}
			onblur={() => completed && (value = completed)}
		/>
		{#if rest}
			<span class="completion" aria-hidden="true"><span class="typed">{value}</span>{rest}</span>
		{/if}
	</div>
	{#if error}
		<p class="error">{error}</p>
	{/if}
</div>

<style>
	.field {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 6px;
	}

	.control {
		position: relative;
	}

	.label {
		padding-inline: 4px;
		font-size: 13px;
		color: var(--text-soft);
	}

	.text-field {
		color: var(--text);
		box-shadow: inset 0 0 0 1px var(--control-edge);
	}

	.text-field:focus {
		box-shadow: inset 0 0 0 1.5px var(--control-focus);
	}

	.invalid,
	.invalid:focus {
		box-shadow: inset 0 0 0 1.5px var(--danger);
	}

	.completion {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		padding-inline: 14px;
		font-size: 13px;
		white-space: pre;
		color: var(--text-muted);
		pointer-events: none;
	}

	.typed {
		color: transparent;
	}

	.error {
		padding-inline: 14px;
		font-size: 12.5px;
		line-height: 1.4;
		color: var(--danger);
	}

	.cell {
		flex-direction: row;
		align-items: center;
		border-radius: 9px;
		gap: 0;
	}

	.cell:focus-within {
		background: var(--surface);
	}

	.cell .label {
		width: 25px;
		flex-shrink: 0;
		text-align: right;
		color: var(--text-muted);
	}

	.cell .control {
		min-width: 0;
		flex: 1;
	}

	.cell .text-field, .cell .completion {
		padding-inline: 3px;
		height: 32px;
		background: transparent;
		box-shadow: none;
		font-size: 13px;
	}

	.cell .invalid {
		color: var(--danger);
	}
</style>
