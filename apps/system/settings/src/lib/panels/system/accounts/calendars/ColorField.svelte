<script lang="ts">
	import { t } from '@luft/i18n';
	import Swatches from '#lib/components/pickers/Swatches.svelte';
	import type { colorChoices } from './calendars';

	interface Props {
		options: ReturnType<typeof colorChoices>;
		value: string;
		onchange: (color: string) => void;
	}

	let { options, value, onchange }: Props = $props();
</script>

<div class="flex flex-col gap-2.5 px-1">
	<span class="text-[13px] text-[var(--text-soft)]">{t('settings-calendars-color')}</span>
	<Swatches label={t('settings-calendars-color')} {options} {value} {onchange} />
</div>
