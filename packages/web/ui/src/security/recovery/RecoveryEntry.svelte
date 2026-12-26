<script lang="ts">
	import WordField from './WordField.svelte';
	import { completeWord, KEY_WORDS } from './words';

	let { label, value = $bindable(), error = '' }: {
		label: string;
		value: string;
		error?: string;
	} = $props();

	let words = $state<string[]>(Array(KEY_WORDS).fill(''));
	const fields: WordField[] = [];

	$effect(() => {
		const completed = words.map(completeWord);
		value = completed.every(Boolean) ? completed.join(' ') : '';
	});

	function paste(index: number, parts: string[]) {
		if (parts.length === KEY_WORDS) index = 0;
		if (index + parts.length > KEY_WORDS || parts.some((word) => !/^[a-z]+$/.test(word))) return;
		words.splice(index, parts.length, ...parts);
		fields[Math.min(index + parts.length, KEY_WORDS - 1)].focus();
	}
</script>

<fieldset>
	<legend>{label}</legend>
	<div class={['words', { invalid: Boolean(error) }]}>
		{#each words as _, index (index)}
			<WordField
				bind:this={fields[index]}
				bind:value={words[index]}
				position={index + 1}
				label={label + ' ' + (index + 1)}
				onprevious={index ? () => fields[index - 1].focus() : undefined}
				onnext={index < KEY_WORDS - 1 ? () => fields[index + 1].focus() : undefined}
				onwords={(parts) => paste(index, parts)}
			/>
		{/each}
	</div>
	{#if error}<p role="alert">{error}</p>{/if}
</fieldset>

<style>
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend, p {
		padding-inline: 4px;
		color: var(--text-soft);
		font-size: 13px;
	}

	.words {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 2px;
		margin-top: 6px;
		padding: 6px;
		border-radius: 14px;
		box-shadow: inset 0 0 0 1px var(--control-edge);
	}

	.words:focus-within {
		box-shadow: inset 0 0 0 1.5px var(--control-focus);
	}

	.invalid {
		box-shadow: inset 0 0 0 1.5px var(--danger);
	}

	p {
		margin-top: 6px;
		color: var(--danger);
	}
</style>
