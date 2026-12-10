<script lang="ts">
	import Plus from '@luft/symbols/icons/plus';
	import PrinterIcon from '@luft/symbols/icons/printer';
	import { t } from '@luft/i18n';
	import { ActionRow, Row, Section } from '@luft/ui';
	import { commands, type PrintersState } from '#lib/bindings.js';
	import AddDialog from './AddDialog.svelte';
	import { jobsFor, needsAttention, summary } from './describe';

	interface Props {
		known: PrintersState;
		focused: boolean;
		onopen: (name: string) => void;
	}

	let { known, focused, onopen }: Props = $props();

	let section = $state<HTMLElement>();

	$effect(() => {
		if (focused) section?.scrollIntoView({ block: 'start' });
	});

	let adding = $state(false);

	let printers = $derived([...known.printers].sort((left, right) => Number(right.default) - Number(left.default) || left.description.localeCompare(right.description)));

	function waiting(name: string) {
		const count = jobsFor(name, known.jobs).length;
		return count ? t('settings-printers-waiting', { count }) : '';
	}

	function added(name: string) {
		adding = false;
		onopen(name);
	}
</script>

<div bind:this={section} class="scroll-mt-4">
	<Section title={t('settings-page-printers')}>
		{#each printers as printer (printer.name)}
			<ActionRow
				title={printer.description}
				description={[printer.default ? t('settings-printers-default') : '', summary(printer), waiting(printer.name)].filter(Boolean).join(' · ')}
				alert={needsAttention(printer)}
				icon={PrinterIcon}
				onclick={() => onopen(printer.name)}
			/>
		{/each}
		{#each known.available as printer (printer.name)}
			<Row title={printer.description || printer.name} description={printer.location || t('settings-printers-available')} icon={PrinterIcon}>
				<button type="button" class="button" onclick={() => commands.printersAddAvailable({ name: printer.name })}>{t('settings-printers-add-button')}</button>
			</Row>
		{/each}
		<Row title={t('settings-printers-add')} icon={Plus} onclick={() => (adding = true)} />
	</Section>
</div>

{#if adding}
	<AddDialog onadded={added} onclose={() => (adding = false)} />
{/if}
