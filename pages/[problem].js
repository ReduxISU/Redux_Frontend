// pages/[problem].js
//
// T19 (#28) built the detail shell. #229 (stage 1) turned it into the workbench: NavBar,
// then a title row (the problem name at the far left, its tags on the right; no breadcrumb,
// the site banner handles going back), then components/workbench/Workbench.js filling the
// window with a 20px side margin.
//
// Route sits at the top level (`/{slug}`, not `/catalog/{slug}`) per
// ARCHITECTURE.md's Directory / Route Structure section — this project's
// only job is the catalog.
//
// T26 (#35) real-data wiring: the route segment is the problem's real
// display name (e.g. "3SAT" resolves against Navigation/Batch/allInfo's
// `problemName` field via useProblemDetail), not a fixture-only `slug` --
// the real backend has no slug concept (confirmed: no field on IProblem
// resembles one). Next.js decodes the route segment automatically, so a
// name with spaces or punctuation arrives here already readable; nothing
// further needs decoding. ProblemCatalogCard's own link generation
// (currently `/${problem.slug}` against fixture data) is T25's concern, not
// this page's -- until T25 lands, Home's card links and this resolution
// step are built from two different data sources, a known transient gap
// (see this task's handback summary).
//
// No getStaticProps/getStaticPaths. useRouter().query.problem resolves once
// the router is ready; useProblemDetail then fetches client-side.
//
// Per #6 item 4 / components/StatusIcon.js's isProblemComplete(): an
// "incomplete" (grey-status) problem's detail page is unreachable by
// direct URL, not just hidden from the card grid (TASKLIST.md's T13 entry:
// "the detail page is not accessible (by URL either)"). So a name that
// resolves to a real but incomplete problem renders the same not-found
// state as an unknown name, rather than a half-declared page. Complete means a solver and a
// verifier; a problem with no visualization still opens and says it has no picture.
//
// T29 (#38): a backend error used to fold into that same not-found state
// (see this file's earlier revision) -- as of this task it doesn't. A
// fetch failure and "this name genuinely isn't a real problem" are
// different situations (one says try again later, the other says check the
// URL), and #5's site-wide banner decision applies here exactly as it does
// on Home: BackendUnreachable below renders ErrorBanner instead of
// asserting a "not found" claim the page has no actual basis for while the
// backend is unreachable. Checked before the not-found branch so a real
// fetch failure never gets misreported as "no such problem."
//
// #151: when the route carries `?playlist=<slug>`, a PlaylistRail renders below
// the title row and above the workbench -- see components/PlaylistRail.js's own
// header for why that's a separate piece of UI from the workbench's own state. The rail only renders once the slug names a real
// playlist AND this problem is actually one of its entries; either check failing
// (unknown slug, or a stale/hand-edited link naming a playlist this problem isn't
// in) omits the rail entirely rather than showing broken navigation, per the
// issue's explicit "degrade gracefully" requirement.
//
// #303 (Board G): the page is one centered column under a sticky banner. The title carries an
// (i) whose card holds the problem's description, tags, input and output (infoCards.js
// problemCard; this replaced #229's Details panel), and the one-line description sits under
// it. On phones the ISU logo leaves the banner for a footer at the bottom of the page.
//
// #165: `?playlist=custom` is the self-service path -- resolvePlaylist below
// tries that reserved slug first (decoding the playlist straight out of the
// `p` param via lib/playlistQuery.js) before falling back to a lookup in
// data/playlists.js's hand-authored array. Either branch returns the same
// shape (title/problems/playlistHref/buildProblemHref), so everything below
// this point treats a custom and a hand-authored playlist identically.
//
// #324: the title row ends in Share (components/ShareButton.js), which copies a link to what the
// workbench shows. The workbench builds that link (lib/permalink.js) and hands this page a way to
// ask for it (`shareRef`), so the link has the instance on screen even while the address is still
// catching up with typing.
// ReduxISU/Redux#844: a short link (`?share={id}`, lib/shortLinks.js) is read back from the Redux
// server before the workbench mounts, and its view replaces the address, so the workbench restores
// it the way it restores any link, running nothing by itself (#177). Any other key in a short
// link is ignored. If it can't be read, a notice says why and the page opens on its defaults.
// #327: a Back control sits above the title (components/BackButton.js): back in history when the
// visitor came from another page of this site, else to the problem list.

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import BackButton from "../components/BackButton";
import ErrorBanner from "../components/ErrorBanner";
import NavBar from "../components/NavBar";
import PageTitle from "../components/PageTitle";
import PlaylistRail from "../components/PlaylistRail";
import ShareButton from "../components/ShareButton";
import { isProblemComplete } from "../components/StatusIcon";
import { problemCard } from "../components/workbench/infoCards";
import { COLUMN_MAX_WIDTH, COMPACT_MEDIA, PHONE_MEDIA } from "../components/workbench/layout";
import { InfoButton } from "../components/workbench/TaggedSelect";
import Workbench from "../components/workbench/Workbench";
import { PLAYLISTS } from "../data/playlists";
import { optionLabel } from "../data/taxonomy";
import { useProblemDetail } from "../hooks/useProblemDetail";
import { useTagVocabulary } from "../hooks/useTagVocabulary";
import { buildPlaylistStepQuerySuffix, parseCustomPlaylist } from "../lib/playlistQuery";
import { REDUX_API_BASE_URL } from "../lib/redux";
import { openFailureText, openShareLink, shareIdFrom } from "../lib/shortLinks";

// #165's reserved slug -- see data/playlists.js's own note.
const CUSTOM_PLAYLIST_SLUG = "custom";

/**
 * Resolves `?playlist=<slug>` (and, for the reserved "custom" slug, `?p=...`)
 * into one shape both branches share, so the render below doesn't need to
 * know which kind of playlist it's showing. Returns `null` for no param, an
 * unknown hand-authored slug, or an unparseable custom payload -- all three
 * degrade to "no rail" the same way (see this file's header comment).
 * @param {Object} query router.query
 * @returns {{title: string, problems: {name: string, note?: string, solver?: string, visualization?: string}[], playlistHref: string, buildProblemHref: (entry: {name: string, solver?: string, visualization?: string}) => string}|null}
 */
function resolvePlaylist(query) {
  const playlistSlug = typeof query.playlist === "string" ? query.playlist : null;
  if (!playlistSlug) return null;

  if (playlistSlug === CUSTOM_PLAYLIST_SLUG) {
    const rawPayload = typeof query.p === "string" ? query.p : undefined;
    const custom = parseCustomPlaylist(rawPayload);
    if (!custom) return null;

    // Re-encoding the raw string round-trips to the exact value the link was
    // built with -- no need to re-serialize `custom` itself.
    const encodedPayload = encodeURIComponent(rawPayload);
    return {
      title: custom.title,
      problems: custom.problems,
      playlistHref: `/playlists/custom?p=${encodedPayload}`,
      buildProblemHref: (entry) =>
        `/${encodeURIComponent(entry.name)}?playlist=custom&p=${encodedPayload}${buildPlaylistStepQuerySuffix(entry)}`,
    };
  }

  const playlist = PLAYLISTS.find((candidate) => candidate.slug === playlistSlug);
  if (!playlist) return null;

  return {
    title: playlist.title,
    problems: playlist.problems,
    playlistHref: `/playlists/${playlist.slug}`,
    buildProblemHref: (entry) =>
      `/${encodeURIComponent(entry.name)}?playlist=${encodeURIComponent(playlist.slug)}${buildPlaylistStepQuerySuffix(entry)}`,
  };
}

// Tag row order per the mockup (NP-Complete, then the problem type): complexity
// badges first, then problem type. Chip variant is keyed straight off
// facetKey (`${facetKey}Outlined`), same as ProblemCatalogCard's TagRow
// (components/theme.js registers one outlined/filled pair per facet.key) so
// the colors match the card the visitor clicked through from — but always
// outlined here, since a detail page has no "matched active filter" concept.
// #299: then the Decision / Optimization variant, the same chips the card shows.
const BADGE_FACET_KEYS = ["complexityClass", "problemType", "problemVariant"];

// T29 (#38): `loading` renders a thin indeterminate bar under NavBar --
// this page's own longstanding "render just the chrome rather than guessing"
// choice (see the ProblemDetail component below) already avoids showing any
// wrong content while a fetch is in flight; this only adds a quiet signal
// that something's happening, without changing what that choice guesses.
function PageShell({ children, loading = false, title = null }) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", flex: 1 }}>
      {/* #279: the tab names the problem by its display name. */}
      {title && <PageTitle title={title} />}
      <NavBar sticky />
      {loading && <LinearProgress aria-label="Loading problem" />}
      {children}
    </Box>
  );
}

// T29 (#38): distinct from NotFound -- see this file's header comment for
// why a fetch failure doesn't get folded into "no such problem" any more.
function BackendUnreachable() {
  return (
    <PageShell>
      <Box
        component="main"
        sx={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          gap: 2,
          px: { xs: 3, sm: 5 },
          py: 4,
        }}
      >
        <ErrorBanner />
      </Box>
    </PageShell>
  );
}

function NotFound() {
  return (
    <PageShell>
      <Box
        component="main"
        sx={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 1.5,
          px: 3,
          textAlign: "center",
        }}
      >
        <Typography variant="h1" component="h1">
          Problem not found
        </Typography>
        <Typography variant="body1" sx={{ color: "text.secondary", maxWidth: 480 }}>
          There&rsquo;s no catalogued problem at this address. It may not exist, or its details
          aren&rsquo;t fully declared yet.
        </Typography>
        <Box
          id="not-found-home-link"
          component={Link}
          href="/"
          sx={{ color: "brand.text", fontWeight: 600, mt: 1 }}
        >
          Back to Home
        </Box>
      </Box>
    </PageShell>
  );
}

export default function ProblemDetail() {
  const router = useRouter();
  // #354: tag labels come from the backend's tag vocabulary.
  const { vocabulary } = useTagVocabulary();
  const { problem: routeProblemName } = router.query;
  // #324: the workbench fills this in (useImperativeHandle) with `link()`, the link to share.
  const shareRef = useRef(null);

  // #844: a short link's id, while the address still has one. The workbench waits for it to be
  // read: it takes its selections from the address when it mounts.
  const shareId = router.isReady ? shareIdFrom(router.query) : null;
  // Why the short link didn't open, with the problem it opened on instead: shown while that
  // problem is on screen. Null when it opened (or there was none).
  const [shareNotice, setShareNotice] = useState(null);
  const openedShareRef = useRef(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    // Once per id: React's dev double run, or a new router object, must not read it twice.
    if (!shareId || openedShareRef.current === shareId) return;
    openedShareRef.current = shareId;
    const pathname = router.pathname;
    const fallback = { problem: router.query.problem };
    (async () => {
      let query = fallback;
      let notice = null;
      try {
        query = await openShareLink(REDUX_API_BASE_URL, shareId);
      } catch (error) {
        notice = openFailureText(error);
      }
      if (!mountedRef.current) return;
      setShareNotice(notice ? { problem: query.problem, text: notice } : null);
      await router.replace({ pathname, query }, undefined, { shallow: true });
    })();
  }, [shareId, router]);

  const { problem, loading, error } = useProblemDetail(
    REDUX_API_BASE_URL,
    typeof routeProblemName === "string" ? routeProblemName : null,
  );

  // Before the router hydrates, `query` is empty on every route, and while
  // useProblemDetail's fetch is still in flight — render just the chrome
  // rather than guessing in either case, so a fast unknown-name flash never
  // briefly shows the not-found state for a name that's actually valid, and
  // the page never briefly shows a wrong/empty detail view either.
  // #844: so does a short link, until its view is read and in the address.
  if (!router.isReady || loading || shareId) {
    // `loading={router.isReady}`: this branch is only reached when the
    // router isn't ready yet OR the fetch is in flight -- passing
    // router.isReady through means the progress bar shows in exactly the
    // second case (a real fetch actually happening), not during the
    // pre-hydration moment where nothing's known well enough yet to say
    // "loading" truthfully.
    return <PageShell loading={router.isReady} />;
  }

  // T29 (#38): checked before the not-found branch -- see this file's
  // header comment for why a fetch failure isn't "no such problem."
  if (error) {
    return <BackendUnreachable />;
  }

  if (!problem || !isProblemComplete(problem)) {
    return <NotFound />;
  }

  // #151/#165: `playlist` is only ever a real playlist object once the query
  // names one (hand-authored or custom) AND `problem.name` is actually one of
  // its entries -- see this file's header comment and components/
  // PlaylistRail.js's own for why a stale/hand-edited link renders no rail at
  // all rather than a broken one.
  const playlist = resolvePlaylist(router.query);
  const playlistIndex = playlist
    ? playlist.problems.findIndex((entry) => entry.name === problem.name)
    : -1;

  return (
    <PageShell title={problem.name}>
      <Box
        component="main"
        sx={{
          flex: 1,
          width: "100%",
          maxWidth: COLUMN_MAX_WIDTH,
          mx: "auto",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: 3,
          px: 3,
          pt: 4,
          pb: 8,
          [COMPACT_MEDIA]: { px: 2, pt: 2.5, pb: 6 },
          [PHONE_MEDIA]: { px: 1.5, gap: 2 },
        }}
      >
        <Box component="header" sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
          <BackButton id="problem-back" />
          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "8px 12px",
              minWidth: 0,
            }}
          >
            <Typography variant="h1" component="h1" sx={{ m: 0, overflowWrap: "anywhere" }}>
              {problem.name}
            </Typography>
            <InfoButton
              id="problem-info"
              card={problemCard(problem, vocabulary)}
              placement="above"
              inline
            />
            <Box
              component="ul"
              aria-label="Tags"
              sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", gap: 1 }}
            >
              {BADGE_FACET_KEYS.flatMap((facetKey) =>
                (problem.tags[facetKey] ?? []).map((optionKey) => (
                  <Box component="li" key={`${facetKey}-${optionKey}`}>
                    <Chip
                      size="small"
                      variant={`${facetKey}Outlined`}
                      label={optionLabel(vocabulary, facetKey, optionKey)}
                    />
                  </Box>
                )),
              )}
            </Box>
            <Box sx={{ ml: "auto", flex: "none", maxWidth: "100%" }}>
              <ShareButton id="problem-share" getLink={() => shareRef.current?.link() ?? null} />
            </Box>
          </Box>
          {problem.oneLiner && (
            <Typography
              id="problem-one-liner"
              sx={{ m: 0, fontSize: "1.125rem", color: "ink.text2" }}
            >
              {problem.oneLiner}
            </Typography>
          )}
        </Box>

        {shareNotice && shareNotice.problem === routeProblemName && (
          <Box
            id="problem-share-notice"
            role="status"
            sx={{
              px: 2,
              py: 1.5,
              border: "1px solid",
              borderColor: "border.main",
              borderRadius: "8px",
              backgroundColor: "surface.input",
              color: "text.primary",
              fontSize: "0.9375rem",
            }}
          >
            {shareNotice.text}
          </Box>
        )}

        {playlist && playlistIndex !== -1 && (
          <PlaylistRail
            playlistTitle={playlist.title}
            playlistHref={playlist.playlistHref}
            problems={playlist.problems}
            currentIndex={playlistIndex}
            buildProblemHref={playlist.buildProblemHref}
          />
        )}

        {/* Keyed by name so moving to another problem (a playlist step, for one) starts a
            fresh workbench rather than carrying one problem's instance into the next. */}
        <Workbench key={problem.name} problem={problem} shareRef={shareRef} />
      </Box>
    </PageShell>
  );
}
