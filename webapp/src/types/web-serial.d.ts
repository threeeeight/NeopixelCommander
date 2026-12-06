interface SerialPort {
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
  open(options: SerialOptions): Promise<void>;
  close(): Promise<void>;
}

interface SerialOptions {
  baudRate: number;
  dataBits?: 7 | 8;
  stopBits?: 1 | 2;
  parity?: "none" | "even" | "odd";
  bufferSize?: number;
  flowControl?: "none" | "hardware";
}

interface Navigator {
  serial: {
    requestPort: (options?: { filters?: { usbVendorId?: number; usbProductId?: number }[] }) => Promise<SerialPort>;
    getPorts: () => Promise<SerialPort[]>;
  };
}
