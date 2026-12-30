<script lang="ts">
	import { i18n, LANGUAGES, t } from '@luft/i18n';
	import Ruler from '@luft/symbols/icons/ruler';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import ChoiceDialog from './ChoiceDialog.svelte';
	import { FORMATS, formatsName, formatsSample, formatsTag } from '../../../../../../adler/language/formats';

	const locale = useSettings<{ region: string }>('org.gnome.system.locale', ['region']);

	let choosing = $state(false);

	let region = $derived(locale.values.region ?? '');
	let language = $derived(LANGUAGES.find((entry) => entry.tag === i18n.locale) ?? LANGUAGES[0]);
	let choices = $derived([
		{ value: '', label: t('settings-region-formats-language'), detail: formatsSample(language.posix) },
		...FORMATS.map((value) => ({ value, label: formatsName(value, i18n.locale), detail: formatsSample(value) }))
	]);

	async function choose(value: string) {
		locale.set('region', value);
		await i18n.use(language.tag, value ? formatsTag(value) : language.tag);
	}
</script>

<Card title={t('settings-region-formats')} icon={Ruler} span={3} onclick={() => (choosing = true)}>
	<BigValue value={region ? formatsName(region, i18n.locale) : t('settings-region-formats-language')} size="medium" />
	<span class="truncate text-[13px] text-[var(--text-muted)] tabular-nums">
		{region ? t('settings-region-formats-next-sign-in', { sample: formatsSample(region) }) : formatsSample(language.posix)}
	</span>
</Card>

{#if choosing}
	<ChoiceDialog
		title={t('settings-region-formats')}
		search={t('settings-region-formats-search')}
		{choices}
		current={region}
		onchoose={choose}
		onclose={() => (choosing = false)}
	/>
{/if}
