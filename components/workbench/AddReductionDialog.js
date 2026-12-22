// components/workbench/AddReductionDialog.js
//
// #384: "Add a reduction to…", for contributors. The Reduce to dropdown lists only reductions that
// exist (Redux_GUI#46), so a contributor who wants to write a new one picks its target here instead:
// any other problem, by lib/reductionSuggestions.js's rule (an NP-complete or NP-hard problem is not
// offered targets in P). The dialog then hands over Redux's starter file for the reduction and the
// guide to finishing it. It never runs anything and never adds the pick to the real targets, so a
// visitor is not offered a reduction that does not exist.

import CloseIcon from "@mui/icons-material/Close";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useMemo, useState } from "react";
import {
  ADDING_A_REDUCTION_GUIDE,
  reductionSuggestions,
  reductionTemplateUrl,
} from "../../lib/reductionSuggestions";
import { thinScrollbarSx } from "../theme";
import { secondaryButtonSx } from "./layout";

/**
 * @param {Object} props
 * @param {string} props.idPrefix Prefixes every id rendered here.
 * @param {boolean} props.open The Workbench mounts this only while it is open, so each opening
 *   starts with nothing picked.
 * @param {() => void} props.onClose
 * @param {{key: string, name: string, tags?: {complexityClass?: string[]},
 *   allProblems?: {key: string, name: string, complexityClass?: string[]}[]}} props.problem
 * @param {string[]} props.existingTargets Names of the problems this one already reduces to.
 */
export default function AddReductionDialog({ idPrefix, open, onClose, problem, existingTargets }) {
  const id = `${idPrefix}-add-reduction`;
  const { options, hiddenCount } = useMemo(
    () =>
      reductionSuggestions(
        { key: problem.key, complexityClass: problem.tags?.complexityClass },
        problem.allProblems ?? [],
        new Set(existingTargets),
      ),
    [problem.key, problem.tags, problem.allProblems, existingTargets],
  );
  // What the hidden-problems note calls this problem: its own hard class.
  const hardClass = (problem.tags?.complexityClass ?? []).includes("npComplete")
    ? "NP-complete"
    : "NP-hard";
  const [target, setTarget] = useState(null);
  const [name, setName] = useState("");

  const reductionName = name.trim() || (target ? `${problem.key} to ${target.key}` : "");

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth aria-labelledby={`${id}-title`}>
      <DialogTitle id={`${id}-title`} sx={{ display: "flex", alignItems: "center", gap: 2 }}>
        <Box component="span" sx={{ flex: 1 }}>
          Add a reduction from {problem.name}
        </Box>
        <IconButton id={`${id}-close`} aria-label="Close" onClick={onClose}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ borderColor: "divider", ...thinScrollbarSx }}>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            For contributors: pick the problem a new reduction should go to, and download a starter
            file for it. Nothing runs here, and the Reduce to list keeps showing only reductions
            Redux already has.
          </Typography>
          <Autocomplete
            id={`${id}-target`}
            options={options}
            value={target}
            onChange={(_event, next) => setTarget(next)}
            getOptionLabel={(option) => option.name}
            isOptionEqualToValue={(option, value) => option.key === value.key}
            size="small"
            slotProps={{ listbox: { sx: thinScrollbarSx } }}
            renderOption={(props, option) => {
              const { key, ...rest } = props;
              return (
                <Box component="li" key={key} {...rest} sx={{ gap: 1 }}>
                  <span>{option.name}</span>
                  {option.existing && (
                    <Box component="span" sx={{ color: "text.secondary", fontSize: "0.8125rem" }}>
                      (already has a reduction)
                    </Box>
                  )}
                </Box>
              );
            }}
            renderInput={(params) => (
              <TextField {...params} label="Reduce to" placeholder="Pick any other problem" />
            )}
          />
          {hiddenCount > 0 && (
            <Typography id={`${id}-hidden`} variant="body2" sx={{ color: "text.secondary" }}>
              {hiddenCount === 1 ? "One problem in P is" : `${hiddenCount} problems in P are`} not
              listed: {problem.name} is {hardClass}, and a polynomial reduction from it to a problem
              in P would prove P = NP.
            </Typography>
          )}
          <TextField
            id={`${id}-name`}
            label="Reduction name"
            size="small"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={target ? `${problem.key} to ${target.key}` : "e.g. Karp's reduction"}
            helperText="Names the class in the starter file, so start it with a letter."
          />
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
            <Box
              component={target ? "a" : "button"}
              id={`${id}-download`}
              {...(target
                ? {
                    href: reductionTemplateUrl(problem.key, target.key, reductionName),
                    download: true,
                  }
                : { type: "button", disabled: true })}
              sx={{
                ...secondaryButtonSx,
                display: "inline-flex",
                alignItems: "center",
                textDecoration: "none",
              }}
            >
              Download the starter file
            </Box>
            {!target && (
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                Pick a problem first.
              </Typography>
            )}
          </Box>
          <Typography variant="body2" id={`${id}-guides`}>
            Then follow{" "}
            <Link href={ADDING_A_REDUCTION_GUIDE} target="_blank" rel="noopener noreferrer">
              the guide to adding a reduction
            </Link>{" "}
            and the{" "}
            <Link component={NextLink} href="/contribute">
              Contribute page
            </Link>{" "}
            to finish it and send it in.
          </Typography>
        </Box>
      </DialogContent>
    </Dialog>
  );
}
