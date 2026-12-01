import type {Publish} from '../bus.js';

const KIOSK = `<node><interface name="com.lantharos.Kiosk1">
  <method name="Authorize"/>
  <method name="Leave"/>
  <method name="Unlock"/>
  <method name="Lock"/>
  <method name="Restart"/>
</interface></node>`;

export const KIOSK_NAME = 'com.lantharos.Kiosk1';

export function publishKiosk(publish: Publish, calls: string[]) {
  const record = (method: string) => () => {
    calls.push(`Kiosk1.${method}`);
  };
  publish(KIOSK, Object.fromEntries(['Authorize', 'Leave', 'Unlock', 'Lock', 'Restart'].map(method => [method, record(method)])),
    '/com/lantharos/Kiosk1');
}
