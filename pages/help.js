// pages/help.js
//
// The Help page: background reading on the complexity-theory concepts Redux's
// taxonomy is built on, how to access the backend directly, and links to further
// documentation. Ported from Redux_GUI's pages/help/index.js -- content unchanged,
// rebuilt against this app's own layout/theme instead of Redux_GUI's
// ResponsiveAppBar/StaticSection/textColors(mode).
//
// Added by direct project-owner instruction. CLAUDE.md's "Not in v1" list named Help
// and Contribute as out of scope for v1 (NavBar.js's chrome links were left disabled
// for exactly that reason) -- superseded here; NavBar.js's Help link is wired to this
// route as part of the same change. #385: the FAQ (data/helpContent.js), linkable at /help#faq.

import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import ContentSection from "../components/ContentSection";
import ExternalLinkList from "../components/ExternalLinkList";
import NavBar from "../components/NavBar";
import RichParagraph from "../components/RichParagraph";
import { ACCESS_LINKS, BACKGROUND_READING_LINKS, FAQ, LEARN_MORE_LINKS } from "../data/helpContent";

// 44px touch targets below md (#179) for links that sit alone in a list item.
const listLinkSx = {
  display: { xs: "inline-flex", md: "inline" },
  alignItems: "center",
  minHeight: { xs: 44, md: "auto" },
};

// The one nested (one level deep) list on this page -- kept local rather than in
// components/, since nothing else needs a two-level bulleted link list.
function BackgroundReadingList({ links }) {
  return (
    <Box component="ul" sx={{ m: 0, pl: 3 }}>
      {links.map((link, index) => (
        <Box component="li" key={link.url} sx={{ mb: 0.75 }}>
          <Link
            id={`help-background-link-${index}`}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            underline="hover"
            sx={{ color: "brand.text", fontWeight: 600, ...listLinkSx }}
          >
            {link.label}
          </Link>
          {link.children && (
            <Box component="ul" sx={{ m: 0, mt: 0.75, pl: 3 }}>
              {link.children.map((child, childIndex) => (
                <Box component="li" key={child.url} sx={{ mb: 0.5 }}>
                  <Link
                    id={`help-background-link-${index}-${childIndex}`}
                    href={child.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    underline="hover"
                    sx={{ color: "brand.text", fontWeight: 600, ...listLinkSx }}
                  >
                    {child.label}
                  </Link>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      ))}
    </Box>
  );
}

export default function HelpPage() {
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
        <Typography variant="h1" component="h1">
          Help
        </Typography>

        <ContentSection title="Welcome to Redux">
          <Typography variant="body1" sx={{ color: "text.secondary" }}>
            Redux is a dynamic, interactive computer science knowledgebase consisting of canonical
            computer science problems, solutions, and reduction algorithms. The following pages
            provide helpful background to the organization of problems, solutions, and reductions in
            Redux based on the concept of complexity classes:
          </Typography>
          <BackgroundReadingList links={BACKGROUND_READING_LINKS} />
        </ContentSection>

        <ContentSection id="faq" title="Frequently Asked Questions">
          {FAQ.map(({ key, question, answer }) => (
            <Box
              key={key}
              id={`faq-${key}`}
              sx={{
                display: "flex",
                flexDirection: "column",
                gap: 1,
                scrollMarginTop: 96,
                "&:not(:last-of-type)": {
                  pb: 2,
                  borderBottom: "1px solid",
                  borderColor: "divider",
                },
              }}
            >
              <Typography component="h3" variant="body1" sx={{ fontWeight: 700 }}>
                {question}
              </Typography>
              {answer.map((parts, index) => (
                // A static list: a paragraph's place is its identity.
                // biome-ignore lint/suspicious/noArrayIndexKey: never reordered
                <RichParagraph key={index} id={`faq-${key}-${index}`} parts={parts} />
              ))}
            </Box>
          ))}
        </ContentSection>

        <ContentSection title="Access Redux Content">
          <Typography variant="body1" sx={{ color: "text.secondary" }}>
            All of the content of the Redux knowledge base can be accessed directly via:
          </Typography>
          <ExternalLinkList
            idPrefix="help-access"
            links={ACCESS_LINKS}
            trailingItem="C# Library import (instructions coming soon)"
          />
        </ContentSection>

        <ContentSection title="Learn More">
          <Typography variant="body1" sx={{ color: "text.secondary" }}>
            Additional documentation can be found at the following links:
          </Typography>
          <ExternalLinkList idPrefix="help-learn-more" links={LEARN_MORE_LINKS} />
        </ContentSection>
      </Box>
    </Box>
  );
}
