import { CscDecoder } from './csc';
import { FtmsDecoder } from './ftms';
import type { BikeDecoder, BikeSample, Protocol } from './types';

const FTMS = 0x1826;
const INDOOR_BIKE_DATA = 0x2ad2;
const CSC = 0x1816;
const CSC_MEASUREMENT = 0x2a5b;

export type BikeStatus = 'off' | 'connecting' | 'connected' | 'reconnecting';

export interface PacketLogEntry {
  t: number;
  hex: string;
}

interface Handlers {
  onStatus(status: BikeStatus, info: { name: string | null; protocol: Protocol | null }): void;
  onSample(sample: BikeSample): void;
}

export class BikeError extends Error {}

export const bluetoothAvailable = (): boolean =>
  typeof navigator !== 'undefined' && navigator.bluetooth !== undefined;

const CONNECT_TIMEOUT_MS = 15_000;
const RETRY_MS = [500, 1000, 2000, 4000, 8000];

/** One bike at a time. Reconnects by itself until you disconnect. */
export class BikeConnection {
  /** Most recent raw packets, for troubleshooting. */
  readonly packets: PacketLogEntry[] = [];
  private device: BluetoothDevice | null = null;
  private decoder: BikeDecoder | null = null;
  private characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  /** Goes up whenever the current attempt is abandoned, so stale async work can tell. */
  private epoch = 0;

  constructor(private readonly handlers: Handlers) {}

  /** Must be called from a tap. Resolves to false if the rider closes the chooser. */
  async choose(showAll = false): Promise<boolean> {
    if (!bluetoothAvailable()) throw new BikeError('This browser has no Bluetooth support.');
    const optionalServices = [FTMS, CSC];
    let device: BluetoothDevice;
    try {
      device = await navigator.bluetooth.requestDevice(
        showAll
          ? { acceptAllDevices: true, optionalServices }
          : {
              // The name finds bikes that do not announce either service.
              filters: [{ services: [FTMS] }, { services: [CSC] }, { namePrefix: 'JOROTO' }],
              optionalServices,
            },
      );
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotFoundError') {
        // Closing the chooser looks the same as having no Bluetooth, so ask before staying quiet.
        if ((await navigator.bluetooth.getAvailability?.().catch(() => true)) !== false) return false;
        throw new BikeError(
          'brave' in navigator
            ? 'Brave has Bluetooth turned off. Open brave://flags/#brave-web-bluetooth-api, choose Enabled and relaunch, or use Chrome or Edge.'
            : 'Bluetooth is off or missing on this device. Turn it on, then try again.',
        );
      }
      if (e instanceof DOMException && e.name === 'SecurityError') {
        throw new BikeError('Bluetooth is blocked here. Open the app over HTTPS and allow Bluetooth.');
      }
      throw new BikeError('Could not open Bluetooth. Check that it is turned on, then try again.');
    }

    this.disconnect();
    this.device = device;
    this.decoder = null;
    this.packets.length = 0;
    device.addEventListener('gattserverdisconnected', this.onDropped);
    const epoch = this.epoch;
    this.status('connecting');
    try {
      await this.open(epoch);
    } catch (e) {
      if (epoch !== this.epoch) return false;
      this.disconnect();
      if (e instanceof BikeError) throw e;
      throw new BikeError(
        'Could not connect. Pedal to wake the bike, close other apps that use it, then try again.',
      );
    }
    return epoch === this.epoch;
  }

  disconnect(): void {
    this.epoch++;
    const { device } = this;
    this.characteristic?.removeEventListener('characteristicvaluechanged', this.onPacket);
    this.characteristic = null;
    this.device = null;
    if (device) {
      device.removeEventListener('gattserverdisconnected', this.onDropped);
      if (device.gatt?.connected) device.gatt.disconnect();
    }
    this.status('off');
  }

  private async open(epoch: number): Promise<void> {
    const gatt = this.device?.gatt;
    if (!gatt) throw new BikeError('That device cannot be used.');
    const server = await withTimeout(gatt.connect(), CONNECT_TIMEOUT_MS, () => gatt.disconnect());
    const found = await withTimeout(findCharacteristic(server), CONNECT_TIMEOUT_MS, () =>
      gatt.disconnect(),
    );
    if (epoch !== this.epoch) return;
    if (!found) {
      throw new BikeError(
        `${this.device?.name ?? 'That device'} does not share bike data over a standard Bluetooth service.`,
      );
    }

    // Keep the decoder across reconnects: its counters recover the distance in between.
    if (this.decoder?.protocol !== found.protocol) {
      this.decoder = found.protocol === 'ftms' ? new FtmsDecoder() : new CscDecoder();
    }
    this.characteristic?.removeEventListener('characteristicvaluechanged', this.onPacket);
    this.characteristic = found.characteristic;
    this.characteristic.addEventListener('characteristicvaluechanged', this.onPacket);
    await withTimeout(this.characteristic.startNotifications(), CONNECT_TIMEOUT_MS, () =>
      gatt.disconnect(),
    );
    if (epoch === this.epoch) this.status('connected');
  }

  private onDropped = (): void => {
    if (this.device) void this.reconnect(this.epoch);
  };

  /** The attempt that is retrying now. A newer one must not wait for an older one to notice. */
  private retrying: number | null = null;

  private async reconnect(epoch: number): Promise<void> {
    if (this.retrying === epoch) return;
    this.retrying = epoch;
    this.status('reconnecting');
    try {
      for (let i = 0; epoch === this.epoch; i++) {
        await sleep(RETRY_MS[Math.min(i, RETRY_MS.length - 1)]!);
        if (epoch !== this.epoch) return;
        try {
          await this.open(epoch);
          if (this.device?.gatt?.connected) return;
        } catch {
          // Out of range or asleep. Keep trying.
        }
      }
    } finally {
      if (this.retrying === epoch) this.retrying = null;
    }
  }

  private onPacket = (event: Event): void => {
    const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value || !this.decoder) return;
    const now = Date.now();
    this.packets.push({ t: now, hex: toHex(value) });
    if (this.packets.length > 300) this.packets.shift();
    const sample = this.decoder.push(value, now);
    if (sample) this.handlers.onSample(sample);
  };

  private status(status: BikeStatus): void {
    this.handlers.onStatus(status, {
      name: this.device?.name ?? null,
      protocol: this.decoder?.protocol ?? null,
    });
  }
}

async function findCharacteristic(server: BluetoothRemoteGATTServer) {
  // FTMS first: it is the one that includes power.
  for (const [protocol, service, characteristic] of [
    ['ftms', FTMS, INDOOR_BIKE_DATA],
    ['csc', CSC, CSC_MEASUREMENT],
  ] as const) {
    try {
      const s = await server.getPrimaryService(service);
      return { protocol, characteristic: await s.getCharacteristic(characteristic) };
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e;
    }
  }
  return null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function withTimeout<T>(work: Promise<T>, ms: number, onTimeout: () => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => {
      onTimeout();
      reject(new Error('Timed out'));
    }, ms);
    work.then(resolve, reject).finally(() => clearTimeout(id));
  });
}

export function toHex(view: DataView): string {
  let out = '';
  for (let i = 0; i < view.byteLength; i++) out += view.getUint8(i).toString(16).padStart(2, '0');
  return out;
}
