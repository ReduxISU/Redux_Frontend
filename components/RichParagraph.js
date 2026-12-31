// components/RichParagraph.js
//
// One paragraph of a static page's text, links included, so the text can live in a data file
// (data/helpContent.js's FAQ, data/privacyPolicy.js) rather than in the page's layout.

import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";

/** Pages of this site open in place; anything else on the web opens in a new tab. */
function linkProps(href) {
  if (href.startsWith("/")) return { component: NextLink, href };
  if (href.startsWith("mailto:")) return { href };
  return { href, target: "_blank", rel: "noopener noreferrer" };
}

/**
 * @param {Object} props
 * @param {string} props.id Makes each link's id unique on the page (`${id}-link-${index}`).
 * @param {Array<string|{label: string, href: string}>} props.parts The paragraph, in order: text
 *   as strings, links as objects.
 */
export default function RichParagraph({ id, parts }) {
  return (
    <Typography variant="body1" sx={{ color: "text.secondary" }}>
      {parts.map((part, index) =>
        typeof part === "string" ? (
          part
        ) : (
          <Link
            key={part.href}
            id={`${id}-link-${index}`}
            {...linkProps(part.href)}
            underline="hover"
            sx={{ color: "brand.text", fontWeight: 600 }}
          >
            {part.label}
          </Link>
        ),
      )}
    </Typography>
  );
}
