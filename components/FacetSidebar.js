// components/FacetSidebar.js
//
// T11 (#15) — the filter panel down the left side of the Home page: one
// collapsible checkbox group per data/taxonomy.js facet marked
// `sidebar: true`, plus a full-width "Clear filters" button.
//
// Port of Redux_GUI's components/widgets/FacetFilterGroup.js. That source
// is genuinely minimal — {label, options, selected, onChange} and nothing
// else — so everything beyond a bare checkbox list (collapse/expand, the
// chevron, the collapsed-selection badge, the internal scroll cap, group
// dividers, "Clear filters", and derived ids) is new work added here, per
// the issue body and TASKLIST.md's T11 entry. Kept as a single file, one
// module-private group primitive plus the sidebar, matching
// ARCHITECTURE.md's file tree (which lists FacetSidebar.js only).
//
// Prop shape (T24/#33, which computes real counts, hasn't started — this
// component only consumes the shape, never data/fixtures.js directly):
//   facetOptions: { [facetKey]: [{ key, label, description, group, count }] | null }
//   selected:     { [facetKey]: Set<optionKey> }
//   onChange(facetKey, nextSelectedSet)
//   onClearFilters()
//
// T29 (#38), #354: every facet's values come from the backend's tag vocabulary
// (hooks/useTagVocabulary.js) and their counts from the catalog. While either is
// still loading (`vocabularyLoading`, `loading`) a group shows placeholder rows,
// not a list of values that is about to change or counts that read "(0)" for a
// moment. If the vocabulary could not be loaded the group says so. Only values
// at least one problem has are listed (plus any the visitor has selected), and
// each value's backend description shows as a tooltip.

import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormGroup from "@mui/material/FormGroup";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { TAXONOMY } from "../data/taxonomy";
import { visuallyHiddenSx } from "./pictures/pictureSx";
import ReductionReachabilityFilter from "./ReductionReachabilityFilter";
import { getFacetTagColors } from "./theme";

// One checkbox. #354: the backend's description of the value shows as a tooltip on hover or
// keyboard focus, and is the checkbox's accessible description for screen readers.
function OptionRow({ facetKey, option, checked, onToggle }) {
  const { key: optionKey, label, description, count } = option;
  const optionId = `facet-${facetKey}-option-${optionKey}`;
  const descriptionId = `${optionId}-description`;
  const row = (
    <FormControlLabel
      // #156: a zero-count option (only ever a selected one) is dimmed by color
      // (text.disabled, still 4.5:1), not opacity.
      sx={{
        mx: 0,
        "& .MuiFormControlLabel-label": {
          color: count === 0 ? "text.disabled" : undefined,
        },
      }}
      control={
        <Checkbox
          id={optionId}
          value={optionKey}
          size="small"
          checked={checked}
          onChange={onToggle}
          // T30 (#39): a machine-readable count, so a Playwright spec can pick "an option with
          // a nonzero count" without parsing it back out of the rendered "(N)" label text.
          slotProps={{
            input: {
              "data-count": count,
              "aria-describedby": description ? descriptionId : undefined,
            },
          }}
        />
      }
      label={
        <Typography variant="body2" component="span">
          {label}{" "}
          <Box component="span" sx={{ color: "text.secondary" }}>
            ({count})
          </Box>
          {description && (
            <Box component="span" id={descriptionId} sx={visuallyHiddenSx}>
              {description}
            </Box>
          )}
        </Typography>
      }
    />
  );
  if (!description) return row;
  return (
    <Tooltip title={description} placement="right" enterDelay={400} arrow>
      {row}
    </Tooltip>
  );
}

function FacetFilterGroup({ facet, options, selected, onChange, loading, vocabularyLoading }) {
  const [expanded, setExpanded] = useState(false);
  const toggleId = `facet-${facet.key}-toggle`;
  const listId = `facet-${facet.key}-options`;
  const selectedCount = selected.size;
  const facetColors = getFacetTagColors(facet.accentColor);

  const toggleOption = (optionKey) => {
    const next = new Set(selected);
    if (next.has(optionKey)) {
      next.delete(optionKey);
    } else {
      next.add(optionKey);
    }
    onChange(next);
  };

  // Decorative elements (chevron, dot, label text, badge) are all
  // aria-hidden; the button carries one explicit aria-label instead of
  // relying on concatenated child text, so a collapsed group with
  // selections reads unambiguously (e.g. "Visualization Type, 1 selected").
  const accessibleName =
    !expanded && selectedCount > 0 ? `${facet.label}, ${selectedCount} selected` : facet.label;

  // #354: the values come from the backend's tag vocabulary. `options` is null until it
  // arrives, and the counts need the catalog, so either still loading shows a placeholder,
  // never a guessed list. Only values some problem has are listed (useCatalogFilters.js's
  // buildFacetOptions), so an empty list means nothing is tagged with this category yet.
  const renderOptions = () => {
    if (loading || (options === null && vocabularyLoading)) {
      return (
        <Box id={`facet-${facet.key}-loading`} role="status" aria-label="Loading values">
          <Skeleton variant="text" width="70%" />
          <Skeleton variant="text" width="55%" />
          <Skeleton variant="text" width="62%" />
        </Box>
      );
    }
    if (options === null) {
      return (
        <Typography
          id={`facet-${facet.key}-unavailable`}
          variant="body2"
          sx={{ color: "text.secondary", fontStyle: "italic" }}
        >
          {"Couldn't load these values from the backend"}
        </Typography>
      );
    }
    if (options.length === 0) {
      return (
        <Typography variant="body2" sx={{ color: "text.secondary", fontStyle: "italic" }}>
          No problems have one yet
        </Typography>
      );
    }
    const rows = [];
    let previousGroup = null;
    for (const option of options) {
      // A category whose values come in groups (Complexity Class: Classical, Quantum) gets a
      // small heading where each group starts.
      if (option.group && option.group !== previousGroup) {
        rows.push(
          <Typography
            key={`group-${option.group}`}
            id={`facet-${facet.key}-group-${option.group}`}
            variant="caption"
            component="p"
            sx={{ color: "text.secondary", fontWeight: 600, mt: rows.length > 0 ? 0.75 : 0 }}
          >
            {option.group}
          </Typography>,
        );
      }
      previousGroup = option.group ?? previousGroup;
      rows.push(
        <OptionRow
          key={option.key}
          facetKey={facet.key}
          option={option}
          checked={selected.has(option.key)}
          onToggle={() => toggleOption(option.key)}
        />,
      );
    }
    return rows;
  };

  return (
    <Box>
      <Box
        id={toggleId}
        component="button"
        type="button"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-label={accessibleName}
        onClick={() => setExpanded((prev) => !prev)}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          width: "100%",
          border: "none",
          background: "none",
          p: 0,
          py: 1.25,
          cursor: "pointer",
          color: "inherit",
          font: "inherit",
          textAlign: "left",
        }}
      >
        <ChevronRightIcon
          aria-hidden="true"
          fontSize="small"
          sx={{
            color: "text.secondary",
            flexShrink: 0,
            transform: expanded ? "rotate(90deg)" : "none",
            transition: "transform 0.15s ease",
          }}
        />
        <Box
          aria-hidden="true"
          sx={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            backgroundColor: facetColors.main,
            flexShrink: 0,
          }}
        />
        <Typography
          aria-hidden="true"
          variant="overline"
          component="span"
          sx={{ color: "text.primary", flexGrow: 1 }}
        >
          {facet.label}
        </Typography>
        {!expanded && selectedCount > 0 && (
          <Box
            aria-hidden="true"
            sx={{
              minWidth: 18,
              height: 18,
              px: 0.5,
              borderRadius: 999,
              fontSize: "0.6875rem",
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              color: facetColors.onStrong,
              backgroundColor: facetColors.strong,
            }}
          >
            {selectedCount}
          </Box>
        )}
      </Box>

      <FormGroup
        id={listId}
        sx={{
          display: expanded ? "flex" : "none",
          // MUI's FormGroup defaults to `flexWrap: "wrap"` (Root style, see
          // node_modules/@mui/material/FormGroup/FormGroup.js). Combined
          // with `flexDirection: "column"` (also the default), a long list
          // wrapped into a second flex *column* rather than growing
          // downward — reported in #68 as options "starting on the next
          // column after going out of view." Forced to `nowrap` so a group
          // always grows straight down the page instead of sideways; per
          // #68's revised direction there's no per-group height cap or
          // internal scroll any more; the whole panel scrolls as one
          // (see the sidebar's own overflowY in pages/index.js).
          flexWrap: "nowrap",
          pl: 3,
        }}
      >
        {renderOptions()}
      </FormGroup>
    </Box>
  );
}

/**
 * @param {Object} props
 * ...existing facet props...
 * @param {string[]} [props.problemNames] T59 (#134). Forwarded unchanged to
 *   ReductionReachabilityFilter's own `problemNames` prop — every real
 *   problem name currently in the catalog index.
 * @param {Map<string, string>} [props.codeToName] #279. Forwarded to
 *   ReductionReachabilityFilter so its picker finds a problem by its key too.
 * @param {string|null} [props.reachabilitySource] T59 (#134).
 * @param {"oneHop"|"anyHops"} [props.reachabilityMode] T59 (#134).
 * @param {(next: string|null) => void} [props.onReachabilitySourceChange]
 *   T59 (#134).
 * @param {(next: "oneHop"|"anyHops") => void} [props.onReachabilityModeChange]
 *   T59 (#134).
 */
export default function FacetSidebar({
  facetOptions = {},
  selected = {},
  onChange,
  onClearFilters,
  loading = false,
  vocabularyLoading = false,
  problemNames = [],
  codeToName,
  reachabilitySource = null,
  reachabilityMode = "oneHop",
  onReachabilitySourceChange,
  onReachabilityModeChange,
}) {
  const sidebarFacets = TAXONOMY.filter((facet) => facet.sidebar);

  // Total facet options selected across every group, not just the ones
  // currently expanded -- so the count on the button below stays accurate
  // even for a collapsed group's own selections. Omitted from the label
  // entirely at zero: "Clear filters (0)" describes nothing to clear.
  const totalSelectedCount = Object.values(selected).reduce(
    (sum, optionSet) => sum + (optionSet?.size ?? 0),
    0,
  );

  return (
    <Box
      component="nav"
      aria-label="Filter problems"
      sx={{ display: "flex", flexDirection: "column" }}
    >
      {sidebarFacets.map((facet, index) => (
        <Box key={facet.key}>
          {index > 0 && <Divider />}
          <FacetFilterGroup
            facet={facet}
            options={facetOptions[facet.key] ?? null}
            selected={selected[facet.key] ?? new Set()}
            onChange={(next) => onChange(facet.key, next)}
            loading={loading}
            vocabularyLoading={vocabularyLoading}
          />
        </Box>
      ))}
      <Divider sx={{ mt: 1, mb: 2 }} />
      {/* T59 (#134): moved here from above the search bar, per direct
          project-owner instruction — reads as another filter control
          alongside the facet checkboxes rather than a second search input.
          Sits just above "Clear filters" so it's included in the same
          "reset everything" gesture that button already represents. */}
      <ReductionReachabilityFilter
        problemNames={problemNames}
        codeToName={codeToName}
        source={reachabilitySource}
        mode={reachabilityMode}
        onSourceChange={onReachabilitySourceChange}
        onModeChange={onReachabilityModeChange}
        loading={loading}
      />
      <Button
        id="facet-sidebar-clear-filters"
        variant="outlined"
        fullWidth
        sx={{ mt: 2 }}
        onClick={onClearFilters}
      >
        {totalSelectedCount > 0 ? `Clear filters (${totalSelectedCount})` : "Clear filters"}
      </Button>
    </Box>
  );
}
