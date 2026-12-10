import React, { useEffect, useMemo, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Chip,
  CircularProgress,
  FormControlLabel,
  LinearProgress,
  Link,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import {
  CheckCircle as CheckIcon,
  DeveloperBoard as BoardIcon,
  ExpandMore as ExpandMoreIcon,
  FlashOn as FlashOnIcon,
  InsertDriveFile as FileIcon,
  Upload as UploadIcon,
  UsbOff as UsbOffIcon,
} from "@mui/icons-material";
import { useSerialStore, type FirmwarePreset } from "../stores/serial";
import Console from "./SerialConsole";
import { flashAddressFor, formatFlashAddress } from "../utils/flashAddress";

const CUSTOM = "__custom__";

/** Extra info per board; boards missing here still show up from firmware.json. */
const BOARD_INFO: Record<string, { chip: string; hint: string }> = {
  "LOLIN S2 Mini": {
    chip: "ESP32-S2",
    hint: "Needs manual bootloader: hold BOOT, press RESET.",
  },
  "ESP32-S2 Dev Module": {
    chip: "ESP32-S2",
    hint: "Needs manual bootloader: hold BOOT, press RESET.",
  },
  "ESP32-S3 Dev Module": {
    chip: "ESP32-S3",
    hint: "Flashes over USB with auto-reset.",
  },
};

const FirmwareUploader: React.FC = () => {
  const theme = useTheme();
  const {
    chipInfo,
    isFlashing,
    flashProgress,
    isConnected,
    flashFirmware,
    disconnect,
    init,
    availableFirmware,
  } = useSerialStore();

  const [board, setBoard] = useState("");
  const [preset, setPreset] = useState<FirmwarePreset | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [flashAddress, setFlashAddress] = useState(flashAddressFor(""));
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [bootloaderRequired, setBootloaderRequired] = useState(false);
  const [bootConfirmed, setBootConfirmed] = useState(false);

  const serialSupported = typeof navigator !== "undefined" && "serial" in navigator;

  useEffect(() => {
    init();
  }, [init]);

  const boards = useMemo(
    () => [...new Set(availableFirmware.map((fw) => fw.board))],
    [availableFirmware]
  );
  const boardFirmware = availableFirmware.filter((fw) => fw.board === board);
  const isCustom = board === CUSTOM;

  const selectBoard = (b: string) => {
    if (b === board) return;
    setBoard(b);
    setPreset(null);
    setFile(null);
    setLoadError("");
    setBootConfirmed(false);
    const first = availableFirmware.find((fw) => fw.board === b);
    setBootloaderRequired(first?.requiresBootloader ?? false);
  };

  const selectPreset = async (fw: FirmwarePreset) => {
    setPreset(fw);
    setFile(null);
    setLoadError("");
    setBootConfirmed(false);
    setBootloaderRequired(fw.requiresBootloader);
    setLoading(true);
    try {
      const res = await fetch(fw.path);
      if (!res.ok) throw new Error(res.statusText || `HTTP ${res.status}`);
      const blob = await res.blob();
      const f = new File([blob], fw.path.split("/").pop()!, {
        type: "application/octet-stream",
      });
      setFile(f);
      setFlashAddress(flashAddressFor(f.name, fw.address));
    } catch (err) {
      setPreset(null);
      setLoadError(`Could not load firmware: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const selectCustomFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.name.endsWith(".bin")) {
      setLoadError("Please choose a .bin file.");
      return;
    }
    setLoadError("");
    setFile(f);
    setFlashAddress(flashAddressFor(f.name));
    setBootConfirmed(false);
  };

  const canFlash =
    serialSupported && Boolean(file) && (!bootloaderRequired || bootConfirmed);

  const handleFlash = async () => {
    if (!file || !canFlash) return;
    try {
      await flashFirmware(file, bootloaderRequired, flashAddress);
    } catch (err) {
      console.error(err);
    }
  };

  const progress = flashProgress && flashProgress.total > 0 ? flashProgress : null;
  const done = Boolean(progress && progress.percentage >= 100 && !isFlashing);

  return (
    <Box sx={{ maxWidth: 880, mx: "auto", width: "100%", py: { xs: 2, md: 4 } }}>
      <Typography variant="h2" component="h1" sx={{ mb: 1 }}>
        Firmware Uploader
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 4 }}>
        Flash Neopixel Commander from the browser over USB. Experimental —{" "}
        <Link
          href="https://github.com/threeeeight/NeopixelCommander/issues"
          target="_blank"
          rel="noopener noreferrer"
          color="inherit"
        >
          report issues
        </Link>
        .
      </Typography>

      {!serialSupported && (
        <Alert severity="error" sx={{ mb: 3 }}>
          This browser has no Web Serial support. Use Chrome or Edge on desktop.
        </Alert>
      )}

      <Stack spacing={2}>
        {/* 1 — Board */}
        <Step
          n={1}
          title="Board"
          done={Boolean(board)}
          summary={board && (isCustom ? "Other / custom" : board)}
        >
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
              gap: 1.5,
            }}
          >
            {boards.map((b) => (
              <OptionCard
                key={b}
                selected={board === b}
                disabled={isFlashing}
                onClick={() => selectBoard(b)}
                icon={<BoardIcon />}
                title={b}
                meta={BOARD_INFO[b]?.chip}
                body={BOARD_INFO[b]?.hint}
              />
            ))}
            <OptionCard
              selected={isCustom}
              disabled={isFlashing}
              onClick={() => selectBoard(CUSTOM)}
              icon={<FileIcon />}
              title="Other"
              meta="Custom .bin"
              body="Flash your own build to any ESP32."
            />
          </Box>
        </Step>

        {/* 2 — Firmware */}
        <Step
          n={2}
          title="Firmware"
          active={Boolean(board)}
          done={Boolean(file)}
          summary={
            file &&
            `${preset?.name ?? file.name} · ${(file.size / 1024).toFixed(0)} KB @ ${formatFlashAddress(
              flashAddress
            )}`
          }
        >
          {!isCustom && (
            <Stack spacing={1.5}>
              {boardFirmware.map((fw) => (
                <OptionCard
                  key={fw.path}
                  selected={preset?.path === fw.path}
                  disabled={isFlashing || loading}
                  onClick={() => selectPreset(fw)}
                  title={fw.name ?? fw.label}
                  body={fw.description}
                  trailing={
                    loading && preset?.path === fw.path ? (
                      <CircularProgress size={18} />
                    ) : undefined
                  }
                />
              ))}
            </Stack>
          )}

          {isCustom && (
            <Stack spacing={1.5}>
              <Button
                component="label"
                variant="outlined"
                size="large"
                startIcon={<UploadIcon />}
                disabled={isFlashing}
                sx={{ borderStyle: "dashed", py: 2.5, borderRadius: 2 }}
              >
                {file ? file.name : "Choose .bin file"}
                <input type="file" hidden accept=".bin" onChange={selectCustomFile} />
              </Button>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={bootloaderRequired}
                    onChange={(e) => {
                      setBootloaderRequired(e.target.checked);
                      setBootConfirmed(false);
                    }}
                  />
                }
                label="Board needs manual bootloader mode (no auto-reset)"
              />
            </Stack>
          )}

          {loadError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {loadError}
            </Alert>
          )}
        </Step>

        {/* 3 — Flash */}
        <Step
          n={3}
          title="Flash"
          active={Boolean(file)}
          done={done}
          summary={chipInfo || undefined}
        >
          {bootloaderRequired && (
            <Paper
              variant="outlined"
              sx={{
                p: 2,
                mb: 2,
                borderRadius: 2,
                borderColor: alpha(theme.palette.warning.main, 0.5),
                bgcolor: alpha(theme.palette.warning.main, 0.06),
              }}
            >
              <Typography sx={{ fontWeight: 600, mb: 0.5 }}>
                Put the board in bootloader mode
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Hold <Kbd>BOOT</Kbd>, press and release <Kbd>RESET</Kbd>, then
                release <Kbd>BOOT</Kbd>.
              </Typography>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={bootConfirmed}
                    onChange={(e) => setBootConfirmed(e.target.checked)}
                    disabled={isFlashing}
                  />
                }
                label="Board is in bootloader mode"
              />
            </Paper>
          )}

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <Button
              variant="contained"
              size="large"
              startIcon={<FlashOnIcon />}
              onClick={handleFlash}
              disabled={!canFlash || isFlashing}
              sx={{ flex: 1 }}
            >
              {isFlashing ? "Flashing…" : "Connect & flash"}
            </Button>
            {isConnected && !isFlashing && (
              <Button
                variant="outlined"
                size="large"
                startIcon={<UsbOffIcon />}
                onClick={disconnect}
              >
                Disconnect
              </Button>
            )}
          </Stack>

          {progress && (
            <Box sx={{ mt: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.75 }}>
                <Typography variant="body2" color="text.secondary">
                  {done ? "Done" : "Writing flash"}
                </Typography>
                <Typography variant="body2" sx={{ fontVariantNumeric: "tabular-nums" }}>
                  {progress.percentage.toFixed(0)}%
                </Typography>
              </Stack>
              <LinearProgress
                variant="determinate"
                value={progress.percentage}
                sx={{ height: 6, borderRadius: 3 }}
              />
            </Box>
          )}

          {done && (
            <Alert severity="success" sx={{ mt: 2 }}>
              Flashed. Next: set pin, pixel count and color order in the
              Debugger or Neopixel Blocks.
            </Alert>
          )}
        </Step>
      </Stack>

      <Box sx={{ mt: 4 }}>
        <Typography variant="overline" color="text.secondary">
          Log
        </Typography>
        <Console canSend={false} height={200} />
      </Box>

      <Accordion
        disableGutters
        sx={{
          mt: 3,
          border: `1px solid ${theme.palette.divider}`,
          borderRadius: 2,
          "&:before": { display: "none" },
        }}
      >
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Prefer the Arduino IDE?
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Typography variant="body2" component="ol" sx={{ pl: 2.5, m: 0, "& li": { mb: 0.75 } }}>
            <li>Install the Arduino IDE.</li>
            <li>Install the esp32 board package (Espressif Systems) via Boards Manager.</li>
            <li>Install the NeopixelCommander library via Library Manager.</li>
            <li>
              Open <strong>File → Examples → NeopixelCommander → Basic</strong> (or{" "}
              <strong>NeopixelBlocks</strong> to serve Neopixel Blocks from the board).
            </li>
            <li>
              Set <strong>Tools → Partition Scheme → Huge APP (3MB No OTA/1MB SPIFFS)</strong>.
              Both examples need it.
            </li>
            <li>
              Select your board: <strong>LOLIN S2 Mini</strong> or{" "}
              <strong>ESP32S3 Dev Module</strong> (enable USB CDC On Boot for S3), then
              upload.
            </li>
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1.5, display: "block" }}>
            LOLIN S2 Mini: hold BOOT and press RESET if upload fails.
          </Typography>
        </AccordionDetails>
      </Accordion>
    </Box>
  );
};

/* ---------------------------- Parts ---------------------------- */

type StepProps = {
  n: number;
  title: string;
  active?: boolean;
  done?: boolean;
  summary?: React.ReactNode;
  children: React.ReactNode;
};

const Step = ({ n, title, active = true, done, summary, children }: StepProps) => {
  const theme = useTheme();
  return (
    <Paper
      variant="outlined"
      aria-disabled={!active}
      sx={{
        p: { xs: 2.5, md: 3 },
        borderRadius: 3,
        opacity: active ? 1 : 0.45,
        transition: "opacity .2s ease",
      }}
    >
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: active ? 2.5 : 0 }}>
        <Box
          sx={{
            width: 28,
            height: 28,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            fontSize: "0.85rem",
            fontWeight: 700,
            flexShrink: 0,
            bgcolor: done ? "text.primary" : "transparent",
            color: done ? "background.paper" : "text.primary",
            border: `1.5px solid ${theme.palette.text.primary}`,
          }}
        >
          {done ? <CheckIcon sx={{ fontSize: 18 }} /> : n}
        </Box>
        <Typography variant="h3" sx={{ m: 0, flex: 1 }}>
          {title}
        </Typography>
        {summary && (
          <Typography
            variant="body2"
            color="text.secondary"
            noWrap
            sx={{
              maxWidth: "55%",
              fontFamily: theme.typography.overline.fontFamily,
              fontSize: "0.78rem",
            }}
          >
            {summary}
          </Typography>
        )}
      </Stack>
      {active && children}
    </Paper>
  );
};

type OptionCardProps = {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  meta?: string;
  body?: string;
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
};

const OptionCard = ({
  selected,
  disabled,
  onClick,
  title,
  meta,
  body,
  icon,
  trailing,
}: OptionCardProps) => {
  const theme = useTheme();
  return (
    <ButtonBase
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      sx={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "flex-start",
        textAlign: "left",
        gap: 1.5,
        p: 2,
        borderRadius: 2,
        border: `1.5px solid ${selected ? theme.palette.primary.main : theme.palette.divider}`,
        bgcolor: selected ? alpha(theme.palette.primary.main, 0.06) : "background.paper",
        transition: "border-color .15s ease, background-color .15s ease",
        "&:hover": { borderColor: selected ? "primary.main" : "text.primary" },
        "&.Mui-disabled": { opacity: 0.6 },
        "&.Mui-focusVisible": {
          outline: `2px solid ${theme.palette.primary.main}`,
          outlineOffset: 2,
        },
      }}
    >
      {icon && (
        <Box sx={{ color: selected ? "primary.main" : "text.secondary", mt: "1px", display: "flex" }}>
          {icon}
        </Box>
      )}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
          <Typography sx={{ fontWeight: 600, lineHeight: 1.3 }}>{title}</Typography>
          {meta && (
            <Chip size="small" variant="outlined" label={meta} sx={{ height: 20, fontSize: "0.7rem" }} />
          )}
        </Stack>
        {body && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.45 }}>
            {body}
          </Typography>
        )}
      </Box>
      {trailing}
    </ButtonBase>
  );
};

const Kbd = ({ children }: { children: React.ReactNode }) => (
  <Box
    component="kbd"
    sx={{
      px: 0.75,
      py: 0.1,
      fontSize: "0.75rem",
      fontWeight: 600,
      border: (t) => `1px solid ${t.palette.divider}`,
      borderBottomWidth: 2,
      borderRadius: 1,
      bgcolor: "background.paper",
    }}
  >
    {children}
  </Box>
);

export default FirmwareUploader;
