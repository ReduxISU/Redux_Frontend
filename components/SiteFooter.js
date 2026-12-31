// components/SiteFooter.js
//
// #303: the ISU Computer Science logo, centered at the bottom of every page at every width.
// pages/_app.js renders it after each page, so no page has to remember it, and the banner
// (NavBar.js) no longer carries the logo. It is an ordinary footer, not fixed or sticky: it
// sits under the page's content, or at the bottom of the window when the page is short. Under the
// logo is a small link to the Privacy Policy (pages/privacy.js), so every page has a way to it.

import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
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
      <Link
        id="site-footer-privacy-link"
        component={NextLink}
        href="/privacy"
        underline="hover"
        sx={{
          color: "text.secondary",
          fontSize: "0.8125rem",
          mt: { xs: 0.5, md: 1.5 },
          px: 1.5,
          // 44px touch target below md (#179).
          display: "inline-flex",
          alignItems: "center",
          minHeight: { xs: 44, md: "auto" },
        }}
      >
        Privacy
      </Link>
    </Box>
  );
}
