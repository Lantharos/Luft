<script lang="ts">
	import { files } from '@lantharos/sabine';
	import { t } from '@luft/i18n';
	import { basename, Row, Section, Switch } from '@luft/ui';
	import NameDialog from './NameDialog.svelte';
	import type { Post } from './post.svelte';

	let { post }: { post: Post } = $props();

	let naming = $state(false);

	let values = $derived(post.settings.values);

	async function chooseFolder() {
		const folder = await files.chooseFolder({ title: t('settings-post-choose-folder'), from: post.info?.folder });
		if (folder) await post.settings.set('folder', folder);
	}
</script>

<Section title={t('settings-page-post')}>
	<Row title={t('settings-post-name')} description={post.info?.alias}>
		<button type="button" class="button" onclick={() => (naming = true)}>{t('settings-post-rename')}</button>
	</Row>
	<Row title={t('settings-post-folder')} description={values.folder ? (post.info ? basename(post.info.folder) : undefined) : t('settings-post-folder-default')}>
		{#if values.folder}
			<button type="button" class="button" onclick={() => post.settings.set('folder', '')}>{t('settings-post-folder-downloads')}</button>
		{/if}
		<button type="button" class="button" onclick={() => post.attempt(chooseFolder)}>{t('settings-post-folder-change')}</button>
	</Row>
	<Row title={t('settings-post-copy-text')}>
		<Switch label={t('settings-post-copy-text')} checked={values['copy-text'] ?? true} onchange={(on) => post.settings.set('copy-text', on)} />
	</Row>
	<Row title={t('settings-post-copy-picture')}>
		<Switch label={t('settings-post-copy-picture')} checked={values['copy-picture'] ?? false} onchange={(on) => post.settings.set('copy-picture', on)} />
	</Row>
</Section>

{#if naming}
	<NameDialog name={values.name ?? ''} computer={post.info?.alias ?? ''} onsave={(name) => post.settings.set('name', name)} onclose={() => (naming = false)} />
{/if}
