import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import { loadInterfaceXML } from '../../../core/runtime/dbusUtils.js';
import { lookup3gppMccMnc, lookupCdmaSid } from './mobileProviders.js';

interface ModemRemote {
  readonly SignalQuality: [number, boolean];
}

interface Modem3gppRemote {
  readonly OperatorName: string | null;
  readonly OperatorCode: string | null;
}

interface ModemCdmaRemote {
  readonly Sid: number | null;
}

const MODEM_MANAGER = 'org.freedesktop.ModemManager1';

const ModemProxy = Gio.DBusProxy.makeProxyWrapper<ModemRemote>(loadInterfaceXML('org.freedesktop.ModemManager1.Modem'));
const Modem3gppProxy = Gio.DBusProxy.makeProxyWrapper<Modem3gppRemote>(loadInterfaceXML('org.freedesktop.ModemManager1.Modem.Modem3gpp'));
const ModemCdmaProxy = Gio.DBusProxy.makeProxyWrapper<ModemCdmaRemote>(loadInterfaceXML('org.freedesktop.ModemManager1.Modem.ModemCdma'));

const whenLoaded = (reload: () => void) => (_proxy: unknown, error: unknown) => {
  if (error) logError(error);
  else reload();
};

async function findProviderForMccMnc(operatorName: string | null, operatorCode: string | null): Promise<string | null> {
  if (operatorName) {
    if (operatorName.length > 6 || operatorName.length < 5) return operatorName;
    if (isNaN(parseInt(operatorName))) return operatorName;
  }

  if (!operatorName && operatorCode) return lookup3gppMccMnc(operatorCode);
  if (operatorName?.length === 6 || operatorName?.length === 5) return lookup3gppMccMnc(operatorName);
  return null;
}

async function findProviderForSid(sid: number | null): Promise<string | null> {
  return sid ? lookupCdmaSid(sid) : null;
}

export const BroadbandModem = GObject.registerClass({
  Properties: {
    'operator-name': GObject.ParamSpec.string('operator-name', null, null, GObject.ParamFlags.READABLE, null),
    'signal-quality': GObject.ParamSpec.int('signal-quality', null, null, GObject.ParamFlags.READABLE, 0, 100, 0),
  },
}, class BroadbandModem extends GObject.Object {
  private operatorNameValue: string | null = null;
  private signalQualityValue = 0;
  private operatorName3gpp: string | null = null;
  private operatorNameCdma: string | null = null;
  private generation3gpp = 0;
  private generationCdma = 0;
  private readonly proxy: ModemRemote & Gio.DBusProxy;
  private readonly proxy3gpp: Modem3gppRemote & Gio.DBusProxy;
  private readonly proxyCdma: ModemCdmaRemote & Gio.DBusProxy;

  constructor(path: string) {
    super();
    this.proxy = ModemProxy(Gio.DBus.system, MODEM_MANAGER, path, whenLoaded(() => this.reloadSignalQuality()));
    this.proxy3gpp = Modem3gppProxy(Gio.DBus.system, MODEM_MANAGER, path, whenLoaded(() => this.reload3gppOperatorName()));
    this.proxyCdma = ModemCdmaProxy(Gio.DBus.system, MODEM_MANAGER, path, whenLoaded(() => this.reloadCdmaOperatorName()));

    this.proxy.connect('g-properties-changed', (_proxy, properties: GLib.Variant) => {
      if (properties.lookup_value('SignalQuality', null)) this.reloadSignalQuality();
    });

    this.proxy3gpp.connect('g-properties-changed', (_proxy, properties: GLib.Variant) => {
      const unpacked = properties.deepUnpack<Record<string, GLib.Variant>>();
      if ('OperatorName' in unpacked || 'OperatorCode' in unpacked) this.reload3gppOperatorName();
    });

    this.proxyCdma.connect('g-properties-changed', (_proxy, properties: GLib.Variant) => {
      const unpacked = properties.deepUnpack<Record<string, GLib.Variant>>();
      if ('Nid' in unpacked || 'Sid' in unpacked) this.reloadCdmaOperatorName();
    });
  }

  get operatorName(): string | null {
    return this.operatorNameValue;
  }

  get signalQuality(): number {
    return this.signalQualityValue;
  }

  private setOperatorName(operatorName: string): void {
    if (this.operatorNameValue === operatorName) return;
    this.operatorNameValue = operatorName;
    this.notify('operator-name');
  }

  private reloadSignalQuality(): void {
    const [quality] = this.proxy.SignalQuality;
    if (this.signalQualityValue === quality) return;
    this.signalQualityValue = quality;
    this.notify('signal-quality');
  }

  private reloadOperatorName(): void {
    this.setOperatorName([this.operatorName3gpp, this.operatorNameCdma].filter(name => name).join(', '));
  }

  private reload3gppOperatorName(): void {
    const version = ++this.generation3gpp;
    void findProviderForMccMnc(this.proxy3gpp.OperatorName, this.proxy3gpp.OperatorCode).then(name => {
      if (version !== this.generation3gpp) return;
      this.operatorName3gpp = name;
      this.reloadOperatorName();
    });
  }

  private reloadCdmaOperatorName(): void {
    const version = ++this.generationCdma;
    void findProviderForSid(this.proxyCdma.Sid).then(name => {
      if (version !== this.generationCdma) return;
      this.operatorNameCdma = name;
      this.reloadOperatorName();
    });
  }
});
export type BroadbandModem = InstanceType<typeof BroadbandModem>;
