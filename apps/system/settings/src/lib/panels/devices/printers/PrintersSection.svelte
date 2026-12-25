<script lang="ts">
	import { t } from '@luft/i18n';
	import { commands, type PrintersState } from '#lib/bindings.js';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import HeadButton from '#lib/components/cards/HeadButton.svelte';
	import AddDialog from './AddDialog.svelte';
	import PrinterTile from './PrinterTile.svelte';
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
	<Group title={t('settings-page-printers')}>
		{#snippet action()}
			<HeadButton label={t('settings-printers-add-open')} onclick={() => (adding = true)} />
		{/snippet}
		{#if printers.length || known.available.length}
			<Dash>
				{#each printers as printer (printer.name)}
					<PrinterTile
						name={printer.description}
						detail={[printer.default ? t('settings-printers-default') : '', summary(printer), waiting(printer.name)].filter(Boolean).join(' · ')}
						alert={needsAttention(printer)}
						onclick={() => onopen(printer.name)}
					/>
				{/each}
				{#each known.available as printer (printer.name)}
					<PrinterTile name={printer.description || printer.name} detail={printer.location || t('settings-printers-available')}>
						{#snippet action()}
							<button type="button" class="button" onclick={() => commands.printersAddAvailable({ name: printer.name })}>{t('settings-printers-add-button')}</button>
						{/snippet}
					</PrinterTile>
				{/each}
			</Dash>
		{/if}
	</Group>
</div>

{#if adding}
	<AddDialog onadded={added} onclose={() => (adding = false)} />
{/if}
