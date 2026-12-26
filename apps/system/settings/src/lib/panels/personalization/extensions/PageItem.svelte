<script lang="ts">
	import { fileUrl } from '@lantharos/sabine';
	import { Row, Segmented, Select, Slider, Switch, TextField } from '@luft/ui';
	import type { Extension, PageItem } from '#lib/bindings.js';
	import RowValue from '#lib/components/RowValue.svelte';
	import { percent } from '#lib/format.js';
	import { app } from '#lib/state/app.svelte.js';
	import { extensions, showing, shown } from './extensions.svelte';
	import ImageChoice from './ImageChoice.svelte';
	import PageGroup from './PageGroup.svelte';
	import SettingRow from './SettingRow.svelte';
	import SpritePreview from './SpritePreview.svelte';
	import TaskbarPlace from './TaskbarPlace.svelte';

	const SEGMENTS = 3;

	let { extension, item }: { extension: Extension; item: PageItem } = $props();

	const act = (control: string, value?: boolean | number | string) => extensions.act(extension, control, value);
	let declared = $derived(item.type === 'setting' ? extension.settings.find((setting) => setting.key === item.key) : undefined);
	let typed = $state('');
	$effect(() => {
		if (item.type === 'entry') typed = item.value;
	});
</script>

{#if item.type === 'setting'}
	{#if declared && shown(extension, declared)}
		<SettingRow {extension} setting={declared} />
	{/if}
{:else if item.type === 'text'}
	<p class="px-2 py-1 text-[13.5px] leading-snug text-[var(--text-soft)]">{item.text}</p>
{:else if item.type === 'row'}
	{const action = $derived(item.action)}
	<Row title={item.title} description={item.description ?? undefined} onclick={action ? () => act(action) : undefined}>
		{#if item.value}<RowValue text={item.value} />{/if}
	</Row>
{:else if item.type === 'switch'}
	{const action = $derived(item.action)}
	<Row title={item.title} description={item.description ?? undefined}>
		<Switch label={item.title} checked={item.checked} onchange={(on) => act(action, on)} />
	</Row>
{:else if item.type === 'choice'}
	{const action = $derived(item.action)}
	{const pictures = $derived(item.options.every((option) => option.image) ? item.options.map((option) => ({ ...option, image: option.image! })) : [])}
	<Row title={item.title} description={item.description ?? undefined}>
		{#if !pictures.length && item.options.length <= SEGMENTS}
			<Segmented label={item.title} options={item.options} value={item.value} onchange={(value) => act(action, value)} />
		{:else if !pictures.length}
			<Select label={item.title} options={item.options} value={item.value} onchange={(value) => act(action, value)} />
		{/if}
		{#snippet below()}
			{#if pictures.length}
				<ImageChoice label={item.title} options={pictures} value={item.value} onchange={(value) => act(action, value)} />
			{/if}
		{/snippet}
	</Row>
{:else if item.type === 'slider'}
	{const action = $derived(item.action)}
	{const span = $derived(item.max - item.min)}
	<Row title={item.title} description={item.description ?? undefined}>
		{#snippet below()}
			<Slider
				label={item.title}
				min={item.min}
				max={item.max}
				step={item.step ?? span / 100}
				value={item.value}
				format={item.unit === 'percent' ? (value: number) => percent((value - item.min) / span) : undefined}
				onchange={(value) => act(action, value)}
			/>
		{/snippet}
	</Row>
{:else if item.type === 'button'}
	{const action = $derived(item.action)}
	<Row title={item.title} description={item.description ?? undefined}>
		<button type="button" class={['button', { danger: item.danger }]} onclick={() => act(action)}>{item.label}</button>
	</Row>
{:else if item.type === 'entry'}
	{const action = $derived(item.action)}
	<Row title={item.title} description={item.description ?? undefined}>
		{#snippet below()}
			<div role="presentation" onfocusout={() => typed !== item.value && act(action, typed)}>
				<TextField
					label={item.title}
					placeholder={item.placeholder ?? undefined}
					bind:value={typed}
					onkeydown={(event) => event.key === 'Enter' && act(action, typed)}
				/>
			</div>
		{/snippet}
	</Row>
{:else if item.type === 'preview'}
	<img class="preview" src={fileUrl(item.image)} alt={item.description} decoding="async" />
{:else if item.type === 'sprite'}
	{const action = $derived(item.action)}
	<div class="sprite-row">
		<SpritePreview image={item.image} cell={item.cell} columns={item.columns} frames={item.frames} rate={item.rate} />
		<Row title={item.title} description={item.description ?? undefined}>
			{#each item.actions as button, number (number)}
				<button type="button" class={['button', { danger: button.danger }]} onclick={() => act(button.action)}>{button.label}</button>
			{/each}
			{#if action && item.checked !== null}
				<Switch label={item.title} checked={item.checked} onchange={(on) => act(action, on)} />
			{/if}
		</Row>
	</div>
{:else if item.type === 'taskbar-place'}
	<TaskbarPlace element={item.element} />
{:else if item.type === 'page'}
	{const key = $derived(item.key)}
	{#if showing(extension, item)}
		<Row title={item.title} onclick={() => (app.section = `${extension.id.toLowerCase()}/${key}`)}>
			{#if item.value}<RowValue text={item.value} />{/if}
		</Row>
	{/if}
{:else if item.type === 'group'}
	{#if showing(extension, item)}
		<PageGroup {extension} group={item} />
	{/if}
{:else if item.type === 'list'}
	{#each item.items as row, index (index)}
		<Row title={row.title} description={row.description ?? undefined}>
			{#each row.actions as action, number (number)}
				<button type="button" class={['button', { danger: action.danger }]} onclick={() => act(action.action)}>{action.label}</button>
			{/each}
		</Row>
	{:else}
		{#if item.empty}<Row title={item.empty} />{/if}
	{/each}
{/if}

<style>
	.sprite-row {
		display: flex;
		align-items: center;
		gap: 4px;
		padding-inline-start: 10px;
	}

	.sprite-row > :global(:last-child) {
		flex: 1;
		min-width: 0;
	}

	.preview {
		display: block;
		width: calc(100% - 12px);
		margin: 6px;
		border-radius: 14px;
		object-fit: cover;
		max-height: 260px;
	}
</style>
