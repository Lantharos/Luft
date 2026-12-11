import { t } from '@luft/i18n';
import { memoryBytes, weekdayTime } from '@luft/ui';
import type { Machine, State, Step } from '#lib/bindings.js';

const STATES: Record<State, string> = {
	preparing: 'terrarium-state-preparing',
	off: 'terrarium-state-off',
	starting: 'terrarium-state-starting',
	running: 'terrarium-state-running',
	paused: 'terrarium-state-paused',
	saving: 'terrarium-state-saving',
	asleep: 'terrarium-state-asleep',
	stopping: 'terrarium-state-stopping'
};

const STEPS: Record<Step, string> = {
	downloading: 'terrarium-step-downloading',
	installing: 'terrarium-step-installing',
	warming: 'terrarium-step-warming'
};

export function stateLabel(machine: Machine) {
	if (machine.problem) return t('terrarium-state-problem');
	if (machine.state === 'preparing' && machine.preparing) {
		const { step, fraction } = machine.preparing;
		return t(STEPS[step], { percent: fraction === null ? 'none' : Math.round(fraction * 100) });
	}
	return t(STATES[machine.state]);
}

export const gigabytes = (megabytes: number) => memoryBytes(megabytes * 1024 * 1024);

/** What a new snapshot is called: when it was taken. */
export const snapshotName = () => weekdayTime(Math.floor(Date.now() / 1000));
