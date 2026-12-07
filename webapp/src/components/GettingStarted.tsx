import { Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import { alpha, keyframes, useTheme } from "@mui/material/styles";
import {
  ArrowForward,
  Bolt,
  Code,
  Memory,
  OpenInNew,
  Tune,
  Wifi,
  Api,
  Extension,
} from "@mui/icons-material";
import { Link as RouterLink } from "react-router-dom";
import type { ReactNode } from "react";

const PIXEL_COUNT = 24;

const pulse = keyframes`
  0%, 100% { opacity: 0.25; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1); }
`;

const PixelStrip = () => (
  <Box
    aria-hidden
    sx={{
      display: "flex",
      gap: { xs: 0.75, sm: 1.25 },
      justifyContent: "center",
      flexWrap: "nowrap",
      overflow: "hidden",
      py: 1,
    }}
  >
    {Array.from({ length: PIXEL_COUNT }).map((_, i) => {
      const hue = (i / PIXEL_COUNT) * 360;
      const color = `hsl(${hue} 85% 62%)`;
      return (
        <Box
          key={i}
          sx={{
            width: { xs: 8, sm: 12 },
            height: { xs: 8, sm: 12 },
            flexShrink: 0,
            borderRadius: "50%",
            bgcolor: color,
            boxShadow: `0 0 12px 2px ${color}`,
            animation: `${pulse} 2.4s ease-in-out infinite`,
            animationDelay: `${(i * 0.1).toFixed(2)}s`,
            "@media (prefers-reduced-motion: reduce)": {
              animation: "none",
              opacity: 0.85,
            },
          }}
        />
      );
    })}
  </Box>
);

type Step = {
  title: string;
  body: string;
  icon: ReactNode;
  action?: { label: string; to: string };
};

const steps: Step[] = [
  {
    title: "Flash",
    body: "Connect your LOLIN S2 Mini or ESP32-S3 board over USB and flash the firmware straight from the browser.",
    icon: <Bolt />,
    action: { label: "Firmware Uploader", to: "/uploader" },
  },
  {
    title: "Configure",
    body: "Set data pin, pixel count and color order (GRB, RGB, …). Settings persist on the device across reboots.",
    icon: <Tune />,
    action: { label: "Open Debugger", to: "/debugger" },
  },
  {
    title: "Create",
    body: "Drive pixels over REST or WebSocket, or store JS programs that run on the controller itself.",
    icon: <Code />,
    action: { label: "API Docs", to: "/api" },
  },
];

const features = [
  { icon: <Api />, title: "REST API", body: "Simple HTTP endpoints for state and pixels." },
  { icon: <Wifi />, title: "WebSocket", body: "Low-latency streaming for live animation." },
  { icon: <Memory />, title: "Embedded JS", body: "Run stored scripts on the microcontroller." },
  { icon: <Extension />, title: "One binary", body: "Same firmware for every board and strip." },
];

const GettingStarted = () => {
  const theme = useTheme();

  return (
    <Box sx={{ maxWidth: 1080, mx: "auto", width: "100%", py: { xs: 2, md: 5 } }}>
      {/* Hero */}
      <Paper
        elevation={0}
        sx={{
          position: "relative",
          overflow: "hidden",
          px: { xs: 3, md: 7 },
          py: { xs: 5, md: 8 },
          textAlign: "center",
          borderRadius: 6,
          border: `1px solid ${theme.palette.divider}`,
          bgcolor: "background.paper",
          backgroundImage: `radial-gradient(${alpha(theme.palette.text.primary, 0.09)} 1px, transparent 1px)`,
          backgroundSize: "18px 18px",
          backgroundPosition: "center",
        }}
      >
        <Chip
          label="Arduino library · ESP32-S2 / S3"
          size="small"
          variant="outlined"
          sx={{
            mb: 3,
            fontFamily: theme.typography.overline.fontFamily,
            fontSize: "0.72rem",
            letterSpacing: "0.06em",
            bgcolor: "background.paper",
          }}
        />
        <Typography
          component="h1"
          sx={{
            fontSize: { xs: "2.2rem", md: "3.4rem" },
            fontWeight: 700,
            lineHeight: 1.04,
            letterSpacing: "-0.04em",
            mb: 2,
          }}
        >
          Light up your{" "}
          <Box
            component="span"
            sx={{ color: "primary.main" }}
          >
            NeoPixels
          </Box>
          <br />
          from anywhere.
        </Typography>
        <Typography
          sx={{
            color: "text.secondary",
            fontSize: { xs: "1rem", md: "1.15rem" },
            maxWidth: 620,
            mx: "auto",
            mb: 4,
          }}
        >
          Control WS2812 strips through a REST and WebSocket API, or run
          JavaScript directly on the controller.
        </Typography>

        <PixelStrip />

        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1.5}
          justifyContent="center"
          sx={{ mt: 4 }}
        >
          <Button
            component={RouterLink}
            to="/uploader"
            variant="contained"
            size="large"
            endIcon={<ArrowForward />}
            sx={{ px: 3.5, borderRadius: 999 }}
          >
            Flash firmware
          </Button>
          <Button
            component={RouterLink}
            to="/api"
            variant="outlined"
            size="large"
            sx={{ px: 3.5, borderRadius: 999 }}
          >
            Read the API
          </Button>
        </Stack>
      </Paper>

      {/* Steps */}
      <SectionLabel>Three steps</SectionLabel>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" },
          gap: 2.5,
        }}
      >
        {steps.map((step, i) => (
          <Paper
            key={step.title}
            elevation={0}
            sx={{
              p: 3.5,
              borderRadius: 5,
              border: `1px solid ${theme.palette.divider}`,
              display: "flex",
              flexDirection: "column",
              transition: "transform .2s ease, border-color .2s ease",
              "&:hover": {
                transform: "translateY(-3px)",
                borderColor: theme.palette.text.primary,
              },
            }}
          >
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={2.5}>
              <IconBadge>{step.icon}</IconBadge>
              <Typography
                sx={{
                  fontSize: "2.4rem",
                  fontWeight: 700,
                  lineHeight: 1,
                  color: alpha(theme.palette.text.primary, 0.08),
                }}
              >
                0{i + 1}
              </Typography>
            </Stack>
            <Typography variant="h3" sx={{ fontWeight: 600, mb: 1 }}>
              {step.title}
            </Typography>
            <Typography color="text.secondary" sx={{ flex: 1, mb: 2 }}>
              {step.body}
            </Typography>
            {step.action && (
              <Button
                component={RouterLink}
                to={step.action.to}
                endIcon={<ArrowForward fontSize="small" />}
                sx={{ alignSelf: "flex-start", px: 0 }}
              >
                {step.action.label}
              </Button>
            )}
          </Paper>
        ))}
      </Box>

      {/* Features */}
      <SectionLabel>What's inside</SectionLabel>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(4, 1fr)" },
          gap: 2,
        }}
      >
        {features.map((f) => (
          <Box key={f.title} sx={{ p: 1 }}>
            <Box sx={{ color: "primary.main", mb: 1 }}>{f.icon}</Box>
            <Typography sx={{ fontWeight: 600, mb: 0.5 }}>{f.title}</Typography>
            <Typography variant="body2" color="text.secondary">
              {f.body}
            </Typography>
          </Box>
        ))}
      </Box>

      {/* Neopixel Blocks */}
      <Paper
        elevation={0}
        sx={{
          mt: { xs: 5, md: 7 },
          p: { xs: 3.5, md: 5 },
          borderRadius: 6,
          color: "#fff",
          bgcolor: theme.palette.text.primary,
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          alignItems: { xs: "flex-start", md: "center" },
          gap: 3,
        }}
      >
        <Box flex={1}>
          <Typography
            sx={{ fontSize: "0.8rem", letterSpacing: 1.6, textTransform: "uppercase", opacity: 0.6, mb: 1 }}
          >
            Best friends
          </Typography>
          <Typography sx={{ fontSize: { xs: "1.5rem", md: "1.9rem" }, fontWeight: 700, mb: 1 }}>
            Made for Neopixel Blocks
          </Typography>
          <Typography sx={{ opacity: 0.75, maxWidth: 560 }}>
            Build light animations visually with blocks and send them to your
            controller — no code required.
          </Typography>
        </Box>
        <Button
          href="http://neopixel-blocks.cc"
          target="_blank"
          rel="noopener"
          variant="contained"
          size="large"
          endIcon={<OpenInNew />}
          sx={{ borderRadius: 999, px: 3.5, flexShrink: 0 }}
        >
          Visit Neopixel Blocks
        </Button>
      </Paper>
    </Box>
  );
};

const SectionLabel = ({ children }: { children: ReactNode }) => (
  <Typography
    sx={{
      mt: { xs: 5, md: 7 },
      mb: 2.5,
      typography: "overline",
      lineHeight: 1.6,
      fontSize: "0.75rem",
      fontWeight: 500,
      letterSpacing: "0.12em",
      textTransform: "uppercase",
      color: "text.secondary",
    }}
  >
    {children}
  </Typography>
);

const IconBadge = ({ children }: { children: ReactNode }) => {
  const theme = useTheme();
  return (
    <Box
      sx={{
        width: 44,
        height: 44,
        borderRadius: 3,
        display: "grid",
        placeItems: "center",
        color: "primary.main",
        bgcolor: alpha(theme.palette.primary.main, 0.12),
      }}
    >
      {children}
    </Box>
  );
};

export default GettingStarted;
