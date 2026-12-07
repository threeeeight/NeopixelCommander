
#pragma once

#include <WiFi.h>
#include <Preferences.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <ESPmDNS.h>
#include <Adafruit_NeoPixel.h>
#include <ArduinoJson.h>
#include "./helpers.h"

#include "TinyJS.h"
#include "TinyJS_Functions.h"
#include "TinyJS_Extras.h"

#define COMMANDS_PER_LOOP 10
#define DEBUG_LOGGING true

class NeopixelCommander
{
public:
  NeopixelCommander(const String &fallbackSsid, const String &fallbackPassword, uint8_t pin, uint16_t numPixels, uint8_t brightness)
      : _fallbackSsid(fallbackSsid), _fallbackPassword(fallbackPassword), _pin(pin), _numPixels(numPixels), _brightness(brightness),
        _colorOrder("GRB"),
        _server(80), _ws("/ws"), _strip(numPixels, pin, NEO_GRB + NEO_KHZ800),
        _js(new CTinyJS()),
        _connectTimeoutMs(15000), _lastPing(0)
  {
  }

  void setConnectTimeout(uint32_t ms) { _connectTimeoutMs = ms; }

  // Limits the WiFi transmit power, applied every time the WiFi mode changes.
  // Boards like the Lolin S2 Mini can't sustain full power: their access point
  // stays invisible and station connects fail. WIFI_POWER_8_5dBm fixes that.
  // Call before begin(). Without a call the ESP32 default is kept.
  void setWiFiTxPower(wifi_power_t power)
  {
    _txPower = power;
    _txPowerSet = true;
  }

  // mDNS / DHCP name: the board answers at http://<hostname>.local/. Defaults to
  // the fallback access point name in lowercase (e.g. "neopixels-1234").
  void setHostname(const String &hostname) { _hostname = sanitizeHostname(hostname); }
  String getHostname() const { return _hostname; }

  void begin()
  {
    Serial.begin(115200);
    delay(5000);
    if (DEBUG_LOGGING)
    {
      Serial.println("Starting NeopixelCommander");
    }

    loadStripConfigFromPreferences();
    initNeopixels();
    if (_hostname.length() == 0)
      _hostname = sanitizeHostname(_fallbackSsid);
    initWifi();
    loadStoredJsCodeFromPreferences();
    initWebServer();
    initJs();

    IPAddress ip = (WiFi.getMode() & WIFI_AP) ? WiFi.softAPIP() : WiFi.localIP();
    if (DEBUG_LOGGING)
    {
      Serial.printf("Strip config: pin=%u pixels=%u colorOrder=%s\n", _pin, _numPixels, _colorOrder.c_str());
      Serial.printf("WebSocket endpoint: ws://%s/ws\n", ip.toString().c_str());
      Serial.printf("HTTP ping endpoint: http://%s/ping\n", ip.toString().c_str());
      Serial.printf("mDNS name: http://%s.local/\n", _hostname.c_str());
      uint8_t mac[6];
      esp_read_mac(mac, ESP_MAC_WIFI_STA);
      Serial.printf("MAC: %02x:%02x:%02x:%02x:%02x:%02x (device number %u)\n", mac[0], mac[1], mac[2], mac[3],
                    mac[4], mac[5], (unsigned)macToNumber());
#ifdef NEOPIXELCOMMANDER_HAS_WEBAPP
      Serial.printf("Neopixel Blocks web app: http://%s/ or http://%s.local/\n", ip.toString().c_str(), _hostname.c_str());
#endif
    }
  }

  void loop()
  {
    checkSerialCommands();
    _ws.cleanupClients();
    // setCredentials replies first and reconnects here, so the reply still
    // reaches a client connected over WiFi before the network changes.
    if (_wifiReconnectAt != 0 && millis() >= _wifiReconnectAt)
    {
      _wifiReconnectAt = 0;
      Serial.println("Reconnecting with new WiFi credentials...");
      initWifi();
    }
    if (_executeStoredCode && _lastPing == 0 && (millis() > _executeStoredCodeAfterBootInactivityDuration))
    {
      Serial.print("no ping in ");
      Serial.print(_executeStoredCodeAfterBootInactivityDuration / 1000);
      Serial.println("s ... executing stored JS code");
      _executeStoredCode = false;
      if (_storedJsCode.length() > 0)
      {
        runJs(_storedJsCode);
      }
    }

    if (_useFallbackCredentials && _lastPing == 0 && (millis() > _useFallbackCredentialsAfterBootInactivityDuration) &&
        _wifiState == WIFI_STATE_AP_MODE && _apIsFallback)
    {
      // Already serving the fallback access point: restarting it would only
      // drop clients that are still loading the page.
      _useFallbackCredentials = false;
    }
    if (_useFallbackCredentials && _lastPing == 0 && (millis() > _useFallbackCredentialsAfterBootInactivityDuration))
    {
      Serial.print("no ping in "); 
      Serial.print(_useFallbackCredentialsAfterBootInactivityDuration / 1000);
      Serial.println("s ... using fallback credentials");
      initAPMode();
      _useFallbackCredentials = false;
    }

    // Process multiple commands per loop to keep up with incoming rate

    int processed = 0;
    while (queueStart != queueEnd && processed < COMMANDS_PER_LOOP)
    {
      Command cmd = commandQueue[queueStart];
      queueStart = (queueStart + 1) % QUEUE_SIZE;

      // Execute the command
      switch (cmd.type)
      {
      case SET_PIXEL_COLOR:
        _strip.setPixelColor(cmd.index, cmd.r, cmd.g, cmd.b);
        break;
      case SET_COLOR:
        for (uint16_t i = 0; i < _numPixels; ++i)
        {
          _strip.setPixelColor(i, _strip.Color(cmd.r, cmd.g, cmd.b));
        }
        break;
      case CLEAR:
        _strip.clear();
        break;
      case SHOW:
        _strip.show();
        break;
      case SET_BRIGHTNESS:
        _strip.setBrightness(cmd.brightness);
        break;
      }

      // Send acknowledgment AFTER the command is executed
      AsyncWebSocketClient *client = _ws.client(cmd.clientId);
      if (client && client->status() == WS_CONNECTED)
      {
        char ackMsg[64];
        snprintf(ackMsg, sizeof(ackMsg), "{\"status\":\"ok\",\"ack\":%u}", cmd.commandId);
        client->text(ackMsg);
      }

      processed++;
    }
  }

  // --- initWifi() simplified for Strings ---
  bool initWifi()
  {
    Serial.println("Initializing WiFi...");
    Serial.println("Loading saved network credentials...");

    if (!loadNetworkCredentialsFromPreferences())
    {
      Serial.println("No saved credentials, using fallback");
      _ssid = _fallbackSsid;
      _password = _fallbackPassword;
    }
    else
    {
      Serial.println("Loaded saved credentials");
    }

    Serial.printf("SSID: '%s'\n", _ssid.c_str());
    Serial.printf("Password: '%s'\n", _password.c_str());

    Serial.printf("Trying STA connect to '%s'\n", _ssid.c_str());

    WiFi.mode(WIFI_STA);
    applyTxPower();
    WiFi.setHostname(_hostname.c_str());
    WiFi.begin(_ssid.c_str(), _password.c_str());

    uint32_t start = millis();
    bool staConnected = false;

    while (millis() - start < _connectTimeoutMs)
    {
      if (WiFi.status() == WL_CONNECTED)
      {
        staConnected = true;
        break;
      }
      delay(250);
      if (DEBUG_LOGGING)
        Serial.print(".");
    }

    if (staConnected)
    {
      _wifiState = WIFI_STATE_CONNECTED;
      _apIsFallback = false;

      if (DEBUG_LOGGING)
        Serial.printf("\nConnected as STA. IP: %s\n", WiFi.localIP().toString().c_str());
      startMdns();
    }
    else
    {
      if (DEBUG_LOGGING)
        Serial.printf("\nSTA connect to '%s' failed after %u ms. Starting fallback access point.\n",
                      _ssid.c_str(), (unsigned)_connectTimeoutMs);
      // Stop the station from retrying: an access point next to a station that
      // keeps scanning hops channels and is hard to find.
      WiFi.disconnect(true);
      initAPMode();
    }

    return true;
  }

  void initAPMode()
  {
    _wifiState = WIFI_STATE_AP_MODE;

    // Use fallback SSID/password for the AP
    String apSSID = _fallbackSsid;
    String apPassword = _fallbackPassword;

    Serial.printf("Starting Access Point with SSID: '%s'\n", apSSID.c_str());

    if (apPassword.length() >= 8)
    {
      WiFi.mode(WIFI_AP);
      applyTxPower();
      if (!WiFi.softAP(apSSID.c_str(), apPassword.c_str()))
      {
        if (DEBUG_LOGGING)
        {
          Serial.println("softAP() with password failed. Starting open AP.");
        }
        WiFi.softAP(apSSID.c_str());
      }
      else
      {
        if (DEBUG_LOGGING)
        {
          Serial.printf("AP started with WPA2 password\n");
        }
      }
    }
    else
    {
      if (DEBUG_LOGGING)
      {
        Serial.println("Password too short for WPA2 (needs 8+ chars). Starting open AP.");
      }
      WiFi.mode(WIFI_AP);
      applyTxPower();
      WiFi.softAP(apSSID.c_str());
    }

    delay(500);

    if (DEBUG_LOGGING)
    {
      Serial.printf("✓ AP active: '%s'\n", apSSID.c_str());
      Serial.printf("  IP Address: %s\n", WiFi.softAPIP().toString().c_str());
      Serial.printf("  Connect to this network and visit: http://%s\n", WiFi.softAPIP().toString().c_str());
    }
    _apIsFallback = true;
    startMdns();
  }

  void startMdns()
  {
    MDNS.end();
    if (MDNS.begin(_hostname.c_str()))
    {
      MDNS.addService("http", "tcp", 80);
      if (DEBUG_LOGGING)
        Serial.printf("mDNS: http://%s.local/\n", _hostname.c_str());
    }
    else if (DEBUG_LOGGING)
    {
      Serial.println("mDNS start failed");
    }
  }

  // Lowercase letters, digits and '-', at most 32 characters; "neopixel" if empty.
  static String sanitizeHostname(const String &name)
  {
    String out;
    for (size_t i = 0; i < name.length() && out.length() < 32; i++)
    {
      char c = tolower(name[i]);
      if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9'))
        out += c;
      else if ((c == '-' || c == '_' || c == ' ') && out.length() > 0 && !out.endsWith("-"))
        out += '-';
    }
    while (out.endsWith("-"))
      out.remove(out.length() - 1);
    return out.length() > 0 ? out : String("neopixel");
  }

  bool initNeopixels()
  {
    _strip.updateType(colorOrderToNeoType(_colorOrder.c_str()));
    _strip.setPin(_pin);
    _strip.updateLength(_numPixels);
    _strip.setBrightness(_brightness);
    _strip.begin();
    _strip.clear();
    _strip.show();
    return true;
  }

  bool initWebServer()
  {
    _ws.onEvent([this](AsyncWebSocket *server, AsyncWebSocketClient *client,
                       AwsEventType type, void *arg, uint8_t *data, size_t len)
                { this->_onWsEvent(server, client, type, arg, data, len); });

    _server.addHandler(&_ws);

    // Enable CORS for all routes
    DefaultHeaders::Instance().addHeader("Access-Control-Allow-Origin", "*");
    DefaultHeaders::Instance().addHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    DefaultHeaders::Instance().addHeader("Access-Control-Allow-Headers", "Content-Type");

    // Handle OPTIONS requests for CORS preflight
    _server.onNotFound([](AsyncWebServerRequest *request)
                       {
      if (request->method() == HTTP_OPTIONS) {
        request->send(200);
      } else {
        request->send(404);
      } });

    // HTTP Pixel count endpoint (includes pin/colorOrder for one-binary strip config)
    _server.on("/api/pixelCount", HTTP_GET, [this](AsyncWebServerRequest *request)
               {
      char response[128];
      snprintf(response, sizeof(response),
               "{\"status\":\"ok\",\"pixelCount\":%u,\"pin\":%u,\"colorOrder\":\"%s\"}",
               _numPixels, _pin, _colorOrder.c_str());
      request->send(200, "application/json", response); });

    _server.on("/api/stripConfig", HTTP_GET, [this](AsyncWebServerRequest *request)
               {
      char response[128];
      snprintf(response, sizeof(response),
               "{\"status\":\"ok\",\"pin\":%u,\"pixelCount\":%u,\"colorOrder\":\"%s\"}",
               _pin, _numPixels, _colorOrder.c_str());
      request->send(200, "application/json", response); });

    // HTTP Ping endpoint
    _server.on("/ping", HTTP_GET, [this](AsyncWebServerRequest *request)
               { 
                _lastPing = millis();
                stopJs();
                request->send(200, "application/json", "{\"status\":\"ok\",\"message\":\"pong\"}"); });

    _server.on("/ping", HTTP_POST, [this](AsyncWebServerRequest *request)
               { 
                _lastPing = millis();
                stopJs();
                request->send(200, "application/json", "{\"status\":\"ok\",\"message\":\"pong\"}"); });

    _server.on("/api/setColor", HTTP_POST, [this](AsyncWebServerRequest *request)
               {
      if (request->hasParam("r", true) && request->hasParam("g", true) && request->hasParam("b", true))
      {
        int r = request->getParam("r", true)->value().toInt();
        int g = request->getParam("g", true)->value().toInt();
        int b = request->getParam("b", true)->value().toInt();
        this->setColor(r, g, b);
        request->send(200, "application/json", "{\"status\":\"ok\"}");
      }
      else
      {
        request->send(400, "application/json", "{\"status\":\"error\",\"error\":\"missing_params\"}");
      } });

    _server.on("/api/clear", HTTP_POST, [this](AsyncWebServerRequest *request)
               {
      _strip.clear();
      request->send(200, "application/json", "{\"status\":\"ok\"}"); });

    _server.on("/api/clear", HTTP_GET, [this](AsyncWebServerRequest *request)
               {
      _strip.clear();
      request->send(200, "application/json", "{\"status\":\"ok\"}"); });

    _server.on("/api/setBrightness", HTTP_POST, [this](AsyncWebServerRequest *request)
               {
      if (request->hasParam("brightness", true))
      {
        int b = request->getParam("brightness", true)->value().toInt();
        _strip.setBrightness(b);
        request->send(200, "application/json", "{\"status\":\"ok\"}");
      }
      else
      {
        request->send(400, "application/json", "{\"status\":\"error\",\"error\":\"missing_param\"}");
      } });

    _server.on("/api/show", HTTP_POST, [this](AsyncWebServerRequest *request)
               {
      this->show();
      request->send(200, "application/json", "{\"status\":\"ok\"}"); });
    _server.on("/api/show", HTTP_GET, [this](AsyncWebServerRequest *request)
               {
      this->show();
      request->send(200, "application/json", "{\"status\":\"ok\"}"); });

    // HTTP evalJS endpoint - NEW!
    // GET version for easy browser testing
    _server.on("/api/evaljs", HTTP_GET, [this](AsyncWebServerRequest *request)
               {
      if (request->hasParam("code"))
      {
        String jsCode = request->getParam("code")->value();
        if (DEBUG_LOGGING)
          Serial.printf("Received evaljs GET request, code length: %u\n", jsCode.length());

        // bool success = this->evalJS(jsCode);
        // if (success)
        // {
        //   request->send(200, "application/json", "{\"status\":\"ok\"}");
        // }
        // else
        // {
        //   request->send(500, "application/json", "{\"status\":\"error\",\"error\":\"eval_failed\"}");
        // }
      }
      else
      {
        request->send(400, "application/json", "{\"status\":\"error\",\"error\":\"missing_code\"}");
      } });

    // POST version with body handler
    _server.on("/api/evaljs", HTTP_POST, [this](AsyncWebServerRequest *request)
               {
      // Check if code was sent as URL parameter first
      if (request->hasParam("code", true))
      {
        String jsCode = request->getParam("code", true)->value();
        if (DEBUG_LOGGING)
          Serial.printf("Received evaljs POST (param), code length: %u\n", jsCode.length());

        // bool success = this->evalJS(jsCode);
        // if (success)
        // {
        //   request->send(200, "application/json", "{\"status\":\"ok\"}");
        // }
        // else
        // {
        //   request->send(500, "application/json", "{\"status\":\"error\",\"error\":\"eval_failed\"}");
        // }
      }
      else
      {
        // Body will be handled by the body handler below
        request->send(400, "application/json", "{\"status\":\"error\",\"error\":\"no_code_received\"}");
      } }, NULL, [this](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total)
               {
      // Handle raw body data
      if (index + len == total)
      {
        String jsCode = "";
        for (size_t i = 0; i < len; i++)
        {
          jsCode += (char)data[i];
        }

        if (DEBUG_LOGGING){
          Serial.printf("Received evaljs POST (body), code length: %u\n", jsCode.length());
        }

        // bool success = this->evalJS(jsCode);
        // if (success)
        // {
        //   request->send(200, "application/json", "{\"status\":\"ok\"}");
        // }
        // else
        // {
        //   request->send(500, "application/json", "{\"status\":\"error\",\"error\":\"eval_failed\"}");
        // }
      } });

    _server.on("/api/savejs", HTTP_POST, [this](AsyncWebServerRequest *request)
               {
      // Check if code was sent as URL parameter first
      if (request->hasParam("code", true))
      {
        String jsCode = request->getParam("code", true)->value();
        if (DEBUG_LOGGING)
          Serial.printf("Received evaljs POST (param), code length: %u\n", jsCode.length());
        bool success = this->saveJsCodeToPreferences(jsCode);
        if (success)
        {
          request->send(200, "application/json", "{\"status\":\"ok\"}");
        }
        else
        {
          request->send(500, "application/json", "{\"status\":\"error\",\"error\":\"save_failed\"}");
        }
      }
      else
      {
        // Body will be handled by the body handler below
        request->send(400, "application/json", "{\"status\":\"error\",\"error\":\"no_code_received\"}");
      } }, NULL, [this](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total)
               {
      // Handle raw body data
      if (index + len == total)
      {
        String jsCode = "";
        for (size_t i = 0; i < len; i++)
        {
          jsCode += (char)data[i];
        }

        if (DEBUG_LOGGING){
          Serial.printf("Received evaljs POST (body), code length: %u\n", jsCode.length());
        }

        // bool success = this->evalJS(jsCode);
        // if (success)
        // {
        //   request->send(200, "application/json", "{\"status\":\"ok\"}");
        // }
        // else
        // {
        //   request->send(500, "application/json", "{\"status\":\"error\",\"error\":\"eval_failed\"}");
        // }
      } });

    initWebApp();

    _server.begin();
    return true;
  }

  // Serves the NeopixelBlocks web app when the sketch includes
  // <NeopixelCommanderWebApp.h> before this header. The files are stored gzipped
  // in flash and sent as-is with Content-Encoding: gzip. Without that include
  // nothing is registered and the firmware behaves exactly as before.
  void initWebApp()
  {
#ifdef NEOPIXELCOMMANDER_HAS_WEBAPP
    for (size_t i = 0; i < NEOPIXELCOMMANDER_WEBAPP_FILE_COUNT; i++)
    {
      const NeopixelCommanderWebAppFile *file = &NEOPIXELCOMMANDER_WEBAPP_FILES[i];
      auto handler = [file](AsyncWebServerRequest *request)
      {
        AsyncWebServerResponse *response =
            request->beginResponse(200, file->contentType, file->data, file->length);
        response->addHeader("Content-Encoding", "gzip");
        // Hashed asset names never change content; index.html must be revalidated.
        bool hashedAsset = strncmp(file->path, "/assets/", 8) == 0;
        response->addHeader("Cache-Control", hashedAsset ? "public, max-age=31536000, immutable" : "no-cache");
        request->send(response);
      };
      _server.on(file->path, HTTP_GET, handler);
      if (strcmp(file->path, "/index.html") == 0)
      {
        _server.on("/", HTTP_GET, handler);
      }
    }
#endif
  }
  bool stopWebServer()
  {
    _ws.closeAll();
    _ws.cleanupClients();
    _server.reset();
    _server.end();
  }

  static void js_clear(CScriptVar *var, void *userdata)
  {
    NeopixelCommander *self = static_cast<NeopixelCommander *>(userdata);
    if (!self)
      return;
    throwIfJsStopped(self);

    self->_strip.clear();
    // self->_strip.show();   // optional: update LEDs immediately
  }
  static void js_show(CScriptVar *var, void *userdata)
  {
    NeopixelCommander *self = static_cast<NeopixelCommander *>(userdata);
    if (!self)
      return;
    throwIfJsStopped(self);

    self->_strip.show();
    // self->_strip.show();   // optional: update LEDs immediately
  }
  static void js_delay(CScriptVar *var, void *userdata)
  {
    NeopixelCommander *self = static_cast<NeopixelCommander *>(userdata);
    CScriptVar *value = var->getParameter("value");
    if (!value)
      return;
    int ms = value->getInt();
    if (ms < 0)
      ms = 0;
    // Wait in short steps so a connecting client can stop the program
    uint32_t start = millis();
    while (true)
    {
      throwIfJsStopped(self);
      uint32_t elapsed = millis() - start;
      if (elapsed >= (uint32_t)ms)
        break;
      uint32_t step = (uint32_t)ms - elapsed;
      delay(step > JS_DELAY_STEP_MS ? JS_DELAY_STEP_MS : step);
    }
  }
  static void js_setPixelColor(CScriptVar *var, void *userdata)
  {
    NeopixelCommander *self = static_cast<NeopixelCommander *>(userdata);
    if (!self)
    {
      return;
    }
    throwIfJsStopped(self);
    CScriptVar *index = var->getParameter("index");
    CScriptVar *r = var->getParameter("r");
    CScriptVar *g = var->getParameter("g");
    CScriptVar *b = var->getParameter("b");
    if (!index || !r || !g || !b)
      return;
    self->_strip.setPixelColor(index->getInt(), self->_strip.Color(r->getInt(), g->getInt(), b->getInt()));
  }
  static void js_setAllPixelColor(CScriptVar *var, void *userdata)
  {
    NeopixelCommander *self = static_cast<NeopixelCommander *>(userdata);
    if (!self)
    {
      return;
    }
    throwIfJsStopped(self);
    CScriptVar *r = var->getParameter("r");
    CScriptVar *g = var->getParameter("g");
    CScriptVar *b = var->getParameter("b");
    if (!r || !g || !b)
      return;
    for (int i = 0; i < self->_strip.numPixels(); i++)
    {
      self->_strip.setPixelColor(i, self->_strip.Color(r->getInt(), g->getInt(), b->getInt()));
    }
  }

  // Programs run synchronously inside loop(), which blocks command processing.
  // Natives call this so a client connecting (or a serial command) ends the program.
  static void throwIfJsStopped(NeopixelCommander *self)
  {
    if (!self || !self->_jsRunning)
      return;
    if (Serial.available())
      self->_jsStopRequested = true;
    if (self->_jsStopRequested)
      throw new CScriptException(JS_STOPPED_MESSAGE);
  }

  // Ends a running program at its next delay/show/setPixelColor/clear call
  void stopJs()
  {
    if (_jsRunning)
      _jsStopRequested = true;
  }

  bool isJsRunning() const { return _jsRunning; }

  // Runs a program to completion, or until stopJs(). Errors are logged, never thrown:
  // an uncaught TinyJS exception would reset the board.
  void runJs(const String &code)
  {
    _jsStopRequested = false;
    _jsRunning = true;
    try
    {
      _js->execute(code.c_str());
      Serial.println("JS program finished");
    }
    catch (CScriptException *e)
    {
      if (_jsStopRequested)
        Serial.println("JS program stopped by a client");
      else
        Serial.printf("JS program error: %s\n", e->text.c_str());
      delete e;
    }
    _jsRunning = false;
    _jsStopRequested = false;
  }

  static void js_random(CScriptVar *var, void *userdata)
  {
    // Hardware RNG: rand() is unseeded and repeats the same sequence after every boot
    var->getReturnVar()->setDouble(esp_random() / 4294967296.0);
  }

  bool initJs()
  {
    registerFunctions(_js);
    registerTinyJsExtras(_js);
    _js->addNative("function Math.random()", &NeopixelCommander::js_random, this);
    _js->addNative("function clear()", &NeopixelCommander::js_clear, this);
    _js->addNative("function show()", &NeopixelCommander::js_show, this);
    _js->addNative("function setPixelColor(index, r, g, b)", &NeopixelCommander::js_setPixelColor, this);
    _js->addNative("function setAllPixelColor(r, g, b)", &NeopixelCommander::js_setAllPixelColor, this);
    // Name used by Neopixel Blocks' "set all pixels" block
    _js->addNative("function setColor(r, g, b)", &NeopixelCommander::js_setAllPixelColor, this);
    _js->addNative("function delay(value)", &NeopixelCommander::js_delay, this);

    try
    {
      // auto result = _js.evaluate("var i = 0; i++;");
      // _js->execute("clear();");
      // _js->execute("show();");
      // _js->execute("delay(1000);");
      // _js->execute("var i = 0;");
      // _js->execute("for(var i = 0; i < 10; i++) { delay(i); }");
      // auto result = _js->evaluate("i=10;");
      // Serial.println(result.c_str());
      // if (_storedJsCode.length() > 0)
      // {
      //   _js->execute(_storedJsCode.c_str());
      // }
    }
    catch (CScriptException *e)
    {
      printf("ERROR: %s\n", e->text.c_str());
    }
    return true;
  }

  void setColor(uint8_t r, uint8_t g, uint8_t b)
  {
    for (uint16_t i = 0; i < _numPixels; ++i)
      _strip.setPixelColor(i, _strip.Color(r, g, b));
  }

  void setPixelColor(uint16_t n, uint8_t r, uint8_t g, uint8_t b)
  {
    if (n < _numPixels)
    {
      _strip.setPixelColor(n, _strip.Color(r, g, b));
    }
  }

  void clear()
  {
    _strip.clear();
  }

  void show()
  {
    _strip.show();
  }

  void setBrightness(uint8_t brightness)
  {
    _strip.setBrightness(brightness);
  }
  uint16_t getNumPixels()
  {
    return _numPixels;
  }

  void setExecuteStoredCodeAfterBootInactivity(int value)
  {
    _executeStoredCode = true;
    _executeStoredCodeAfterBootInactivityDuration = value;
  }
  void setUseFallbackCredentialsAfterBootInactivity(int value)
  {
    _useFallbackCredentials = true;
    _useFallbackCredentialsAfterBootInactivityDuration = value;
  }

private:
  enum WifiState
  {
    WIFI_STATE_CONNECTED,
    WIFI_STATE_AP_MODE
  };

  WifiState _wifiState = WIFI_STATE_AP_MODE;
  static constexpr uint32_t SERIAL_CLIENT_ID = 0xFFFFFFFF;

  Preferences _preferences;
  static const uint16_t QUEUE_SIZE = 512;

  String _ssid;
  String _password;
  String _fallbackSsid;
  String _fallbackPassword;

  uint8_t _pin;
  uint16_t _numPixels;
  uint8_t _brightness;
  String _colorOrder;

  AsyncWebServer _server;
  AsyncWebSocket _ws;
  Adafruit_NeoPixel _strip;
  CTinyJS *_js;

  uint32_t _connectTimeoutMs;
  String _hostname;
  bool _apIsFallback = false;
  // Set from the network task, read by the program running in loop()
  volatile bool _jsRunning = false;
  volatile bool _jsStopRequested = false;
  static constexpr uint32_t JS_DELAY_STEP_MS = 10;
  static constexpr const char *JS_STOPPED_MESSAGE = "stopped";
  uint32_t _wifiReconnectAt = 0;
  wifi_power_t _txPower = WIFI_POWER_19_5dBm;
  bool _txPowerSet = false;

  void applyTxPower()
  {
    if (_txPowerSet)
    {
      WiFi.setTxPower(_txPower);
    }
  }

  String _storedJsCode;
  bool _executeStoredCode = false;
  int _executeStoredCodeAfterBootInactivityDuration = 60000; // ms
  bool _useFallbackCredentials = false;
  int _useFallbackCredentialsAfterBootInactivityDuration = 30000; // ms
  unsigned long _lastPing;

  Command commandQueue[QUEUE_SIZE];
  uint16_t queueStart = 0;
  uint16_t queueEnd = 0;

  bool saveJsCodeToPreferences(const String &code)
  {
    _preferences.begin("neopixel", false);
    _preferences.putString("js_code", code);
    _preferences.end();
    _storedJsCode = code;
    return true;
  }

  void loadStoredJsCodeFromPreferences()
  {
    _preferences.begin("neopixel", true);
    _storedJsCode = _preferences.getString("js_code", "");
    _preferences.end();

#if (DEBUG_LOGGING)
    if (_storedJsCode.length() > 0)
    {
      Serial.printf("Loaded stored JS code from preferences, length: %u\n", _storedJsCode.length());
      // Serial.println(_storedJsCode.c_str());
    }
    else
    {
      Serial.println("No stored JS code found in preferences.");
    }
#endif
  }

  void clearJsCodeFromPreferences()
  {
    _preferences.begin("neopixel", false);
    _preferences.remove("js_code");
    _preferences.end();
  }

  bool saveNetworkCredentialsToPreferences(const String &ssid, const String &password)
  {
    if (!_preferences.begin("neopixel", false))
    {
      Serial.println("Failed to open preferences!");
      return false;
    }

    size_t ssidWritten = _preferences.putString("wifi_ssid", ssid);
    size_t passWritten = _preferences.putString("wifi_password", password);
    size_t flagWritten = _preferences.putUChar("initialized", 42);

    _preferences.end();

    if (ssidWritten == 0 || (password.length() > 0 && passWritten == 0) || flagWritten == 0)
    {
      Serial.println("Failed to write credentials!");
      return false;
    }

    Serial.println("✓ Network credentials saved!");
    return true;
  }
  bool loadNetworkCredentialsFromPreferences()
  {
    _preferences.begin("neopixel", true);
    uint8_t initialized = _preferences.getUChar("initialized", 0);
    String ssid = _preferences.getString("wifi_ssid", "");
    String password = _preferences.getString("wifi_password", "");
    _preferences.end();

    if (initialized != 42 || ssid.length() == 0)
      return false;

    _ssid = ssid;
    _password = password;
    return true;
  }

  static constexpr uint16_t MAX_PIXELS = 1024;

  static bool isValidColorOrder(const char *order)
  {
    if (!order || !order[0])
      return false;
    return strcasecmp(order, "RGB") == 0 || strcasecmp(order, "RBG") == 0 ||
           strcasecmp(order, "GRB") == 0 || strcasecmp(order, "GBR") == 0 ||
           strcasecmp(order, "BRG") == 0 || strcasecmp(order, "BGR") == 0;
  }

  static String normalizeColorOrder(const char *order)
  {
    String out = order;
    out.toUpperCase();
    return out;
  }

  static neoPixelType colorOrderToNeoType(const char *order)
  {
    if (strcasecmp(order, "RGB") == 0)
      return NEO_RGB + NEO_KHZ800;
    if (strcasecmp(order, "RBG") == 0)
      return NEO_RBG + NEO_KHZ800;
    if (strcasecmp(order, "GBR") == 0)
      return NEO_GBR + NEO_KHZ800;
    if (strcasecmp(order, "BRG") == 0)
      return NEO_BRG + NEO_KHZ800;
    if (strcasecmp(order, "BGR") == 0)
      return NEO_BGR + NEO_KHZ800;
    return NEO_GRB + NEO_KHZ800;
  }

  bool saveStripConfigToPreferences(uint8_t pin, uint16_t numPixels, const String &colorOrder)
  {
    if (!_preferences.begin("neopixel", false))
    {
      Serial.println("Failed to open preferences!");
      return false;
    }

    size_t pinWritten = _preferences.putUChar("neo_pin", pin);
    size_t countWritten = _preferences.putUShort("neo_count", numPixels);
    size_t orderWritten = _preferences.putString("neo_order", colorOrder);
    _preferences.end();

    if (pinWritten == 0 || countWritten == 0 || orderWritten == 0)
    {
      Serial.println("Failed to write strip config!");
      return false;
    }

    Serial.println("✓ Strip config saved!");
    return true;
  }

  void loadStripConfigFromPreferences()
  {
    _preferences.begin("neopixel", true);
    if (_preferences.isKey("neo_pin"))
    {
      _pin = _preferences.getUChar("neo_pin", _pin);
    }
    if (_preferences.isKey("neo_count"))
    {
      uint16_t count = _preferences.getUShort("neo_count", _numPixels);
      if (count > 0 && count <= MAX_PIXELS)
      {
        _numPixels = count;
      }
    }
    if (_preferences.isKey("neo_order"))
    {
      String order = _preferences.getString("neo_order", _colorOrder);
      if (isValidColorOrder(order.c_str()))
      {
        _colorOrder = normalizeColorOrder(order.c_str());
      }
    }
    _preferences.end();
  }

  bool applyStripConfig(uint8_t pin, uint16_t numPixels, const String &colorOrder)
  {
    if (numPixels == 0 || numPixels > MAX_PIXELS || !isValidColorOrder(colorOrder.c_str()))
    {
      return false;
    }

    _pin = pin;
    _numPixels = numPixels;
    _colorOrder = normalizeColorOrder(colorOrder.c_str());
    return initNeopixels();
  }

  bool enqueueCommand(const Command &cmd)
  {
    uint16_t nextEnd = (queueEnd + 1) % QUEUE_SIZE;
    if (nextEnd == queueStart)
    {
      if (DEBUG_LOGGING)
        Serial.printf("WARNING: Command queue full! Dropping command ID %u\n", cmd.commandId);
      return false;
    }
    commandQueue[queueEnd] = cmd;
    queueEnd = nextEnd;
    return true;
  }

  bool evalJS(const String &code)
  {
    return true;
  }
  String getActiveIP() const
  {
    if (_wifiState == WIFI_STATE_AP_MODE)
      return WiFi.softAPIP().toString();
    else
      return WiFi.localIP().toString();
  }

  String getMacAddress() const
  {
    // ESP32 supports per-interface MACs; this returns the active STA MAC,
    // which is normally what clients expect.
    return WiFi.macAddress();
  }

  inline void _onWsEvent(AsyncWebSocket *server, AsyncWebSocketClient *client,
                         AwsEventType type, void *arg, uint8_t *data, size_t len)
  {
    if (type == WS_EVT_CONNECT)
    {
      stopJs();
      if (DEBUG_LOGGING)
        Serial.printf("WebSocket client #%u connected\n", client->id());
    }
    else if (type == WS_EVT_DISCONNECT)
    {
      if (DEBUG_LOGGING)
        Serial.printf("WebSocket client #%u disconnected\n", client->id());
    }
    else if (type == WS_EVT_DATA)
    {
      AwsFrameInfo *info = (AwsFrameInfo *)arg;
      if (info->final && info->opcode == WS_TEXT)
      {
        data[len] = 0;

        // Check for simple "ping" message (not JSON)
        if (strcmp((char *)data, "ping") == 0)
        {
          if (DEBUG_LOGGING)
          {
            Serial.printf("Received WebSocket ping from client #%u\n", client->id());
          }
          _lastPing = millis();
          stopJs();
          client->text("{\"status\":\"ok\",\"message\":\"pong\"}");
          return;
        }

        handleJsonCommand(
            (char *)data,
            client->id(),
            [client](const char *msg)
            {
              client->text(msg);
            });
      }
    }
  }
  void handleJsonCommand(
      const char *json,
      uint32_t clientId,
      std::function<void(const char *reply)> reply)
  {
    StaticJsonDocument<512> doc;
    if (deserializeJson(doc, json) != DeserializationError::Ok)
    {
      reply("{\"status\":\"error\",\"error\":\"bad_json\"}");
      return;
    }

    const char *cmd = doc["cmd"] | "";
    uint32_t id = doc["id"] | 0;

    // Any client command takes over from a running program
    stopJs();

    // ping
    if (strcmp(cmd, "ping") == 0)
    {
      _lastPing = millis();
      reply("{\"status\":\"ok\",\"message\":\"pong\"}");
      return;
    }

    // setCredentials
    if (strcmp(cmd, "setCredentials") == 0)
    {
      String ssid = doc["ssid"] | "";
      String password = doc["password"] | "";

      // An empty password is fine for open networks; WPA2 needs 8-63 characters.
      if (ssid.length() == 0 || ssid.length() > 32 || password.length() > 63 ||
          (password.length() > 0 && password.length() < 8))
      {
        reply("{\"status\":\"error\",\"error\":\"invalid_credentials\"}");
        return;
      }

      _ssid = ssid;
      _password = password;

      if (!saveNetworkCredentialsToPreferences(_ssid, _password))
      {
        reply("{\"status\":\"error\",\"error\":\"save_failed\"}");
        return;
      }

      Serial.println("Updated WiFi credentials. Reconnecting shortly...");
      // No "ack": clients match this reply to their request by its "hostname".
      JsonDocument response;
      response["status"] = "ok";
      response["ssid"] = _ssid;
      response["hostname"] = _hostname;
      String buf;
      serializeJson(response, buf);
      reply(buf.c_str());
      _wifiReconnectAt = millis() + 1000;
      return;
    }

    // getPixelCount / getStripConfig
    if (strcmp(cmd, "getPixelCount") == 0 || strcmp(cmd, "getStripConfig") == 0)
    {
      char buf[128];
      snprintf(buf, sizeof(buf),
               "{\"status\":\"ok\",\"pixelCount\":%u,\"pin\":%u,\"colorOrder\":\"%s\"}",
               _numPixels, _pin, _colorOrder.c_str());
      reply(buf);
      return;
    }

    // setStripConfig — pin, pixel count, color order (Debugger or Neopixel Blocks)
    if (strcmp(cmd, "setStripConfig") == 0)
    {
      if (!doc.containsKey("pin") || !doc.containsKey("pixelCount"))
      {
        reply("{\"status\":\"error\",\"error\":\"missing_strip_config\"}");
        return;
      }

      int pin = doc["pin"] | -1;
      int pixelCount = doc["pixelCount"] | -1;
      String colorOrder = _colorOrder;
      if (doc.containsKey("colorOrder"))
      {
        const char *co = doc["colorOrder"] | "";
        if (!isValidColorOrder(co))
        {
          reply("{\"status\":\"error\",\"error\":\"invalid_color_order\"}");
          return;
        }
        colorOrder = normalizeColorOrder(co);
      }

      if (pin < 0 || pin > 48 || pixelCount < 1 || pixelCount > (int)MAX_PIXELS)
      {
        reply("{\"status\":\"error\",\"error\":\"invalid_strip_config\"}");
        return;
      }

      if (!saveStripConfigToPreferences((uint8_t)pin, (uint16_t)pixelCount, colorOrder))
      {
        reply("{\"status\":\"error\",\"error\":\"save_failed\"}");
        return;
      }

      if (!applyStripConfig((uint8_t)pin, (uint16_t)pixelCount, colorOrder))
      {
        reply("{\"status\":\"error\",\"error\":\"apply_failed\"}");
        return;
      }

      char buf[128];
      snprintf(buf, sizeof(buf),
               "{\"status\":\"ok\",\"pin\":%u,\"pixelCount\":%u,\"colorOrder\":\"%s\"}",
               _pin, _numPixels, _colorOrder.c_str());
      reply(buf);
      return;
    }

    // saveJS
    if (strcmp(cmd, "saveJS") == 0)
    {
      const char *code = doc["code"] | "";
      if (!code[0])
      {
        reply("{\"status\":\"error\",\"error\":\"missing_code\"}");
        return;
      }
      bool ok = saveJsCodeToPreferences(code);
      if (ok)
      {
        char buf[64];
        snprintf(buf, sizeof(buf), "{\"status\":\"ok\",\"ack\":%u}", id);
        reply(buf);
      }
      else
      {
        reply("{\"status\":\"error\",\"error\":\"save_failed\"}");
      }
      return;
    }

    // All remaining commands require id
    if (id == 0)
    {
      reply("{\"status\":\"error\",\"error\":\"missing_id\"}");
      return;
    }

    Command command;
    command.clientId = clientId;
    command.commandId = id;
    bool valid = true;

    if (strcmp(cmd, "setColor") == 0)
    {
      command.type = SET_COLOR;
      command.r = doc["r"] | 0;
      command.g = doc["g"] | 0;
      command.b = doc["b"] | 0;
    }
    else if (strcmp(cmd, "clear") == 0)
    {
      command.type = CLEAR;
    }
    else if (strcmp(cmd, "show") == 0)
    {
      command.type = SHOW;
    }
    else if (strcmp(cmd, "setBrightness") == 0)
    {
      command.type = SET_BRIGHTNESS;
      command.brightness = doc["brightness"] | 255;
    }
    else if (strcmp(cmd, "setPixelColor") == 0)
    {
      command.type = SET_PIXEL_COLOR;
      command.index = doc["index"] | 0;
      command.r = doc["r"] | 0;
      command.g = doc["g"] | 0;
      command.b = doc["b"] | 0;

      if (command.index >= _numPixels)
      {
        char buf[96];
        snprintf(buf, sizeof(buf),
                 "{\"status\":\"error\",\"error\":\"index_out_of_bounds\",\"id\":%u}", id);
        reply(buf);
        return;
      }
    }
    // getCredentials
    else if (strcmp(cmd, "getCredentials") == 0)
    {
      StaticJsonDocument<256> resp;
      resp["status"] = "ok";

      if (_wifiState == WIFI_STATE_AP_MODE)
      {
        // In AP mode the device is advertising the fallback network
        resp["ssid"] = _fallbackSsid;
        resp["password"] = _fallbackPassword;
        resp["wifiMode"] = "ap";
        resp["ip"] = WiFi.softAPIP().toString();
      }
      else
      {
        // In STA mode we report the configured network
        resp["ssid"] = _ssid;
        resp["password"] = _password;
        resp["wifiMode"] = "sta";
        resp["ip"] = WiFi.localIP().toString();
      }
      resp["mac"] = getMacAddress();

      char buf[256];
      serializeJson(resp, buf, sizeof(buf));
      reply(buf);
      return;
    }
    else
    {
      char buf[80];
      snprintf(buf, sizeof(buf), "{\"status\":\"error\",\"error\":\"unknown_cmd\",\"id\":%u}", id);
      reply(buf);
      return;
    }

    if (!enqueueCommand(command))
    {
      char buf[80];
      snprintf(buf, sizeof(buf), "{\"status\":\"error\",\"error\":\"queue_full\",\"id\":%u}", id);
      reply(buf);
    }
  }

  void checkSerialCommands()
  {
    while (Serial.available())
    {
      String line = Serial.readStringUntil('\n');
      line.trim();
      if (!line.length())
        continue;

      handleJsonCommand(
          line.c_str(),
          SERIAL_CLIENT_ID,
          [](const char *msg)
          {
            Serial.println(msg);
          });
    }
  }
};