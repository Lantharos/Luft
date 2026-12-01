import type GObject from 'gi://GObject';

import { EventEmitter } from './runtime/signals.js';
import { UnlockDialog } from '../auth/lockScreen/unlockDialog.js';
import { confinement } from '../system/confinement.js';

type ModeName = 'restrictive' | 'greeter' | 'kiosk' | 'peek' | 'setup' | 'unlock-dialog' | 'user';

interface ModeProperties {
  stylesheetName: string;
  themeResourceName: string;
  allowSettings: boolean;
  allowScreencast: boolean;
  hasWorkspaces: boolean;
  hasWindows: boolean;
  hasNotifications: boolean;
  hasWmMenus: boolean;
  isLocked: boolean;
  isGreeter: boolean;
  isKiosk: boolean;
  isPeek: boolean;
  isSetup: boolean;
  isPrimary: boolean;
  unlockDialog: typeof UnlockDialog | null;
  components: string[];
}

interface SessionModeSignals {
  'updated': () => void;
}

const DEFAULT_MODE = 'restrictive';

const USER_SESSION_COMPONENTS = [
  'polkitAgent',
  'autorunManager', 'automountManager', 'networkAgent',
];

const modes: Record<ModeName, Partial<ModeProperties>> = {
  'restrictive': {
    stylesheetName: 'base.css',
    themeResourceName: 'kestrel-theme.gresource',
    allowSettings: false,
    allowScreencast: false,
    hasWorkspaces: false,
    hasWindows: false,
    hasNotifications: false,
    hasWmMenus: false,
    isLocked: false,
    isGreeter: false,
    isKiosk: false,
    isPeek: false,
    isSetup: false,
    isPrimary: false,
    unlockDialog: null,
    components: [],
  },

  'greeter': {
    isGreeter: true,
    isPrimary: true,
  },

  'kiosk': {
    isKiosk: true,
    isPrimary: true,
    hasWindows: true,
    components: ['polkitAgent'],
  },

  'peek': {
    isPeek: true,
    hasWindows: true,
  },

  'setup': {
    isSetup: true,
    isPrimary: true,
    hasWindows: true,
    components: ['networkAgent', 'polkitAgent'],
  },

  'unlock-dialog': {
    isLocked: true,
    unlockDialog: undefined,
    components: ['networkAgent', 'polkitAgent'],
  },

  'user': {
    allowSettings: true,
    allowScreencast: true,
    hasWorkspaces: true,
    hasWindows: true,
    hasWmMenus: true,
    hasNotifications: true,
    isPrimary: true,
    unlockDialog: UnlockDialog,
    components: USER_SESSION_COMPONENTS,
  },
};

function initialMode(): ModeName {
  const mode = global.session_mode as ModeName;
  return mode === 'user' && confinement()?.kind === 'kiosk' ? 'kiosk' : mode;
}

export interface SessionMode extends ModeProperties {}

export class SessionMode extends EventEmitter {
  declare connect: GObject.SignalMethods<this, SessionModeSignals>['connect'];
  declare emit: GObject.SignalMethods<this, SessionModeSignals>['emit'];

  private readonly modeStack: ModeName[];

  constructor() {
    super();

    this.modeStack = [initialMode()];
    this.sync();
  }

  pushMode(mode: ModeName): void {
    console.debug(`sessionMode: Pushing mode ${mode}`);
    this.modeStack.push(mode);
    this.sync();
  }

  popMode(mode: ModeName): void {
    if (this.currentMode !== mode || this.modeStack.length === 1)
      throw new Error('Invalid SessionMode.popMode');

    console.debug(`sessionMode: Popping mode ${mode}`);
    this.modeStack.pop();
    this.sync();
  }

  get currentMode(): ModeName {
    return this.modeStack[this.modeStack.length - 1];
  }

  private sync(): void {
    const params = { ...modes[DEFAULT_MODE], ...modes[this.currentMode] };
    const changed = Object.entries(params).filter(([, value]) => value !== undefined);
    Object.assign(this, Object.fromEntries(changed));

    this.emit('updated');
  }
}
