<script lang="ts">
	import { t } from '@luft/i18n';
	import Folder from '@luft/symbols/icons/folder';
	import Image from '@luft/symbols/icons/image';
	import Monitor from '@luft/symbols/icons/monitor';
	import { errorText, Row, Section, Segmented } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import Glass from './Glass.svelte';
	import { materials, type Lock } from './lock.svelte';

	let { lock }: { lock: Lock } = $props();
	let settings = $derived(lock.value);
	let selected = $derived(settings['lock-screen-picture']);
	let options = $derived(materials.map(value => ({
		value,
		label: t((['luca', 'maris', 'rina'].includes(value) ? 'settings-appearance-glass-' : 'settings-lock-') + value)
	})));
	let problem = $state('');

	async function choose(kind: 'picture' | 'folder' | 'desktop') {
		problem = '';
		try {
			const chosen = kind === 'desktop' ? { uri: '', shown: '' } : await commands.appearanceChoosePicture({ kind });
			if (!chosen) return;
			await lock.set('lock-screen-picture-shown', chosen.shown);
			await lock.set('lock-screen-picture', chosen.uri);
		} catch (error) {
			problem = errorText(error);
		}
	}
</script>

<div class="grid grid-cols-3 gap-2">
	<button type="button" class="button" class:primary={!selected} onclick={() => choose('desktop')}>
		<Monitor size={16} />{t('settings-lock-wallpaper')}
	</button>
	<button type="button" class="button" class:primary={!!selected && !selected.endsWith('/')} onclick={() => choose('picture')}>
		<Image size={16} />{t('settings-lock-photo')}
	</button>
	<button type="button" class="button" class:primary={selected.endsWith('/')} onclick={() => choose('folder')}>
		<Folder size={16} />{t('settings-lock-folder')}
	</button>
</div>
{#if problem}<p class="text-[13px] text-[var(--danger)]">{problem}</p>{/if}

<OptionTiles large title={t('settings-lock-material')} {options} value={settings['lock-screen-material']} onchange={(material) => lock.set('lock-screen-material', material)}>
	{#snippet visual(option)}
		<span class="relative block w-full overflow-hidden rounded-[10px]" style="height: 46px">
			<Glass picture={lock.picture} dark={lock.dark} material={option.value} />
		</span>
	{/snippet}
</OptionTiles>

{#if settings['lock-screen-material'] !== 'clear'}
	<Section>
		<Row title={t('settings-lock-transition')}>
			<Segmented label={t('settings-lock-transition')} options={[
				{ value: 'fade', label: t('settings-lock-fade') },
				{ value: 'slide', label: t('settings-lock-slide') }
			]} value={settings['lock-screen-transition']} onchange={(mode) => lock.set('lock-screen-transition', mode)} />
		</Row>
	</Section>
{/if}
