import { activationToken } from '@luft/ui';
import { commands } from '#lib/bindings.js';

export const openKeyboards = async (link: string) => commands.openKeyboards({ link, token: await activationToken() });
