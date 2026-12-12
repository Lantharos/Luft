<script lang="ts">
	interface Props {
		value: string;
		unit?: string | null;
		size?: 'medium' | 'large';
		mono?: boolean;
	}

	let { value, unit, size = 'large', mono = false }: Props = $props();
</script>

<span class={['value', size]} class:font-mono={mono} data-selectable>
	{value}{#if unit}<small>{unit}</small>{/if}
</span>

<style>
	.value {
		overflow: hidden;
		font-weight: 600;
		line-height: 1.15;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.large {
		font-size: 28px;
		letter-spacing: -0.02em;
	}

	.medium {
		font-size: 17px;
		letter-spacing: -0.01em;
	}

	small {
		margin-left: 4px;
		font-size: 14px;
		font-weight: 500;
		letter-spacing: 0;
		color: var(--text-muted);
	}

	.font-mono {
		font-weight: 500;
		letter-spacing: 0;
	}

	.large.font-mono {
		font-size: 24px;
	}

	.medium.font-mono {
		font-size: 15px;
	}
</style>
