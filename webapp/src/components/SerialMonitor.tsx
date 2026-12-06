import {
  Box,
  Button,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  UsbOff as UsbOffIcon,
  Usb as UsbIcon,
  Send,
} from "@mui/icons-material";
import { useTranslation } from "react-i18next";
import { useSerialStore } from "../stores/serial";
import Console from "./SerialConsole";
import { useState } from "react";

const COLOR_ORDERS = ["GRB", "RGB", "RBG", "GBR", "BRG", "BGR"] as const;

export default function SerialMonitor() {
  const { isConnected, connect, disconnect, send } = useSerialStore();

  const { t } = useTranslation();
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("2");
  const [pixelCount, setPixelCount] = useState("64");
  const [colorOrder, setColorOrder] = useState<string>("GRB");

  const handleSendCredentials = async () => {
    if (!ssid.trim() && !password.trim()) return;
    const payload = {
      cmd: "setCredentials",
      id: 1,
      ssid: ssid,
      password: password,
    };

    await send(JSON.stringify(payload));
    setSsid("");
    setPassword("");
  };
  const handleGetWifiStatus = async () => {
    const payload = {
      cmd: "getCredentials",
      id: 1,
    };
    await send(JSON.stringify(payload));
  };
  const handlePing = async () => {
    const payload = {
      cmd: "ping",
      id: 1,
    };
    await send(JSON.stringify(payload));
  };
  const handleGetStripConfig = async () => {
    await send(JSON.stringify({ cmd: "getStripConfig", id: 1 }));
  };
  const handleSendStripConfig = async () => {
    const pinNum = Number(pin);
    const countNum = Number(pixelCount);
    if (
      !Number.isInteger(pinNum) ||
      pinNum < 0 ||
      pinNum > 48 ||
      !Number.isInteger(countNum) ||
      countNum < 1 ||
      countNum > 1024 ||
      !COLOR_ORDERS.includes(colorOrder as (typeof COLOR_ORDERS)[number])
    ) {
      return;
    }
    await send(
      JSON.stringify({
        cmd: "setStripConfig",
        id: 1,
        pin: pinNum,
        pixelCount: countNum,
        colorOrder,
      }),
    );
  };

  const stripConfigValid =
    Number.isInteger(Number(pin)) &&
    Number(pin) >= 0 &&
    Number(pin) <= 48 &&
    Number.isInteger(Number(pixelCount)) &&
    Number(pixelCount) >= 1 &&
    Number(pixelCount) <= 1024 &&
    COLOR_ORDERS.includes(colorOrder as (typeof COLOR_ORDERS)[number]);

  return (
    <Box sx={{ p: 1 }}>
      <Stack spacing={2}>
        <Box sx={{ display: "flex", gap: 1 }}>
          {!isConnected ? (
            <Button
              variant="contained"
              onClick={connect}
              startIcon={<UsbIcon />}
            >
              {t("connect")}
            </Button>
          ) : (
            <Button
              variant="contained"
              color="error"
              onClick={disconnect}
              startIcon={<UsbOffIcon />}
            >
              {t("disconnect")}
            </Button>
          )}

          <Box flex={1} />
        </Box>

        <Console canSend={isConnected} height={400} />
        {isConnected && (
          <Box display={"flex"} flexDirection="column" gap={1}>
            <Box display={"flex"} gap={1}>
              <Button
                onClick={handleGetWifiStatus}
                variant="outlined"
                color="primary"
              >
                {t("get_wifi_status")}
              </Button>
              <Button
                onClick={handleGetStripConfig}
                variant="outlined"
                color="primary"
              >
                Get strip config
              </Button>
              <Button
                onClick={handlePing}
                variant="outlined"
                color="primary"
              >
                {t("ping")}
              </Button>
            </Box>
            <Box display={"flex"} alignItems="center" gap={1}>
              <Typography variant="subtitle1" sx={{ minWidth: 160 }}>
                set strip config
              </Typography>
              <TextField
                label="NeoPixel pin"
                variant="outlined"
                size="small"
                type="number"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                inputProps={{ min: 0, max: 48 }}
                sx={{ width: 140 }}
              />
              <TextField
                label="Pixel count"
                variant="outlined"
                size="small"
                type="number"
                value={pixelCount}
                onChange={(e) => setPixelCount(e.target.value)}
                inputProps={{ min: 1, max: 1024 }}
                sx={{ width: 140 }}
              />
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel id="color-order-label">Color order</InputLabel>
                <Select
                  labelId="color-order-label"
                  label="Color order"
                  value={colorOrder}
                  onChange={(e) => setColorOrder(e.target.value)}
                >
                  {COLOR_ORDERS.map((order) => (
                    <MenuItem key={order} value={order}>
                      {order}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <IconButton
                onClick={handleSendStripConfig}
                disabled={!stripConfigValid}
                color="primary"
              >
                <Send />
              </IconButton>
            </Box>
            <Box display={"flex"} alignItems="center" gap={1}>
              <Typography variant="subtitle1" sx={{ minWidth: 160 }}>
                set wifi credentials
              </Typography>
              <TextField
                label="WiFi SSID"
                variant="outlined"
                size="small"
                value={ssid}
                onChange={(e) => setSsid(e.target.value)}
                fullWidth
              />
              <TextField
                label="WiFi Password"
                variant="outlined"
                size="small"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                fullWidth
              />
              <IconButton
                onClick={handleSendCredentials}
                disabled={!ssid.trim() && !password.trim()}
                color="primary"
              >
                <Send />
              </IconButton>
            </Box>
          </Box>
        )}
      </Stack>
    </Box>
  );
}
