<script lang="ts">
	import X from '@luft/symbols/icons/x';
	import { t } from '@luft/i18n';
	import { ago, IconButton, Row, Section } from '@luft/ui';
	import type { PrintJob } from '#lib/bindings.js';

	interface Props {
		jobs: PrintJob[];
		oncancel: (job: PrintJob) => void;
	}

	let { jobs, oncancel }: Props = $props();

	const HELD = 4;
	const PRINTING = 5;

	function jobState(job: PrintJob) {
		if (job.state === PRINTING) return t('settings-printers-job-printing');
		if (job.state === HELD) return t('settings-printers-job-held');
		return t('settings-printers-job-waiting');
	}
</script>

<Section title={t('settings-printers-queue')}>
	{#each jobs as job (job.id)}
		<Row title={job.name || t('settings-printers-job-untitled')} description={`${jobState(job)} · ${job.owner} · ${ago(job.created)}`}>
			{#if job.mine}
				<IconButton icon={X} label={t('settings-printers-job-cancel')} onclick={() => oncancel(job)} />
			{/if}
		</Row>
	{:else}
		<Row title={t('settings-printers-queue-empty')} />
	{/each}
</Section>
