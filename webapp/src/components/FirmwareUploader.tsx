import React, { useState, useEffect, useRef } from "react";
import {
  Typography,
  Button,
  Box,
  LinearProgress,
  Alert,
  Card,
  CardContent,
  Chip,
  Grid,
  Checkbox,
  FormControlLabel,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Stack,
  Link,
} from "@mui/material";
import {
  Upload as UploadIcon,
  UsbOff as UsbOffIcon,
  FlashOn as FlashOnIcon,
  ExpandMore as ExpandMoreIcon,
} from "@mui/icons-material";
import { useSerialStore, type FirmwarePreset } from "../stores/serial";
import Console from "./SerialConsole";
import { flashAddressFor, formatFlashAddress } from "../utils/flashAddress";

const FirmwareUploader: React.FC = () => {
  const {
    chipInfo,
    isFlashing,
    flashProgress,
    log,
    isConnected,
    flashFirmware,
    disconnect,
    init,
    availableFirmware,
  } = useSerialStore();

  const [file, setFile] = useState<File | null>(null);
  const [flashAddress, setFlashAddress] = useState(flashAddressFor(""));
  const [selectedFirmware, setSelectedFirmware] = useState("");
  const [selectedBoard, setSelectedBoard] = useState("");

  const [bootloaderRequired, setBootloaderRequired] = useState(false);
  const [bootConfirmed, setBootConfirmed] = useState(false);

  const [fwOpen, setFwOpen] = useState(true);
  const [bootOpen, setBootOpen] = useState(false);
  const [flashOpen, setFlashOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    init();
  }, [init]);
  // Block bodies: effects must not return values (scrollIntoView returns a Promise in newer browsers)
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [log]);

  const applyBootloaderMode = (required: boolean) => {
    setBootloaderRequired(required);
    setBootConfirmed(false);
    if (required) {
      setBootOpen(true);
      setFlashOpen(false);
    } else {
      setBootOpen(false);
      setFlashOpen(true);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const f = e.target.files?.[0];
    if (!f || !f.name.endsWith(".bin")) return;

    setFile(f);
    setFlashAddress(flashAddressFor(f.name));
    setSelectedFirmware("");
    setSelectedBoard("");
    setFwOpen(false);
    // Custom bin: leave bootloader choice to the user (default off)
    applyBootloaderMode(false);
  };

  const handlePresetSelect = async (fw: FirmwarePreset): Promise<void> => {
    setSelectedFirmware(fw.label);
    setSelectedBoard(fw.board);
    setBootConfirmed(false);

    try {
      const res = await fetch(fw.path);
      if (!res.ok) throw new Error(res.statusText);

      const blob = await res.blob();
      const f = new File([blob], fw.path.split("/").pop()!, {
        type: "application/octet-stream",
      });

      setFile(f);
      setFlashAddress(flashAddressFor(f.name, fw.address));
      setFwOpen(false);
      applyBootloaderMode(fw.requiresBootloader);
    } catch {
      alert(`Failed to load firmware for ${fw.board}.`);
    }
  };

  const handleBootloaderToggle = (required: boolean) => {
    applyBootloaderMode(required);
  };

  const handleBootConfirmed = (checked: boolean) => {
    setBootConfirmed(checked);
    if (checked) {
      setBootOpen(false);
      setFlashOpen(true);
    } else {
      setFlashOpen(false);
    }
  };

  const handleConnectAndFlash = async (): Promise<void> => {
    if (!file || (bootloaderRequired && !bootConfirmed)) return;

    try {
      await flashFirmware(file, bootloaderRequired, flashAddress);
    } catch (err) {
      console.error(err);
    }
  };

  const canFlash = Boolean(file) && (!bootloaderRequired || bootConfirmed);

  return (
    <Box p={2}>
      <Box mb={2}>
        <Alert severity="info">
          Please note, this firmware uploader is an experimental feature. If you
          encounter any issues, please report them on our{" "}
          <Link
            href="https://github.com/threeeeight/NeopixelCommander"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub issues page
          </Link>
          .
          <br />
          Pick the firmware that matches your board (LOLIN S2 Mini or ESP32-S3
          Dev Module). After flashing, set pin, pixel count, and color order via
          the Debugger or Neopixel Blocks.
          <br />
          <Button variant="outlined" onClick={() => setManualOpen(true)} sx={{ mt: 1 }}>
            Show Arduino IDE instructions
          </Button>
        </Alert>
      </Box>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <Accordion
            expanded={fwOpen}
            disabled={isFlashing}
            onChange={(_, expanded) => setFwOpen(expanded)}
          >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                flexWrap="wrap"
              >
                <Typography variant="subtitle2">
                  Step 1 — Select firmware
                </Typography>
                {selectedBoard && (
                  <Chip size="small" color="secondary" label={selectedBoard} />
                )}
                {file && (
                  <>
                    {selectedFirmware && (
                      <Chip
                        size="small"
                        color="primary"
                        label={selectedFirmware}
                      />
                    )}
                    <Chip
                      size="small"
                      color="success"
                      label={`${(file.size / 1024).toFixed(2)} KB`}
                    />
                    <Chip
                      size="small"
                      variant="outlined"
                      label={`@ ${formatFlashAddress(flashAddress)}`}
                    />
                  </>
                )}
              </Stack>
            </AccordionSummary>

            <AccordionDetails>
              <Box
                sx={{ display: "flex", flexDirection: "column", gap: 2, mb: 2 }}
              >
                {availableFirmware.map((fw) => (
                  <Button
                    key={fw.label}
                    variant={
                      selectedFirmware === fw.label ? "contained" : "outlined"
                    }
                    size="large"
                    fullWidth
                    onClick={() => handlePresetSelect(fw)}
                    disabled={isFlashing}
                    sx={{
                      py: 2,
                      justifyContent: "flex-start",
                      textAlign: "left",
                    }}
                  >
                    <Box>
                      <Typography
                        variant="body1"
                        sx={{ fontWeight: 600, lineHeight: 1.2 }}
                      >
                        {fw.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", lineHeight: 1.3 }}
                      >
                        {fw.board}
                        {fw.requiresBootloader
                          ? " — manual bootloader (BOOT + RESET)"
                          : " — auto-reset over USB"}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", lineHeight: 1.3 }}
                      >
                        {fw.description}
                      </Typography>
                    </Box>
                  </Button>
                ))}
              </Box>

              <Button
                variant="outlined"
                component="label"
                fullWidth
                size="large"
                startIcon={<UploadIcon />}
                sx={{ borderStyle: "dashed", borderWidth: 2 }}
                disabled={isFlashing}
              >
                {file && !selectedFirmware
                  ? file.name
                  : "Or select custom .bin file"}
                <input
                  type="file"
                  hidden
                  accept=".bin"
                  onChange={handleFileChange}
                />
              </Button>
            </AccordionDetails>
          </Accordion>
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Accordion
            expanded={bootOpen}
            disabled={!file || isFlashing}
            onChange={(_, expanded) => setBootOpen(expanded)}
          >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="subtitle2">
                  Step 2 — Bootloader mode
                </Typography>
                {file && (
                  <Chip
                    size="small"
                    color={bootloaderRequired ? "warning" : "success"}
                    label={bootloaderRequired ? "Required" : "Not required"}
                  />
                )}
                {bootConfirmed && (
                  <Chip size="small" color="success" label="Confirmed" />
                )}
              </Stack>
            </AccordionSummary>

            <AccordionDetails>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={bootloaderRequired}
                    onChange={(e) => handleBootloaderToggle(e.target.checked)}
                  />
                }
                label="Manual bootloader required (hold BOOT + RESET)"
              />
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", mb: 2, ml: 3 }}
              >
                {selectedBoard === "LOLIN S2 Mini" || bootloaderRequired
                  ? "LOLIN S2 Mini usually needs manual bootloader mode: hold BOOT and press RESET before flashing."
                  : "ESP32-S3 Dev Module can usually flash with auto-reset over USB. Enable this only if auto-reset fails."}
              </Typography>

              {bootloaderRequired && (
                <>
                  <Alert severity="warning" sx={{ my: 2 }}>
                    Place the device in manual bootloader mode: hold BOOT and
                    press RESET.
                  </Alert>

                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={bootConfirmed}
                        onChange={(e) =>
                          handleBootConfirmed(e.target.checked)
                        }
                      />
                    }
                    label="I have placed the device in bootloader mode"
                  />
                </>
              )}

              {!bootloaderRequired && file && (
                <Alert severity="success" sx={{ mt: 1 }}>
                  No manual bootloader step for this board. Continue to flash.
                </Alert>
              )}
            </AccordionDetails>
          </Accordion>
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Accordion
            expanded={flashOpen}
            disabled={!canFlash || isFlashing}
            onChange={(_, expanded) => setFlashOpen(expanded)}
          >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="subtitle2">
                  Step 3 — Flash firmware
                </Typography>
                {chipInfo && (
                  <Chip size="small" color="primary" label={chipInfo} />
                )}
                {isConnected && !isFlashing && (
                  <Chip size="small" color="success" label="Connected" />
                )}
                {isFlashing && (
                  <Chip size="small" color="warning" label="Flashing" />
                )}
              </Stack>
            </AccordionSummary>

            <AccordionDetails>
              <Button
                fullWidth
                size="large"
                variant="contained"
                startIcon={<FlashOnIcon />}
                onClick={handleConnectAndFlash}
                disabled={!canFlash || isFlashing}
              >
                {isFlashing ? "Flashing…" : "Connect & Flash"}
              </Button>

              {isConnected && !isFlashing && (
                <Button
                  sx={{ mt: 1 }}
                  fullWidth
                  variant="outlined"
                  color="error"
                  startIcon={<UsbOffIcon />}
                  onClick={disconnect}
                >
                  Disconnect
                </Button>
              )}
            </AccordionDetails>
          </Accordion>
        </Grid>
        <Grid size={{ xs: 12 }}>
          <Accordion
            expanded={manualOpen}
            onChange={(_, expanded) => setManualOpen(expanded)}
            sx={{ opacity: 0.85 }}
          >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="caption" color="text.secondary">
                Alternative: manual upload using Arduino IDE
              </Typography>
            </AccordionSummary>

            <AccordionDetails>
              <Typography variant="body2" sx={{ mb: 1 }}>
                Firmware may also be uploaded manually using the Arduino IDE.
              </Typography>

              <Typography variant="body2" component="ul" sx={{ pl: 2 }}>
                <li>Install the Arduino IDE.</li>
                <li>
                  Install the esp32 board package (Espressif Systems) via Boards
                  Manager.
                </li>
                <li>
                  Install the NeopixelCommander library via Library Manager.
                </li>
                <li>
                  Open <strong>File → Examples → NeopixelCommander → Basic</strong>.
                </li>
                <li>
                  Select your board: <strong>LOLIN S2 Mini</strong> or{" "}
                  <strong>ESP32S3 Dev Module</strong> (enable USB CDC On Boot for
                  S3), then upload.
                </li>
                <li>
                  To serve Neopixel Blocks from the board, open{" "}
                  <strong>File → Examples → NeopixelCommander → WebApp</strong>{" "}
                  instead and set <strong>Tools → Partition Scheme → Huge APP
                  (3MB No OTA/1MB SPIFFS)</strong> before uploading.
                </li>
              </Typography>

              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ mt: 1, display: "block" }}
              >
                LOLIN S2 Mini: hold BOOT and press RESET to enter bootloader
                mode if upload fails. ESP32-S3 Dev Module usually uploads over
                USB without that step.
              </Typography>
            </AccordionDetails>
          </Accordion>
        </Grid>
      </Grid>

      {flashProgress && flashProgress.total > 0 && (
        <Card sx={{ mt: 3 }}>
          <CardContent>
            <Typography variant="body2">
              {flashProgress.percentage.toFixed(1)}%
            </Typography>
            <LinearProgress
              variant="determinate"
              value={flashProgress.percentage}
            />
          </CardContent>
        </Card>
      )}

      <Console canSend={false} height={200} />
      <div ref={logEndRef} />
    </Box>
  );
};

export default FirmwareUploader;
