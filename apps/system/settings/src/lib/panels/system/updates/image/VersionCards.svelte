<script lang="ts">
	import Microchip from '@luft/symbols/icons/microchip';
	import RotateCcw from '@luft/symbols/icons/rotate-ccw';
	import { t } from '@luft/i18n';
	import { bytes } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Activity, ImageOverview, Offer, Variant } from '#lib/bindings.js';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import { versionLabel } from '../../version';
	import { building } from '../activity';
	import Progress from './Progress.svelte';

	interface Props {
		overview: ImageOverview;
		activity: Activity;
		attempt: (action: () => Promise<unknown>) => void;
	}

	let { overview, activity, attempt }: Props = $props();

	const TITLES: Record<Variant, string> = { nvidia: 'settings-updates-variant-nvidia', standard: 'settings-updates-variant-standard' };
	const REASONS: Record<Variant, string> = { nvidia: 'settings-updates-variant-nvidia-reason', standard: 'settings-updates-variant-standard-reason' };

	const busy = $derived(activity.running !== null);

	const describe = (offer: Offer) => [t(REASONS[offer.to]), offer.size ? t('settings-updates-download-size', { size: bytes(offer.size) }) : null].filter(Boolean).join(' · ');
</script>

{#if overview.previous && !overview.returning && !overview.switching}
	{const previous = $derived(overview.previous)}
	<Card title={t('settings-updates-go-back-title')} icon={RotateCcw} span={3}>
		{#if previous.version}
			<BigValue value={versionLabel(previous.version)} size="medium" />
		{/if}
		<span class="text-[13px] leading-snug text-[var(--text-muted)]">{t('settings-updates-previous-unversioned')}</span>
		<div class="mt-auto flex pt-1">
			<button type="button" class="button" disabled={busy} onclick={() => attempt(commands.updatesRollback)}>{t('settings-updates-go-back')}</button>
		</div>
	</Card>
{/if}

{#if overview.offer && !overview.returning && !overview.switching}
	{const offer = $derived(overview.offer)}
	<Card title={t(TITLES[offer.to])} icon={Microchip} span={3}>
		<span class="text-[13px] leading-snug text-[var(--text-muted)]">{describe(offer)}</span>
		{#if activity.running === 'switch'}
			<Progress {activity} />
		{/if}
		<div class="mt-auto flex pt-1">
			{#if activity.running === 'switch'}
				{#if !building(activity)}
					<button type="button" class="button" onclick={() => attempt(commands.updatesCancel)}>{t('settings-updates-stop')}</button>
				{/if}
			{:else}
				<button type="button" class="button" disabled={busy} onclick={() => attempt(() => commands.updatesSwitch({ variant: offer.to }))}>{t('settings-updates-switch')}</button>
			{/if}
		</div>
	</Card>
{/if}
