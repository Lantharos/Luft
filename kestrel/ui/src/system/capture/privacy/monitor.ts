import type Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import { getGeoclueAgent } from './location.js';

import { LEVEL_METERS } from '../../../shared/apps/levelMeters.js';
import { ownDictation } from '../../input/dictation/listening.js';
import { windowAccess } from '../peek/access/grants.js';
import { windowCaptures } from '../windows/captures.js';
import { cameraMonitor } from './camera.js';
import { typingActivity } from './typing.js';

export interface PrivacyState {
  camera: boolean;
  microphone: boolean;
  sharing: boolean;
  recording: boolean;
  location: boolean;
  windows: boolean;
  typing: boolean;
}

export class PrivacyMonitor {
  readonly handles = new Set<Meta.RemoteAccessHandle>();
  private readonly camera = cameraMonitor();
  private readonly mixer = Shell.Mixer.get_default();
  private readonly geoclue = getGeoclueAgent();
  private readonly disconnectors: (() => void)[] = [];

  constructor(changed: () => void) {
    this.mixer.set_level_meters(LEVEL_METERS);
    const dictationChanged = () => {
      if (!ownDictation.active && !this.mixer.dictating) ownDictation.process = null;
      this.mixer.set_dictation_process(ownDictation.pid);
      changed();
    };
    const camera = this.camera.connect('notify::cameras-in-use', changed);
    const recording = this.mixer.connect('notify::recording', changed);
    const dictating = this.mixer.connect('notify::dictating', dictationChanged);
    const controller = global.backend.get_remote_access_controller();
    const handleSignals = new Map<Meta.RemoteAccessHandle, number>();
    const handles = controller?.connect('new-handle', (_controller, handle: Meta.RemoteAccessHandle) => {
      this.handles.add(handle);
      const stoppedId = handle.connect('stopped', () => {
        handleSignals.delete(handle);
        this.handles.delete(handle);
        changed();
      });
      handleSignals.set(handle, stoppedId);
      changed();
    });
    this.disconnectors.push(
      windowAccess.watch(changed),
      windowCaptures.watch(changed),
      typingActivity.watch(changed),
      ownDictation.watch(dictationChanged),
      () => this.camera.disconnect(camera),
      () => this.mixer.disconnect(recording),
      () => this.mixer.disconnect(dictating),
      () => { if (handles) controller!.disconnect(handles); },
      () => {
        for (const [handle, id] of handleSignals) handle.disconnect(id);
        handleSignals.clear();
      },
    );
    const location = this.geoclue.connect('notify::in-use', changed);
    this.disconnectors.push(() => this.geoclue.disconnect(location));
  }

  get dictationPid(): number {
    return ownDictation.pid;
  }

  get state(): PrivacyState {
    return {
      camera: this.camera.cameras_in_use,
      microphone: this.mixer.recording,
      sharing: [...this.handles].some(handle => !handle.is_recording) || windowCaptures.active.length > 0,
      recording: [...this.handles].some(handle => handle.is_recording),
      location: this.geoclue.inUse,
      windows: windowAccess.active.length > 0,
      typing: typingActivity.active.length > 0,
    };
  }

  destroy(): void {
    for (const disconnect of this.disconnectors) disconnect();
  }
}
