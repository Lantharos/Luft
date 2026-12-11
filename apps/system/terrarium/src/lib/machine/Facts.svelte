<script lang="ts">
	import { t } from '@luft/i18n';
	import { bytes } from '@luft/ui';
	import Cpu from '@luft/symbols/icons/cpu';
	import HardDrive from '@luft/symbols/icons/hard-drive';
	import MemoryStick from '@luft/symbols/icons/memory-stick';
	import type { Machine } from '#lib/bindings.js';
	import { gigabytes } from '#lib/format.js';

	interface Props {
		machine: Machine;
	}

	let { machine }: Props = $props();
</script>

<ul class="facts">
	<li><Cpu size={15} />{t('terrarium-cores', { count: machine.cpus })}</li>
	<li><MemoryStick size={15} />{gigabytes(machine.memoryMb)}</li>
	<li><HardDrive size={15} />{t('terrarium-disk', { used: bytes(machine.disk.used), size: bytes(machine.disk.size) })}</li>
</ul>

<style>
	.facts {
		display: flex;
		gap: 18px;
		color: var(--text-muted);
		font-size: 13px;
	}

	.facts li {
		display: flex;
		align-items: center;
		gap: 7px;
		white-space: nowrap;
	}
</style>
