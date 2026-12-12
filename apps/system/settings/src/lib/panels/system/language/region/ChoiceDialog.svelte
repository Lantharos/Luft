<script lang="ts">
	import { t } from '@luft/i18n';
	import Check from '@luft/symbols/icons/check';
	import { Dialog, SearchField } from '@luft/ui';

	export interface Choice {
		value: string;
		label: string;
		detail?: string;
	}

	interface Props {
		title: string;
		search: string;
		choices: Choice[];
		current: string;
		onchoose: (value: string) => void;
		onclose: () => void;
	}

	let { title, search, choices, current, onchoose, onclose }: Props = $props();

	let query = $state('');
	let list = $state<HTMLDivElement>();

	let needle = $derived(query.trim().toLowerCase());
	let shown = $derived(needle ? choices.filter((choice) => `${choice.label} ${choice.detail ?? ''}`.toLowerCase().includes(needle)) : choices);

	$effect(() => {
		const selected = list?.querySelector<HTMLElement>('[aria-selected="true"]');
		if (list && selected) list.scrollTop = selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2;
	});

	function choose(value: string) {
		if (value !== current) onchoose(value);
		onclose();
	}
</script>

<Dialog {title} {onclose}>
	<SearchField label={search} bind:value={query} onkeydown={(event) => event.key === 'Enter' && shown[0] && choose(shown[0].value)} />
	<div bind:this={list} class="choices" role="listbox" aria-label={title}>
		{#each shown as choice (choice.value)}
			<button type="button" role="option" aria-selected={choice.value === current} class="choice" onclick={() => choose(choice.value)}>
				<span class="flex min-w-0 flex-1 flex-col">
					<span class="truncate text-[14px] text-[var(--text)]">{choice.label}</span>
					{#if choice.detail}
						<span class="truncate text-[12.5px] text-[var(--text-muted)]">{choice.detail}</span>
					{/if}
				</span>
				<span class="check">
					{#if choice.value === current}
						<Check size={16} />
					{/if}
				</span>
			</button>
		{:else}
			<p class="px-3 py-6 text-center text-[13px] text-[var(--text-muted)]">{t('settings-region-no-match')}</p>
		{/each}
	</div>
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('settings-datetime-cancel')}</button>
	{/snippet}
</Dialog>

<style>
	.choices {
		position: relative;
		display: flex;
		height: 340px;
		flex-direction: column;
		gap: 2px;
		margin-inline: -8px;
		overflow-y: auto;
	}

	.choice {
		display: flex;
		min-height: 44px;
		align-items: center;
		gap: 12px;
		border-radius: 14px;
		padding: 8px 10px;
		text-align: left;
		color: var(--text-soft);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.choice:hover {
		background: var(--surface-hover);
	}

	.choice[aria-selected='true'] {
		background: var(--sidebar-active);
	}

	.check {
		display: grid;
		width: 16px;
		flex: none;
		place-items: center;
		color: var(--accent);
	}
</style>
