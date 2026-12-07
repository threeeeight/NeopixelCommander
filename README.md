# NeopixelCommander

Control NeoPixel (WS2812) LED strips on an ESP32 over WiFi or USB serial.

NeopixelCommander turns an ESP32 into a small LED controller:
- send JSON commands over WebSocket, HTTP or serial;
- upload short JavaScript programs that keep running without a computer;
- optionally, serve the [Neopixel Blocks](https://github.com/threeeeight/NeopixelBlocks) visual editor straight from the board.

**Web tools:** [threeeeight.github.io/NeopixelCommander](https://threeeeight.github.io/NeopixelCommander/): firmware uploader, serial debugger and API reference.

## Features

- **Three ways to send commands:** WebSocket (`ws://<device>/ws`), HTTP (`/api/...`) and USB serial, all using the same JSON commands.
- **One firmware for every strip.** Pin, pixel count and color order are set at runtime and saved on the board.
- **WiFi setup without reflashing.** The board starts its own access point and can be switched to your network with one command. It is reachable as `http://neopixels-<nr>.local/` (mDNS).
- **Stand-alone programs.** Save a JavaScript program on the board. It runs automatically when no app connects after boot.
- **Built-in editor (optional).** The `NeopixelBlocks` example embeds Neopixel Blocks, so a phone or laptop browser is all you need.

## Supported boards

| Board | Notes |
| --- | --- |
| LOLIN S2 Mini (ESP32-S2) | Main target. Bootloader mode: hold **0**, tap **RST**, release **0**. |
| ESP32-S3 Dev Module | Enable **USB CDC On Boot**. |

Other ESP32 boards should work but are not tested.

## Getting started

### Option 1: web firmware uploader (no install)

1. Open the [firmware uploader](https://threeeeight.github.io/NeopixelCommander/#/uploader) in Chrome or Edge. It needs Web Serial.
2. Pick the firmware for your board:
   - **NeoPixel Commander:** commands over WebSocket, HTTP and serial.
   - **NeoPixel Commander + Neopixel Blocks:** also serves the editor from the board. This is a full flash image: it replaces the partition table and erases saved settings.
3. Follow the steps on the page. On the S2 Mini, enter bootloader mode first and press **RST** after flashing.

### Option 2: Arduino IDE

1. Install the **esp32** board package by Espressif with the Boards Manager (tested with 3.3.x).
2. Install this library and its dependencies with the Library Manager:
   - NeopixelCommander
   - ESP Async WebServer (ESP32Async)
   - Async TCP (ESP32Async)
   - Adafruit NeoPixel
   - ArduinoJson (7.x)
3. Open **File → Examples → NeopixelCommander → Basic** (or **NeopixelBlocks**, see [below](#serving-neopixel-blocks-from-the-board)).
4. Select your board and port.
5. Set the partition scheme to Huge APP (see [Partition scheme](#partition-scheme)), then upload.

### Partition scheme

Both examples need a bigger app partition than the default 1.25 MB. With esp32 core 4.x even Basic no longer fits. The library uses neither OTA updates nor SPIFFS, so nothing is lost:

- **Arduino IDE:** Tools → Partition Scheme → **Huge APP (3MB No OTA/1MB SPIFFS)**
- **arduino-cli:** `--fqbn esp32:esp32:lolin_s2_mini:PartitionScheme=huge_app`

### First connection

After booting, the board opens its own WiFi access point:

| | |
| --- | --- |
| Network | `neopixels-<nr>` |
| Password | `password-<nr>` |
| Address | `http://192.168.4.1/` or `http://neopixels-<nr>.local/` |

`<nr>` comes from the board's MAC address. It stays the same across reboots and differs between boards. The serial log (115200 baud) prints it at boot.

Then:

1. Set up your strip with `setStripConfig` (pin, pixel count, color order). In Neopixel Blocks this is under Settings → Device.
2. Optionally move the board to your WiFi with `setCredentials`. In Neopixel Blocks this is under Settings → Connection.

## Serving Neopixel Blocks from the board

The `NeopixelBlocks` example compiles the Neopixel Blocks editor (about 420 KB gzipped) into the firmware. Open the board's address in a browser and the editor connects to it automatically. No app install and no WebSocket setup are needed.

The firmware is about 1.7 MB and uses the same Huge APP [partition scheme](#partition-scheme) as Basic.

The editor bundle is in `src/NeopixelCommanderWebApp.h`. It is generated from the Neopixel Blocks repository:

```sh
cd NeopixelBlocks/app
NEOPIXELCOMMANDER_DIR=/path/to/NeopixelCommander npm run export:esp
```

Sketches that don't include `NeopixelCommanderWebApp.h` are not affected and stay small.

## WiFi

On boot, the board joins the network saved with `setCredentials`. It starts its fallback access point (`neopixels-<nr>`) instead when:
- no network is saved, or
- it can't connect within 15 s.

`setCredentials` works like this:
- The board replies first and reconnects about a second later, so the reply still reaches clients on the old network.
- The reply contains the board's `hostname`. After the switch, open `http://<hostname>.local/`.
- Open networks work: send an empty password.
- If joining the new network fails, the board falls back to its own access point.

The LOLIN S2 Mini can't sustain full transmit power: at full power its access point stays invisible and connections fail. The examples call `setWiFiTxPower(WIFI_POWER_8_5dBm)`, which still covers a room.

## Protocol

All three transports accept the same JSON objects: one per message, or one per line over serial. Add an `id` to match replies to requests.

```json
{"cmd":"setPixelColor","index":2,"r":255,"g":0,"b":0,"id":1}
{"cmd":"show","id":2}
```

Pixel commands are queued and run in `loop()`. Once a command has run, WebSocket clients get `{"status":"ok","ack":<id>}`.

### Commands

| Command | Fields | Reply / effect |
| --- | --- | --- |
| `ping` | | `{"status":"ok","message":"pong"}` |
| `setPixelColor` | `index`, `r`, `g`, `b` | Sets one pixel, shown on the next `show` |
| `setColor` | `r`, `g`, `b` | Sets all pixels |
| `clear` | | Turns all pixels off |
| `show` | | Sends the pixel data to the strip |
| `setBrightness` | `brightness` (0–255) | Global brightness |
| `getStripConfig` / `getPixelCount` | | `{"status":"ok","pixelCount":64,"pin":2,"colorOrder":"GRB"}` |
| `setStripConfig` | `pin` (0–48), `pixelCount` (1–1024), `colorOrder` (`RGB`, `RBG`, `GRB`, `GBR`, `BRG`, `BGR`) | Saved and applied right away |
| `getCredentials` | | Current WiFi mode (`ap`/`sta`), SSID, password, IP and MAC |
| `setCredentials` | `ssid` (1–32 characters), `password` (empty or 8–63 characters) | `{"status":"ok","ssid":"…","hostname":"neopixels-755"}`, then reconnects |
| `saveJS` | `code` | Saves a JavaScript program (see [below](#javascript-programs)) |

Errors look like `{"status":"error","error":"invalid_strip_config"}`.

### HTTP endpoints

| Method | Path | Parameters |
| --- | --- | --- |
| GET, POST | `/ping` | |
| POST | `/api/setColor` | `r`, `g`, `b` (form fields) |
| POST | `/api/setBrightness` | `brightness` |
| GET, POST | `/api/clear` | |
| GET, POST | `/api/show` | |
| GET | `/api/pixelCount` | |
| GET | `/api/stripConfig` | |
| GET, POST | `/api/evaljs` | `code`: runs JavaScript once |
| POST | `/api/savejs` | `code`: saves JavaScript to run at boot |

```sh
curl -X POST -d "r=255&g=0&b=0" http://neopixels-755.local/api/setColor
curl -X POST http://neopixels-755.local/api/show
```

The [API page](https://threeeeight.github.io/NeopixelCommander/#/api) has the full reference with request and response examples.

## JavaScript programs

The board runs a small JavaScript interpreter, [TinyJS](https://github.com/gfwilliams/tiny-js), with these functions:

```js
clear();
setPixelColor(index, r, g, b);
setAllPixelColor(r, g, b);
show();
delay(ms);
```

- `/api/evaljs` runs code once.
- `saveJS` (or `/api/savejs`) stores code on the board. If no client pings within the timeout after boot, the stored program runs, so the LEDs work without a computer. Set the timeout with `setExecuteStoredCodeAfterBootInactivity`; the examples use 120 s.

When Neopixel Blocks uploads a program to the board, it generates code that TinyJS can run.

TinyJS supports only part of JavaScript:
- no `async`/`await`;
- no `typeof`;
- loops stop after 8192 iterations.

## Library API

```cpp
#include <NeopixelCommander.h>

NeopixelCommander *commander;

void setup() {
  // Fallback access point credentials, default pin, pixel count and brightness.
  // Pin and pixel count saved via setStripConfig take precedence.
  commander = new NeopixelCommander("neopixels-123", "password-123", 2, 64, 127);
  commander->setWiFiTxPower(WIFI_POWER_8_5dBm);
  commander->begin();
}

void loop() {
  commander->loop();
}
```

| Method | Description |
| --- | --- |
| `begin()` | Loads saved settings, then starts WiFi, the web server, the WebSocket and mDNS |
| `loop()` | Runs queued commands and reads serial input. Call it on every loop. |
| `setConnectTimeout(ms)` | How long to try the saved network before falling back (default 15000) |
| `setWiFiTxPower(power)` | WiFi transmit power, applied every time the WiFi mode changes |
| `setHostname(name)` / `getHostname()` | mDNS name (default: the fallback SSID in lowercase) |
| `setUseFallbackCredentialsAfterBootInactivity(ms)` | Switches to the fallback access point if no client pings within `ms` after boot |
| `setExecuteStoredCodeAfterBootInactivity(ms)` | Runs the saved JavaScript program if no client pings within `ms` after boot |
| `setPixelColor(n, r, g, b)`, `setColor(r, g, b)`, `clear()`, `show()`, `setBrightness(b)`, `getNumPixels()` | Direct strip control |

`macToNumber()` (from `helpers.h`) returns a number derived from the MAC address. The examples use it to build the access point name and password.

## Examples

- **Basic:** commands over WebSocket, HTTP and serial. The fallback access point is named after the MAC address.
- **NeopixelBlocks:** Basic plus the embedded Neopixel Blocks editor.

Both need the Huge APP partition scheme.

## Development

The web tools (uploader, debugger, API reference) are in `webapp/`, built with React and Vite:

```sh
cd webapp
npm ci
npm run dev     # local development
npm run lint
npm run build
```

On every push to `main`, GitHub Actions compiles all examples for the S2 Mini and the S3. It then deploys the web tools, including the new firmware, to GitHub Pages. Pushing a tag creates a release with the binaries.

## License

[MIT](LICENSE) © Thomas Geissl
