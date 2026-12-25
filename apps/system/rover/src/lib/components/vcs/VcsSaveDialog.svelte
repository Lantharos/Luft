<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { Checkbox, Dialog, Spinner, TextField } from '@luft/ui';
	import VcsBadge from '#lib/components/vcs/VcsBadge.svelte';
	import type { VcsState } from '#lib/vcs/state.svelte.js';

	interface Props {
		vcs: VcsState;
	}

	let { vcs }: Props = $props();
	let message = $state('');
	let field = $state<TextField>();
	let selected = $state.raw<string[]>([]);

	let files = $derived(vcs.changedFiles);
	let canSubmit = $derived(Boolean(message.trim()) && selected.length > 0 && !vcs.busy);

	$effect(() => {
		field?.focus();
	});

	$effect(() => {
		if (!vcs.saveDialogOpen) return;
		untrack(() => {
			message = '';
			selected = vcs.saveFiles ?? files.map((file) => file.path);
		});
	});

	function toggle(path: string) {
		selected = selected.includes(path) ? selected.filter((item) => item !== path) : [...selected, path];
	}

	function close() {
		if (vcs.busy) return;
		vcs.saveDialogOpen = false;
		vcs.saveFiles = null;
	}

	function submit() {
		if (!canSubmit) return;
		void vcs.save(message.trim(), selected);
	}
</script>

{#if vcs.saveDialogOpen && vcs.project}
	<Dialog title={t('rover-menu-commit-changes')} wide onclose={close}>
		<TextField
			bind:this={field}
			label={t('rover-vcs-message')}
			showLabel
			placeholder={t('rover-vcs-message-placeholder')}
			bind:value={message}
			onkeydown={(event) => event.key === 'Enter' && submit()}
		/>

		<div class="grid gap-2">
			<div class="flex items-center justify-between gap-3 text-[12px] text-[var(--text-muted)]">
				<span>{t('rover-vcs-files')}</span>
				<span>{t('rover-chooser-selected', { count: selected.length })}</span>
			</div>
			<div class="grid max-h-[280px] grid-cols-1 overflow-auto [&_.text]:min-w-0 rounded-[14px] bg-[var(--content)] px-3 py-1">
				{#each files as file (file.path)}
					<Checkbox label={file.path} checked={selected.includes(file.path)} onchange={() => toggle(file.path)}>
						<span class="flex min-w-0 items-center gap-2">
							<VcsBadge status={file.status} />
							<span class="min-w-0 truncate">{file.path}</span>
						</span>
					</Checkbox>
				{/each}
			</div>
		</div>

		{#if vcs.error}
			<div class="rounded-[14px] bg-[color-mix(in_oklab,var(--danger)_12%,transparent)] px-3 py-2 text-[12px] text-[var(--danger)]">
				{vcs.error}
			</div>
		{/if}

		{#snippet actions()}
			<button class="button" type="button" disabled={Boolean(vcs.busy)} onclick={close}>{t('rover-cancel')}</button>
			<button class="button primary" type="button" disabled={!canSubmit} onclick={submit}>
				{#if vcs.busy === 'save'}<Spinner />{t('rover-vcs-committing')}{:else}{t('rover-vcs-commit')}{/if}
			</button>
		{/snippet}
	</Dialog>
{/if}
