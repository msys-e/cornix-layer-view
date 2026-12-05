import type { BoardDef } from '../boards/types';
import { assertAllowed } from './link';

export interface Transport {
  onReport: ((data: Uint8Array) => void) | null;
  write(bytes: Uint8Array): void | Promise<void>;
  dispose(): void;
}

export function isTargetDevice(device: HIDDevice, board: BoardDef): boolean {
  return board.hidFilters.some((f) =>
    device.vendorId === f.vendorId
    && device.productId === f.productId
    && device.collections.some((c) => c.usagePage === f.usagePage && c.usage === f.usage));
}

export class HidTransport implements Transport {
  onReport: ((data: Uint8Array) => void) | null = null;
  private readonly handler: (e: HIDInputReportEvent) => void;

  constructor(private readonly device: HIDDevice) {
    this.handler = (e) => {
      if (this.onReport) this.onReport(new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength));
    };
    device.addEventListener('inputreport', this.handler);
  }

  write(bytes: Uint8Array): Promise<void> {
    assertAllowed(bytes);
    return this.device.sendReport(0, bytes as BufferSource);
  }

  dispose(): void {
    this.device.removeEventListener('inputreport', this.handler);
  }
}
