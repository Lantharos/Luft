<script lang="ts">
	import MonitorX from '@luft/symbols/icons/monitor-x';
	import { t } from '@luft/i18n';
	import { ActionRow, Dialog } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Problem } from '#lib/bindings.js';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import ProblemDialog from './ProblemDialog.svelte';
	import { problemTime } from './when';

	let list = $state<Problem[]>([]);
	let listing = $state(false);
	let open = $state<Problem | null>(null);

	function choose() {
		if (list.length === 1) open = list[0];
		else listing = true;
	}

	commands.aboutProblems().then((loaded) => (list = loaded));
</script>

{#if list.length}
	<Card title={t('settings-about-problems')} icon={MonitorX} span={2} onclick={choose}>
		<BigValue value={String(list.length)} />
		<span class="truncate text-[13px] text-[var(--text-muted)]">{problemTime(list[0].time)}</span>
	</Card>
{/if}

{#if listing}
	<Dialog title={t('settings-about-problems')} wide onclose={() => (listing = false)}>
		<div class="row-group">
			{#each list as problem (problem.id)}
				<ActionRow
					icon={MonitorX}
					title={t('settings-about-problem-gpu')}
					description={t('settings-about-problem-summary', { when: problemTime(problem.time) })}
					onclick={() => ((listing = false), (open = problem))}
				/>
			{/each}
		</div>
		{#snippet actions()}
			<button type="button" class="button primary" onclick={() => (listing = false)}>{t('settings-about-done')}</button>
		{/snippet}
	</Dialog>
{/if}

{#if open}
	<ProblemDialog problem={open} onclose={() => (open = null)} />
{/if}
