<script lang="ts">
	import { AppIcon } from '@luft/ui';
	import { desktopId } from '#lib/tasks/icons.js';

	export interface Fact {
		label: string;
		value: string | string[] | null | undefined;
		mono?: boolean;
		app?: { key: string; icon: string | null };
	}

	interface Props {
		title: string;
		note?: string;
		facts: Fact[];
	}

	let { title, note, facts }: Props = $props();

	let shown = $derived(facts.filter((fact) => (Array.isArray(fact.value) ? fact.value.length : fact.value)));
</script>

{#if note || shown.length}
	<section class="flex flex-col gap-2">
		<h2 class="px-1 text-[13px] font-medium text-[var(--text-soft)]">{title}</h2>
		{#if note}
			<p class="px-1 text-[13px]">{note}</p>
		{/if}
		{#if shown.length}
			<dl class="facts">
				{#each shown as fact (fact.app?.key ?? fact.label)}
					<div class={['fact', { app: fact.app }]}>
						<dt>
							{#if fact.app}
								<AppIcon icon={fact.app.icon} id={desktopId(fact.app.key)} size={22} />
							{/if}
							<span class="truncate">{fact.label}</span>
						</dt>
						<dd class={{ 'font-mono': fact.mono, mono: fact.mono }} data-selectable>
							{#each [fact.value].flat() as line (line)}
								<span class="block truncate">{line}</span>
							{/each}
						</dd>
					</div>
				{/each}
			</dl>
		{/if}
	</section>
{/if}

<style>
	.facts {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
		column-gap: 32px;
		padding-inline: 4px;
	}

	.fact {
		display: flex;
		min-width: 0;
		align-items: baseline;
		justify-content: space-between;
		gap: 16px;
		padding-block: 9px;
		border-bottom: 1px solid var(--hairline);
		font-size: 13px;
	}

	dt {
		flex: none;
		color: var(--text-muted);
	}

	.app {
		align-items: center;
	}

	.app dt {
		display: flex;
		min-width: 0;
		flex: 0 1 auto;
		align-items: center;
		gap: 10px;
		color: var(--text);
	}

	dd {
		min-width: 0;
		overflow: hidden;
		text-align: right;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.mono {
		font-size: 12px;
		font-variant-ligatures: none;
	}
</style>
