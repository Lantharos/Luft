<script lang="ts" generics="T extends string | number">
	import type { Snippet } from 'svelte';

	interface Option {
		value: T;
		label: string;
	}

	type Heading = { title: string; label?: string } | { title?: string; label: string };

	interface Props {
		description?: string;
		options: Option[];
		value: T | null;
		disabled?: boolean;
		large?: boolean;
		onchange: (value: T) => void;
		visual: Snippet<[option: Option, selected: boolean]>;
	}

	let { title, label, description, options, value, disabled = false, large = false, onchange, visual }: Props & Heading = $props();
	const id = $props.id();
</script>

<section class="@container flex flex-col gap-2.5">
	{#if title}
		<h2 class="truncate px-2 text-[15px] font-semibold">{title}</h2>
	{/if}
	{#if description}
		<p id={id} class="-mt-1 px-2 text-[13px] text-[var(--text-quiet)]">{description}</p>
	{/if}
	<div
		class="tiles"
		role="radiogroup"
		aria-label={label ?? title}
		aria-describedby={description ? id : undefined}
		style:--count={options.length}
		style:--compact-count={options.length === 4 ? 2 : Math.min(options.length, 3)}
	>
		{#each options as option (option.value)}
			{const selected = $derived(option.value === value)}
			<button type="button" role="radio" class={['option', { large, selected }]} aria-checked={selected} {disabled} onclick={() => onchange(option.value)}>
				<span class="visual">{@render visual(option, selected)}</span>
				<span class="label">{option.label}</span>
			</button>
		{/each}
	</div>
</section>

<style>
	.tiles {
		display: grid;
		grid-template-columns: repeat(var(--count), minmax(0, 1fr));
		gap: 8px;
	}

	@container (max-width: 460px) {
		.tiles {
			grid-template-columns: repeat(var(--compact-count), minmax(0, 1fr));
		}
	}

	.option {
		display: flex;
		min-width: 0;
		flex-direction: column;
		align-items: center;
		gap: 9px;
		padding: 14px 8px 11px;
		border-radius: 15px;
		background: var(--card);
		color: var(--text-soft);
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			box-shadow var(--motion-tap) var(--ease-decelerate),
			color var(--motion-tap) var(--ease-decelerate);
	}

	.option:hover:not(:disabled) {
		background: var(--card-hover);
	}

	.option:disabled {
		opacity: 0.45;
	}

	.option.selected {
		box-shadow: inset 0 0 0 2px var(--accent);
		background: color-mix(in oklab, var(--accent) 9%, transparent);
		color: var(--text);
	}

	.visual {
		display: grid;
		height: 46px;
		place-items: center;
		color: var(--text-muted);
		transition: color var(--motion-tap) var(--ease-decelerate);
	}

	.large {
		padding: 8px 8px 11px;
	}

	.large .visual {
		display: block;
		width: 100%;
		height: auto;
	}

	.selected .visual {
		color: var(--accent);
	}

	.label {
		max-width: 100%;
		overflow: hidden;
		font-size: 13px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
