<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		description?: string;
		leading: Snippet;
		children?: Snippet;
	}

	let { title, description, leading, children }: Props = $props();
</script>

<div class="row">
	<div class="main">
		{@render leading()}
		<span class="text">
			<span class="title">{title}</span>
			{#if description}
				<span class="description">{description}</span>
			{/if}
		</span>
	</div>
	{#if children}
		<div class="trailing">{@render children()}</div>
	{/if}
</div>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: 4px;
		padding-right: 14px;
	}

	.main {
		display: flex;
		min-width: 0;
		min-height: 56px;
		flex: 1;
		align-items: center;
		gap: 14px;
		padding: 11px 12px 11px 14px;
	}

	.text {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
		gap: 2px;
	}

	.title {
		overflow: hidden;
		font-size: 14px;
		font-weight: 500;
		color: var(--text);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.description {
		font-size: 12.5px;
		line-height: 1.4;
		color: var(--text-quiet);
	}

	.trailing {
		display: flex;
		flex: none;
		align-items: center;
		gap: 10px;
		font-size: 13px;
		color: var(--text-muted);
	}
</style>
