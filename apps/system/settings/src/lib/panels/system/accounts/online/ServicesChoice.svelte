<script lang="ts">
	import { t } from '@luft/i18n';
	import { Switch } from '@luft/ui';
	import type { Service } from '#lib/bindings.js';

	interface Props {
		offered: Service[];
		chosen: Service[];
		onchange: (services: Service[]) => void;
	}

	let { offered, chosen, onchange }: Props = $props();

	const LABELS: Record<Service, string> = { files: 'settings-accounts-use-files', calendars: 'settings-accounts-use-calendars' };

	function toggle(service: Service, on: boolean) {
		const next = on ? [...chosen, service] : chosen.filter((kept) => kept !== service);
		onchange(offered.filter((kept) => next.includes(kept)));
	}
</script>

<div class="flex flex-col gap-2.5">
	<span class="text-[13px] text-[var(--text-muted)]">{t('settings-accounts-use-for')}</span>
	{#each offered as service (service)}
		<div class="flex items-center justify-between gap-4">
			<span class="text-[14px]">{t(LABELS[service])}</span>
			<Switch label={t(LABELS[service])} checked={chosen.includes(service)} disabled={chosen.length === 1 && chosen.includes(service)} onchange={(on) => toggle(service, on)} />
		</div>
	{/each}
</div>
