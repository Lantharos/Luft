<script lang="ts">
	import PrinterIcon from '@luft/symbols/icons/printer';
	import Trash2 from '@luft/symbols/icons/trash-2';
	import { t } from '@luft/i18n';
	import { ConfirmDialog, errorText } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Printer, PrintJob } from '#lib/bindings.js';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import DangerButton from '#lib/components/values/DangerButton.svelte';
	import { policy } from '#lib/state/policy.svelte.js';
	import { connection, needsAttention, status } from './describe';
	import Defaults from './page/Defaults.svelte';
	import Queue from './page/Queue.svelte';
	import Supplies from './page/Supplies.svelte';

	interface Props {
		printer: Printer;
		jobs: PrintJob[];
		onclose: () => void;
	}

	let { printer, jobs, onclose }: Props = $props();

	const queue = (name: string) => name.replace(/[^A-Za-z0-9]/g, '_');
	const managed = $derived(policy.current?.printers.some((listed) => queue(listed.name) === printer.name) ?? false);

	let removing = $state(false);
	let note = $state('');
	let failed = $state(false);

	let about = $derived(printer.message || [printer.model, connection(printer), printer.location].filter(Boolean).join(' · '));

	async function attempt(action: () => Promise<unknown>, done = '') {
		try {
			await action();
			note = done;
			failed = false;
		} catch (reason) {
			note = errorText(reason);
			failed = true;
		}
	}

	const configure = (option: string, value: string) => attempt(() => commands.printersConfigure({ name: printer.name, options: { [option]: value } }));
</script>

{#snippet troubled()}
	<span class="grid size-[52px] flex-none place-items-center rounded-[16px] bg-[var(--danger)] text-white"><PrinterIcon size={31} /></span>
{/snippet}

<SubPage title={printer.description} {onclose}>
	<StateHero title={status(printer)} detail={note && !failed ? note : about} icon={PrinterIcon} tint="devices" leading={needsAttention(printer) ? troubled : undefined}>
		{#snippet trailing()}
			<button type="button" class="button" onclick={() => attempt(() => commands.printersTestPage({ name: printer.name }), t('settings-printers-test-page-sent'))}>
				{t('settings-printers-test-page')}
			</button>
		{/snippet}
	</StateHero>
	{#if failed}
		<p class="-my-3 px-2 text-[13px] text-[var(--danger)]">{note}</p>
	{/if}

	{#if printer.markers.length}
		<Supplies markers={printer.markers} />
	{/if}

	<Defaults {printer} onconfigure={configure} ondefault={() => attempt(() => commands.printersSetDefault({ name: printer.name }))} />

	<Queue {jobs} oncancel={(job) => attempt(() => commands.printersCancelJob({ printer: printer.name, job: job.id }))} />

	{#if !printer.temporary}
		<DangerButton title={t('settings-printers-remove')} icon={Trash2} disabled={managed} onclick={() => (removing = true)} />
	{/if}
</SubPage>

{#if removing}
	<ConfirmDialog
		title={t('settings-printers-remove-confirm', { name: printer.description })}
		description={t('settings-printers-remove-confirm-description')}
		action={t('settings-printers-remove')}
		danger
		run={async () => {
			await commands.printersRemove({ name: printer.name });
			onclose();
		}}
		onclose={() => (removing = false)}
	/>
{/if}
