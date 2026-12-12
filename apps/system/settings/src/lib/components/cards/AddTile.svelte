<script lang="ts">
	import Plus from '@luft/symbols/icons/plus';

	interface Props {
		title: string;
		span?: number;
		disabled?: boolean;
		onclick: () => void;
	}

	let { title, span = 2, disabled = false, onclick }: Props = $props();
</script>

<button type="button" class="add" style:--span={span} {disabled} {onclick}>
	<span class="glyph"><Plus size={18} /></span>
	<span class="truncate">{title}</span>
</button>

<style>
	.add {
		display: flex;
		min-width: 0;
		min-height: 60px;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding: 14px;
		border-radius: 22px;
		background: var(--card);
		font-size: 13.5px;
		font-weight: 500;
		color: var(--text-muted);
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			color var(--motion-tap) var(--ease-decelerate);
	}

	.add:hover:not(:disabled) {
		background: var(--card-hover);
		color: var(--text);
	}

	.add:disabled {
		opacity: 0.45;
	}

	.glyph {
		display: grid;
		width: 36px;
		height: 36px;
		place-items: center;
		border-radius: 50%;
		background: var(--control);
		color: var(--text-soft);
	}
</style>
