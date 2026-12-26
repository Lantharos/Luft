<script lang="ts">
	import { onDestroy } from 'svelte';
	import MonitorUp from '@luft/symbols/icons/monitor-up';
	import { t } from '@luft/i18n';
	import { ago, AppIcon, ConfirmDialog, errorText } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import type { Shared, SharedKind } from '#lib/bindings.js';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';

	let { onclose }: { onclose: () => void } = $props();

	const CAN: Record<SharedKind, string> = {
		screen: 'settings-sharing-can-screen',
		control: 'settings-sharing-can-control',
		input: 'settings-sharing-can-input',
		'windows-private': 'settings-sharing-can-windows-private',
		'windows-see': 'settings-sharing-can-windows-see',
		'windows-use': 'settings-sharing-can-windows-use',
		'windows-record': 'settings-sharing-can-windows-record'
	};

	let enabled = $state<boolean | null>(null);
	let busy = $state(false);
	let failure = $state('');

	async function configure(next: boolean) {
		busy = true;
		failure = '';
		try {
			await commands.tandemSetEnabled({ enabled: next });
			enabled = next;
		} catch (error) {
			failure = errorText(error);
		} finally {
			busy = false;
		}
	}

	void commands.tandemEnabled().then((current) => (enabled = current), (error) => (failure = errorText(error)));

	let shared = $state.raw<Shared[] | null>(null);
	let revoking = $state.raw<Shared | null>(null);

	const stop = events.sharingChanged((next) => (shared = next));
	onDestroy(stop);
	onDestroy(events.tandemChanged((next) => (enabled = next)));

	function name(entry: Shared) {
		return entry.app?.name ?? entry.program?.split('/').at(-1) ?? t('settings-sharing-unknown-app');
	}

	function details(entry: Shared) {
		const can = t(CAN[entry.kind]);
		if (entry.active) return `${can} · ${t('settings-sharing-active')}`;
		return entry.since ? `${can} · ${t('settings-sharing-allowed-since', { when: ago(entry.since) })}` : can;
	}

	void commands.sharingList().then((next) => (shared = next));
</script>

<SubPage title={t('settings-sharing')} {onclose}>
	<Dash>
		<ToggleTile
			title={t('settings-tandem')}
			description={failure || t('settings-tandem-description')}
			icon={MonitorUp}
			span={6}
			checked={enabled ?? false}
			disabled={busy || enabled === null}
			onchange={configure}
		/>
	</Dash>
	{#if shared?.length}
		<Group title={t('settings-sharing-apps')}>
			<Dash>
				{#each shared as entry (entry.id)}
					<div class="entry" style:--span={3}>
						<div class="flex items-start gap-3">
							{#if entry.app}
								<AppIcon icon={entry.app.icon} id={entry.app.id} size={40} />
							{:else}
								<span class="flex size-10 items-center justify-center"><MonitorUp size={26} /></span>
							{/if}
							<span class="flex-1"></span>
							{#if entry.active}<span class="live"></span>{/if}
						</div>
						<div class="flex min-w-0 flex-col">
							<span class="truncate text-[15px] font-semibold" title={entry.program ?? undefined}>{name(entry)}</span>
							<span class="truncate text-[13px] text-[var(--text-muted)]">{details(entry)}</span>
						</div>
						<div class="flex">
							<button type="button" class="button" onclick={() => (revoking = entry)}>{t('settings-sharing-revoke')}</button>
						</div>
					</div>
				{/each}
			</Dash>
		</Group>
	{:else if shared}
		<StateHero title={t('settings-sharing')} detail={t('settings-sharing-empty')} icon={MonitorUp} tint="protection" />
	{/if}
</SubPage>

{#if revoking}
	{const entry = $derived(revoking)}
	<ConfirmDialog
		title={t('settings-sharing-revoke-title', { app: name(entry) })}
		description={t(entry.active ? 'settings-sharing-revoke-active' : 'settings-sharing-revoke-description')}
		action={t('settings-sharing-revoke')}
		danger
		run={async () => void (await commands.sharingRevoke({ id: entry.id }))}
		onclose={() => (revoking = null)}
	/>
{/if}

<style>
	.entry {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 14px;
		padding: 16px 18px 17px;
		border-radius: 22px;
		background: var(--card);
	}

	.live {
		width: 9px;
		height: 9px;
		margin: 6px 4px 0 0;
		border-radius: var(--radius-pill);
		background: var(--success);
		box-shadow: 0 0 0 4px color-mix(in oklab, var(--success) 22%, transparent);
	}
</style>
