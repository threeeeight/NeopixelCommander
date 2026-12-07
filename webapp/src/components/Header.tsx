import React from "react";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
// import { Settings as SettingsIcon } from "@mui/icons-material";

import { Button } from "@mui/material";
import { NavLink, useNavigate } from "react-router-dom";

const Header: React.FC = () => {
  const navigate = useNavigate();
  const menu = [
    { label: "Getting Started", path: "/" },
    { label: "Api Doc", path: "/api" },
    { label: "Debugger", path: "/debugger" },
    // { label: "Inspector", path: "/inspector" },
    { label: "Firmware Uploader", path: "/uploader" },
  ];

  return (
    <AppBar position="sticky" color="inherit">
      <Toolbar sx={{ display: "flex", gap: 2 }}>
        <Box display={"flex"} alignItems="center" gap={1}>
          <Typography
            variant="h6"
            component="div"
            onClick={() => navigate("/")}
            sx={{ display: "flex", alignItems: "center", gap: 1, fontWeight: 700, letterSpacing: "-0.02em", cursor: "pointer" }}
          >
            <Box
              component="span"
              sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "primary.main", boxShadow: (t) => `0 0 10px ${t.palette.primary.main}` }}
            />
            Neopixel Commander
          </Typography>
        </Box>
        <Box flex={1} />

        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          {menu.map((item) => (
            <Button
              key={item.path}
              component={NavLink}
              to={item.path}
              color="inherit"
              sx={{
                color: "text.secondary",
                fontWeight: 500,
                "&:hover": { color: "text.primary", backgroundColor: "action.hover" },
                "&.active": {
                  backgroundColor: "text.primary",
                  color: "background.paper",
                },
              }}
            >
              {item.label}
            </Button>
          ))}
          {/* <IconButton
            onClick={() => {}}
            color="inherit"
          >
            <SettingsIcon />
          </IconButton> */}
        </Box>
      </Toolbar>
    </AppBar>
  );
};

export default Header;
