// theme.ts
import { alpha, createTheme } from "@mui/material/styles";

const ink = "#111111";
const paper = "#FFFFFF";
const canvas = "#F5F4F0";
const line = "rgba(17,17,17,0.10)";
const signal = "#FF5B1F"; // LED orange
const teal = "#0E7C6B";

const fontSans = `"Inter", "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const fontMono = `"JetBrains Mono", "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;

const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: signal, contrastText: ink },
    secondary: { main: teal, contrastText: paper },
    background: { default: canvas, paper },
    text: { primary: ink, secondary: "#5E5E5A" },
    divider: line,
  },

  typography: {
    fontFamily: fontSans,
    h1: { fontSize: "2.4rem", fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1.1 },
    h2: { fontSize: "1.9rem", fontWeight: 700, letterSpacing: "-0.025em", lineHeight: 1.15 },
    h3: { fontSize: "1.3rem", fontWeight: 600, letterSpacing: "-0.015em" },
    h4: { fontWeight: 600, letterSpacing: "-0.015em" },
    h5: { fontWeight: 600, letterSpacing: "-0.01em" },
    h6: { fontWeight: 600, letterSpacing: "-0.01em" },
    body1: { lineHeight: 1.6 },
    button: { textTransform: "none", fontWeight: 600, letterSpacing: 0 },
    overline: { fontFamily: fontMono, letterSpacing: "0.12em", fontWeight: 500 },
  },

  shape: { borderRadius: 10 },

  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { WebkitFontSmoothing: "antialiased" },
        "code, pre, kbd": { fontFamily: fontMono },
        "::selection": { background: alpha(signal, 0.3) },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 999, paddingInline: 18 },
        sizeLarge: { paddingInline: 26, paddingBlock: 10 },
        outlined: {
          borderColor: line,
          color: ink,
          "&:hover": { borderColor: ink, backgroundColor: "transparent" },
        },
        containedPrimary: {
          "&:hover": { backgroundColor: "#F04A0E" },
        },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: "none" },
        outlined: { borderColor: line },
      },
    },
    MuiCard: {
      defaultProps: { variant: "outlined" },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          backgroundColor: alpha(canvas, 0.8),
          backdropFilter: "saturate(180%) blur(12px)",
          borderBottom: `1px solid ${line}`,
          color: ink,
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 600, borderRadius: 999 },
      },
    },
    MuiTextField: {
      defaultProps: { size: "small" },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: paper,
          "& .MuiOutlinedInput-notchedOutline": { borderColor: line },
          "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: alpha(ink, 0.4) },
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: { backgroundColor: ink, fontSize: "0.75rem" },
      },
    },
  },
});

export default theme;
