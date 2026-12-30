<script lang="ts">
	import { i18n, LANGUAGES, t } from '@luft/i18n';
	import Languages from '@luft/symbols/icons/languages';
	import { commands } from '#lib/bindings.js';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import ChoiceDialog from './ChoiceDialog.svelte';
	import { formatsTag } from '../../../../../../adler/language/formats';

	const locale = useSettings<{ region: string }>('org.gnome.system.locale', ['region']);

	let choosing = $state(false);
	let problem = $state('');
	let changed = $state(false);

	let language = $derived(LANGUAGES.find((entry) => entry.tag === i18n.locale) ?? LANGUAGES[0]);
	let managed = $derived(policy.current?.region.language != null);
	let display = $derived(new Intl.DisplayNames(i18n.locale, { type: 'language' }));
	let choices = $derived(LANGUAGES.map((entry) => ({ value: entry.posix, label: entry.name, detail: display.of(entry.tag) })));

	async function choose(posix: string) {
		const chosen = LANGUAGES.find((entry) => entry.posix === posix)!;
		const region = locale.values.region ?? '';
		problem = '';
		try {
			await commands.regionSetLanguage({ language: posix });
			await i18n.use(chosen.tag, region ? formatsTag(region) : chosen.tag);
			changed = true;
		} catch (error) {
			problem = String(error);
		}
	}
</script>

<Card title={t('settings-region-language')} icon={Languages} span={3} onclick={managed ? undefined : () => (choosing = true)}>
	<BigValue value={language.name} size="medium" />
	<span class={['line-clamp-2 text-[13px]', problem ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]']}>
		{problem || (changed ? t('settings-region-language-next-sign-in') : t('settings-region-language-description'))}
	</span>
</Card>

{#if choosing}
	<ChoiceDialog
		title={t('settings-region-language')}
		search={t('settings-region-language-search')}
		{choices}
		current={language.posix}
		onchoose={choose}
		onclose={() => (choosing = false)}
	/>
{/if}
