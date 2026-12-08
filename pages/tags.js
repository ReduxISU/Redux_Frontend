// pages/tags.js
//
// #354: the tag reference for contributors. Every value of every tag the backend has, with its
// label, group and description, whether any problem, solver or reduction uses it yet or not,
// so someone adding one picks an existing value rather than inventing a new one. Built from
// the same GET /Navigation/TagVocabulary response the filters read (hooks/useTagVocabulary.js),
// so this page and the filters can never disagree, and a value the backend adds shows up here
// with no frontend change. Linked from the Contribute page.

import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import ContentSection from "../components/ContentSection";
import NavBar from "../components/NavBar";
import { TAXONOMY } from "../data/taxonomy";
import { useTagVocabulary } from "../hooks/useTagVocabulary";

/** The section title for one vocabulary list: the filter that reads it, else its own name. */
function sectionTitle(vocabularyKey) {
  const facet = TAXONOMY.find((candidate) => candidate.vocabulary === vocabularyKey);
  if (facet) return facet.label;
  const pascal = vocabularyKey.charAt(0).toUpperCase() + vocabularyKey.slice(1);
  return pascal.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
}

/** The backend enum's own name, as a contributor types it in code ("ComplexityGroup"). */
function enumName(vocabularyKey) {
  return vocabularyKey.charAt(0).toUpperCase() + vocabularyKey.slice(1);
}

function TagValue({ vocabularyKey, value }) {
  return (
    <Box
      id={`tags-value-${vocabularyKey}-${value.key}`}
      component="li"
      sx={{
        listStyle: "none",
        px: 2,
        py: 1.25,
        borderRadius: 1.5,
        border: "1px solid",
        borderColor: "divider",
        display: "flex",
        flexDirection: "column",
        gap: 0.5,
      }}
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 1.5 }}>
        <Typography variant="body1" component="span" sx={{ fontWeight: 700 }}>
          {value.label}
        </Typography>
        <Typography variant="mono" component="code" sx={{ color: "text.secondary" }}>
          {enumName(vocabularyKey)}.{value.name}
        </Typography>
      </Box>
      {value.description && (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {value.description}
        </Typography>
      )}
    </Box>
  );
}

function TagSection({ vocabularyKey, values }) {
  // A list whose values come in groups (Complexity Class: Classical, Quantum) is shown group
  // by group, in the backend's order.
  const groups = [];
  for (const value of values) {
    const last = groups[groups.length - 1];
    if (last && last.name === value.group) last.values.push(value);
    else groups.push({ name: value.group, values: [value] });
  }
  return (
    <ContentSection title={sectionTitle(vocabularyKey)}>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        In code: <code>{enumName(vocabularyKey)}</code>. {values.length}{" "}
        {values.length === 1 ? "value" : "values"}.
      </Typography>
      {groups.map((group) => (
        <Box key={group.name ?? "all"} sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          {group.name && (
            <Typography
              id={`tags-group-${vocabularyKey}-${group.name}`}
              variant="overline"
              component="h3"
              sx={{ color: "text.primary" }}
            >
              {group.name}
            </Typography>
          )}
          <Box component="ul" sx={{ m: 0, p: 0, display: "grid", gap: 1 }}>
            {group.values.map((value) => (
              <TagValue key={value.key} vocabularyKey={vocabularyKey} value={value} />
            ))}
          </Box>
        </Box>
      ))}
    </ContentSection>
  );
}

export default function TagsPage() {
  const { vocabulary, loading } = useTagVocabulary();

  let body;
  if (loading) {
    body = (
      <Box id="tags-loading" role="status" aria-label="Loading tags">
        <Skeleton variant="rounded" height={120} sx={{ mb: 2 }} />
        <Skeleton variant="rounded" height={120} />
      </Box>
    );
  } else if (!vocabulary) {
    body = (
      <Typography id="tags-unavailable" variant="body1" sx={{ color: "text.secondary" }}>
        {"The tags couldn't be loaded from the backend. Try again later."}
      </Typography>
    );
  } else {
    body = Object.entries(vocabulary).map(([vocabularyKey, values]) => (
      <Box key={vocabularyKey} id={`tags-section-${vocabularyKey}`}>
        <TagSection vocabularyKey={vocabularyKey} values={values} />
      </Box>
    ));
  }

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
          Tags
        </Typography>
        <Typography variant="body1" sx={{ color: "text.secondary" }}>
          Every problem, solver, reduction and visualization in Redux is tagged with values from the
          lists below. When you add one, pick an existing value from each list rather than making up
          a new one, so the filters on the{" "}
          <Link
            id="tags-home-link"
            component={NextLink}
            href="/"
            underline="hover"
            sx={{ color: "brand.text", fontWeight: 600 }}
          >
            problem list
          </Link>{" "}
          keep working. Every value is listed, including ones nothing uses yet. If no value fits,
          ask in the Redux repository before adding one.
        </Typography>
        {body}
      </Box>
    </Box>
  );
}
