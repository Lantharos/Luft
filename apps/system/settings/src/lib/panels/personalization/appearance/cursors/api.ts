import { activationToken } from '@luft/ui';
import { commands } from '#lib/bindings.js';

export const openStorePage = async (id: number) => commands.appearanceCursorOpenPage({ id, token: await activationToken() });
