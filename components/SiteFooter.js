// components/SiteFooter.js
//
// #303: the ISU Computer Science logo, centered at the bottom of every page at every width.
// pages/_app.js renders it after each page, so no page has to remember it, and the banner
// (NavBar.js) no longer carries the logo. It is an ordinary footer, not fixed or sticky: it
// sits under the page's content, or at the bottom of the window when the page is short. Under the
// logo is the Privacy Policy (pages/privacy.js), so every page has a way to it. It looks like a button so
// it does not read as part of the logo.

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import NextLink from "next/link";
import { IsuLogo } from "./NavBar";

export default function SiteFooter() {
  return (
    <Box
      component="footer"
      id="site-footer"
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        px: 3,
        py: 3.5,
        borderTop: "1px solid",
        borderColor: "divider",
        backgroundColor: "surface.main",
      }}
    >
      <IsuLogo idPrefix="site-footer" />
      <Button
        id="site-footer-privacy-link"
        component={NextLink}
        href="/privacy"
        variant="outlined"
        color="inherit"
        sx={{
          // The banner's buttons' look (NavBar.js).
          mt: 2.5,
          minHeight: 44,
          px: 1.75,
          color: "text.primary",
          borderColor: "border.main",
          "&:hover": { borderColor: "border.strong", backgroundColor: "action.hover" },
        }}
      >
        Privacy Policy
      </Button>
    </Box>
  );
}
