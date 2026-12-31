// pages/privacy.js
//
// The Privacy Policy, linked from the footer of every page (components/SiteFooter.js), the FAQ on
// the Help page and the Contribute page. The text is data/privacyPolicy.js. As every page links here,
// a Back control above the title returns to the one the visitor came from (components/BackButton.js).

import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import BackButton from "../components/BackButton";
import NavBar from "../components/NavBar";
import RichParagraph from "../components/RichParagraph";
import { PRIVACY_POLICY, PRIVACY_POLICY_VERSION } from "../data/privacyPolicy";

export default function PrivacyPage() {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <NavBar />
      <Box
        component="main"
        sx={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          gap: 2,
          px: { xs: 3, sm: 5 },
          py: 4,
          maxWidth: 820,
          width: "100%",
          mx: "auto",
        }}
      >
        <BackButton id="privacy-back" />
        <Box>
          <Typography variant="h1" component="h1">
            Privacy Policy
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.5 }}>
            {PRIVACY_POLICY_VERSION}
          </Typography>
        </Box>
        <Paper
          id="privacy-policy"
          sx={{
            borderRadius: 3,
            p: { xs: 2.5, sm: 3 },
            display: "flex",
            flexDirection: "column",
            gap: 2.5,
          }}
        >
          {PRIVACY_POLICY.map(({ key, heading, parts }) => (
            <Box key={key} id={`privacy-${key}`} component="section">
              <Typography component="h2" variant="body1" sx={{ fontWeight: 700, mb: 0.5 }}>
                {heading}
              </Typography>
              <RichParagraph id={`privacy-${key}-text`} parts={parts} />
            </Box>
          ))}
        </Paper>
      </Box>
    </Box>
  );
}
