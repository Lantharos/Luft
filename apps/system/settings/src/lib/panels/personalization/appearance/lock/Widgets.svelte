<script lang="ts">
	import { t } from '@luft/i18n';
	import ArrowLeft from '@luft/symbols/icons/arrow-left';
	import ArrowRight from '@luft/symbols/icons/arrow-right';
	import X from '@luft/symbols/icons/x';
	import Plus from '@luft/symbols/icons/plus';
	import { IconButton } from '@luft/ui';
	import Group from '#lib/components/cards/Group.svelte';
	import { widgets, type Lock, type Widget as Kind } from './lock.svelte';
	import Widget from './Widget.svelte';

	let { lock }: { lock: Lock } = $props();
	let chosen = $derived(lock.value['lock-screen-widgets']);
	const save = (next: Kind[]) => lock.set('lock-screen-widgets', next);

	function shift(index: number, step: number) {
		const next = [...chosen];
		next.splice(index + step, 0, ...next.splice(index, 1));
		void save(next);
	}
</script>

{#if chosen.length}
	<div class="grid grid-cols-4 gap-2">
		{#each chosen as widget, index (index)}
			{@const title = t('settings-lock-' + widget)}
			<div class="flex flex-col items-center gap-1 rounded-[18px] bg-[var(--card)] px-1 pt-3 pb-1.5">
				<span class="max-w-full truncate px-1 text-[13px] font-medium">{title}</span>
				<div class="flex">
					<IconButton icon={ArrowLeft} disabled={!index} label={t('settings-lock-left', { widget: title })} onclick={() => shift(index, -1)} />
					<IconButton icon={ArrowRight} disabled={index === chosen.length - 1} label={t('settings-lock-right', { widget: title })} onclick={() => shift(index, 1)} />
					<IconButton icon={X} label={t('settings-lock-remove', { widget: title })} onclick={() => save(chosen.toSpliced(index, 1))} />
				</div>
			</div>
		{/each}
	</div>
{/if}

{#if chosen.length < 4}
	<Group title={t('settings-lock-add')}>
		<div class="grid grid-cols-2 gap-2">
			{#each widgets as widget (widget)}
				<button type="button" class="flex min-w-0 items-center gap-3 rounded-[18px] bg-[var(--card)] py-2 pr-4 pl-2 hover:bg-[var(--card-hover)]"
					onclick={() => save([...chosen, widget])}>
					<span class="text-[56px]"><Widget {lock} {widget} /></span>
					<span class="flex-1 truncate text-start text-[14px]">{t('settings-lock-' + widget)}</span>
					<Plus size={16} />
				</button>
			{/each}
		</div>
	</Group>
{/if}
