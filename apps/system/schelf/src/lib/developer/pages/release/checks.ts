import CircleCheck from '@luft/symbols/icons/circle-check';
import CircleX from '@luft/symbols/icons/circle-x';
import TriangleAlert from '@luft/symbols/icons/triangle-alert';
import type { Component } from 'svelte';
import type { CheckResult } from '../../../../../adler/developer/types';

export const CHECK_ICONS: Record<CheckResult['status'], Component> = { passed: CircleCheck, warning: TriangleAlert, failed: CircleX };
