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

export function formatFlashAddress(address: number): string {
  return `0x${address.toString(16)}`;
}
