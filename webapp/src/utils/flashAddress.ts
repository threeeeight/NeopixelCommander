/** Offset of the application partition in the default Arduino ESP32 layouts. */
export const APP_FLASH_ADDRESS = 0x10000;

/**
 * Where to write a firmware image.
 * Merged images (bootloader + partition table + app) start at 0x0,
 * plain app images go to the app partition.
 */
export function flashAddressFor(fileName: string, presetAddress?: number): number {
  if (typeof presetAddress === "number") return presetAddress;
  return fileName.toLowerCase().endsWith(".merged.bin") ? 0x0 : APP_FLASH_ADDRESS;
}

const PARTITION_TABLE_OFFSET = 0x8000;
const PARTITION_ENTRY_SIZE = 32;
const PARTITION_TABLE_MAX_ENTRIES = 95;

/** Finds the NVS partition in the partition table embedded in a merged image. */
function findNvsPartition(image: Uint8Array): { offset: number; size: number } | null {
  if (image.length < PARTITION_TABLE_OFFSET + PARTITION_ENTRY_SIZE) return null;
  const view = new DataView(image.buffer, image.byteOffset, image.byteLength);
  for (let i = 0; i < PARTITION_TABLE_MAX_ENTRIES; i++) {
    const entry = PARTITION_TABLE_OFFSET + i * PARTITION_ENTRY_SIZE;
    if (entry + PARTITION_ENTRY_SIZE > image.length) break;
    // Each entry starts with magic 0xAA 0x50; anything else ends the table.
    if (image[entry] !== 0xaa || image[entry + 1] !== 0x50) break;
    const type = image[entry + 2];
    const subtype = image[entry + 3];
    if (type === 0x01 && subtype === 0x02) {
      return {
        offset: view.getUint32(entry + 4, true),
        size: view.getUint32(entry + 8, true),
      };
    }
  }
  return null;
}

/**
 * Splits a firmware image into the pieces to write.
 * A merged image written at 0x0 covers the NVS partition with 0xFF, which
 * erases saved settings (pin, pixel count, WiFi credentials) on every flash.
 * The NVS range is left out so settings survive.
 */
export function flashSegments(
  image: Uint8Array,
  address: number
): { data: Uint8Array; address: number }[] {
  if (address !== 0) return [{ data: image, address }];
  const nvs = findNvsPartition(image);
  if (!nvs || nvs.offset + nvs.size >= image.length) {
    return [{ data: image, address }];
  }
  return [
    { data: image.subarray(0, nvs.offset), address: 0 },
    { data: image.subarray(nvs.offset + nvs.size), address: nvs.offset + nvs.size },
  ];
}

export function formatFlashAddress(address: number): string {
  return `0x${address.toString(16)}`;
}
