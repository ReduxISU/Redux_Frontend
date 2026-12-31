// data/contributeContent.js
//
// Static content for pages/contribute.js. Ported from Redux_GUI's
// pages/contribute/index.js. See data/helpContent.js's header for why this lives in
// its own file rather than as page-local consts.

import { API_DOCS_URL } from "../lib/apiDocsUrl";

export const CONTRIBUTION_STEPS = [
  "Creating a fork of the appropriate repository, front end or back end",
  "Getting Redux running locally for development and testing",
  "Downloading, editing, and integrating templates",
  "Submitting a successful pull request",
];

export const HELPFUL_LINKS = [
  { label: "GitHub", url: "https://github.com/ReduxISU/" },
  { label: "Swagger", url: API_DOCS_URL },
];

export const TUTORIAL_VIDEO = {
  title: "Redux Setup Tutorial",
  // YouTube's privacy-enhanced address: no cookies unless the video is played (the Privacy Policy,
  // data/privacyPolicy.js, says so).
  embedUrl: "https://www.youtube-nocookie.com/embed/9vTl522tyhU",
};

export const MAINTAINER_CONTACT_EMAIL = "bodipaul@isu.edu";
export const MAINTAINER_NAME = "Dr. Paul Bodily";
