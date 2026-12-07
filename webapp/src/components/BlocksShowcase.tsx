import { Box, Button, Stack, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import {
  ArrowForward,
  Extension,
  GridView,
  OpenInNew,
  Language,
  Router,
  SettingsEthernet,
} from "@mui/icons-material";
import { Link as RouterLink } from "react-router-dom";
import type { ReactNode } from "react";
import simulatorShot from "../assets/blocks/simulator.jpg";
import toolboxShot from "../assets/blocks/toolbox.jpg";

const BLOCKS_URL = "http://neopixel-blocks.cc";

const highlights: { icon: ReactNode; title: string; body: string }[] = [
  {
    icon: <Extension />,
    title: "Drag-and-drop blocks",
    body: "Loops, math, variables and pixel blocks. No syntax to learn.",
  },
  {
    icon: <GridView />,
    title: "Live simulator",
    body: "Preview on a line, ring or matrix layout before touching hardware.",
  },
  {
    icon: <SettingsEthernet />,
    title: "Run or upload",
    body: "Run live on the controller, or upload over Wi-Fi or USB so it keeps playing.",
  },

];

const BrowserFrame = ({
  src,
  alt,
  url,
  dark,
}: {
  src: string;
  alt: string;
  url?: string;
  dark?: boolean;
}) => {
  const theme = useTheme();
  return (
    <Box
      sx={{
        borderRadius: 2.5,
        overflow: "hidden",
        bgcolor: "#fff",
        border: `1px solid ${dark ? "rgba(255,255,255,0.14)" : theme.palette.divider}`,
        boxShadow: "0 30px 60px -20px rgba(0,0,0,0.55), 0 12px 24px -12px rgba(0,0,0,0.35)",
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        spacing={0.75}
        sx={{ px: 1.5, py: 1, bgcolor: "#EDECE8", borderBottom: `1px solid ${theme.palette.divider}` }}
      >
        {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => (
          <Box key={c} sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: c }} />
        ))}
        {url && (
          <Box
            sx={{
              flex: 1,
              px: 1.5,
              py: 0.25,
              borderRadius: 1,
              bgcolor: "#fff",
              fontSize: "0.72rem",
              color: "text.secondary",
              textAlign: "center",
              fontFamily: theme.typography.overline.fontFamily,
              maxWidth: 320,
              mx: "auto !important",
            }}
          >
            {url}
          </Box>
        )}
      </Stack>
      <Box component="img" src={src} alt={alt} loading="lazy" sx={{ display: "block", width: "100%", height: "auto" }} />
    </Box>
  );
};

const Code = ({ children }: { children: ReactNode }) => (
  <Box
    component="code"
    sx={{
      px: 0.6,
      py: 0.1,
      borderRadius: 0.75,
      bgcolor: "rgba(255,255,255,0.1)",
      fontSize: "0.85em",
      whiteSpace: "nowrap",
    }}
  >
    {children}
  </Box>
);

const WayCard = ({
  label,
  icon,
  title,
  body,
  action,
}: {
  label: string;
  icon: ReactNode;
  title: string;
  body: ReactNode;
  action: ReactNode;
}) => (
  <Box
    sx={{
      p: { xs: 3, md: 3.5 },
      borderRadius: 4,
      border: "1px solid rgba(255,255,255,0.14)",
      bgcolor: "rgba(255,255,255,0.04)",
      display: "flex",
      flexDirection: "column",
      textAlign: "left",
    }}
  >
    <Stack direction="row" alignItems="center" spacing={1.25} sx={{ mb: 1.5 }}>
      <Box sx={{ color: "primary.main", display: "flex" }}>{icon}</Box>
      <Typography variant="overline" sx={{ opacity: 0.6, lineHeight: 1 }}>
        {label}
      </Typography>
    </Stack>
    <Typography sx={{ fontWeight: 700, fontSize: "1.25rem", letterSpacing: "-0.015em", mb: 1 }}>
      {title}
    </Typography>
    <Typography variant="body2" sx={{ opacity: 0.75, lineHeight: 1.6, flex: 1, mb: 2.5 }}>
      {body}
    </Typography>
    <Box>{action}</Box>
  </Box>
);

const BlocksShowcase = () => {
  const theme = useTheme();
  const ink = theme.palette.text.primary;
  const signal = theme.palette.primary.main;

  return (
    <Box
      component="section"
      sx={{
        mt: { xs: 5, md: 7 },
        position: "relative",
        overflow: "hidden",
        borderRadius: 6,
        bgcolor: ink,
        color: "#fff",
        px: { xs: 3, md: 7 },
        pt: { xs: 5, md: 8 },
        pb: { xs: 4, md: 0 },
        backgroundImage: `radial-gradient(60% 50% at 50% 100%, ${alpha(signal, 0.28)} 0%, transparent 70%)`,
      }}
    >
      {/* Copy */}
      <Box sx={{ maxWidth: 720, mx: "auto", textAlign: "center" }}>
        <Typography variant="overline" sx={{ color: signal, display: "block", mb: 1.5 }}>
          Companion app · Neopixel Blocks
        </Typography>
        <Typography
          component="h2"
          sx={{
            fontSize: { xs: "2rem", md: "3rem" },
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: "-0.035em",
            mb: 2,
          }}
        >
          Program light with blocks.
        </Typography>
        <Typography sx={{ opacity: 0.7, fontSize: { xs: "1rem", md: "1.1rem" }, mb: 4 }}>
          Neopixel Blocks is a visual editor built for Neopixel Commander. Snap
          blocks together, watch the result in the simulator, then send it to
          your strip. There are two ways to run it:
        </Typography>
      </Box>

      {/* Two ways to run it */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
          gap: 2,
          maxWidth: 940,
          mx: "auto",
        }}
      >
        <WayCard
          label="Option A"
          icon={<Router />}
          title="Bundled with the firmware"
          body={
            <>
              The <strong>Neopixel Blocks firmware</strong> includes a bundled copy
              of the web editor and serves it from the controller. Flash it, join
              the controller's Wi-Fi and open <Code>http://192.168.4.1/</Code>.
            </>
          }
          action={
            <Button
              component={RouterLink}
              to="/uploader"
              variant="contained"
              endIcon={<ArrowForward />}
            >
              Flash Blocks firmware
            </Button>
          }
        />
        <WayCard
          label="Option B"
          icon={<Language />}
          title="External app"
          body={
            <>
              Run the editor from <Code>neopixel-blocks.cc</Code> in your browser
              or as a desktop app. It connects to any controller running Neopixel
              Commander, including the Basic firmware, over Wi-Fi or USB.
            </>
          }
          action={
            <Button
              href={BLOCKS_URL}
              target="_blank"
              rel="noopener"
              variant="outlined"
              endIcon={<OpenInNew />}
              sx={{
                color: "#fff",
                borderColor: "rgba(255,255,255,0.3)",
                "&:hover": { borderColor: "#fff", bgcolor: "transparent" },
              }}
            >
              Open neopixel-blocks.cc
            </Button>
          }
        />
      </Box>

      {/* Screenshots */}
      <Box
        sx={{
          position: "relative",
          mt: { xs: 5, md: 7 },
          mx: "auto",
          maxWidth: 940,
          mb: { md: -6 },
        }}
      >
        <BrowserFrame src={simulatorShot} alt="Neopixel Blocks editor with the simulator running a program on an 8×8 matrix" url="neopixel-blocks.cc" dark />
        <Box
          sx={{
            display: { xs: "none", md: "block" },
            position: "absolute",
            width: "42%",
            left: -56,
            bottom: 72,
            transform: "rotate(-2deg)",
          }}
        >
          <BrowserFrame src={toolboxShot} alt="Neopixel block palette: set all pixels, set pixel, show, clear, delay" />
        </Box>
      </Box>

      {/* Highlights */}
      <Box
        sx={{
          position: "relative",
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(3, 1fr)" },
          gap: { xs: 3, md: 4 },
          mt: { xs: 5, md: 0 },
          mx: { md: -7 },
          px: { md: 7 },
          py: { md: 5 },
          bgcolor: { md: ink },
          borderTop: { md: "1px solid rgba(255,255,255,0.1)" },
        }}
      >
        {highlights.map((h) => (
          <Box key={h.title}>
            <Box sx={{ color: signal, mb: 1, display: "flex" }}>{h.icon}</Box>
            <Typography sx={{ fontWeight: 600, mb: 0.5 }}>{h.title}</Typography>
            <Typography variant="body2" sx={{ opacity: 0.65, lineHeight: 1.5 }}>
              {h.body}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export default BlocksShowcase;
