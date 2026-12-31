// data/privacyPolicy.js
//
// The Privacy Policy (pages/privacy.js). Adapted from Redux_GUI's approved policy
// (ReduxISU/Redux_GUI#297) to what this site does, which differs: the problem page keeps a changed
// instance in its own address (lib/permalink.js), and more is kept in the visitor's browser.
//
// Keep it true. Change it, with a new version and date, when the site starts to store something
// new in the browser (localStorage), load content from another service, add cookies or analytics,
// or save or send anything else a visitor enters.

import { MAINTAINER_CONTACT_EMAIL, MAINTAINER_NAME } from "./contributeContent";

export const PRIVACY_POLICY_VERSION = "Version 1.0 (Wed, 30 Dec 2026)";

/** Each part of the policy: its heading, and its text as RichParagraph's parts. */
export const PRIVACY_POLICY = [
  {
    key: "tracking",
    heading: "No accounts and no tracking",
    parts: [
      "Redux does not use your information to identify or track you. There are no accounts and no way to log in. We do not use analytics, tracking or advertising services, and Redux itself sets no cookies.",
    ],
  },
  {
    key: "logs",
    heading: "Server logs",
    parts: [
      "Like most websites, the servers that host Redux keep standard access logs. These record details of each request, such as your IP address, the time, the address requested and the address of the page you were on. The hosting providers keep these logs to run and secure the servers.",
    ],
  },
  {
    key: "instances",
    heading: "What you run",
    parts: [
      "When you draw, solve, verify or reduce a problem, the instance you entered is sent to the Redux API, and the result is sent back to your browser. Redux does not save the instance; it is discarded once the result is returned.",
    ],
  },
  {
    key: "address",
    heading: "What goes in the page address",
    parts: [
      "When you change a problem's instance, the page's address changes to include it, so that you can reload, bookmark or share what you see. This means your instance can appear in your browser's history and in the servers' access logs, and anyone you give the address to can see it. A playlist you make works the same way: its title, description and notes are part of its link. Please do not enter anything private in either.",
    ],
  },
  {
    key: "short-links",
    heading: "Short links",
    parts: [
      "A view too big to fit in an address can be shared as a short link instead. When you press Share on one, Redux saves that view (the problem instance and how it is shown) under a short id, with when the link was made and when it expires. Nothing about you is saved with it. Anyone with the link can open the view. A short link stops working about six months after it is made (sharing the same view again extends it), and expired views are then deleted.",
    ],
  },
  {
    key: "limits",
    heading: "Request limits",
    parts: [
      "To limit abuse, Redux counts how many requests come from each IP address over a short time. These counts are kept only in the server's memory and are never saved.",
    ],
  },
  {
    key: "browser",
    heading: "What stays in your browser",
    parts: [
      "Some things are kept in your own browser, using local storage, so the site is as you left it: your light or dark choice, the filters you last used on the problem list, your playlists, how gadgets are marked in reductions, and whether you have seen the opening animation. Redux does not collect them, and clearing your browser's data removes them.",
    ],
  },
  {
    key: "other-services",
    heading: "YouTube and GitHub",
    parts: [
      "Some content comes from other services. The tutorial video on the ",
      { label: "Contribute", href: "/contribute" },
      " page is embedded from YouTube (in its privacy-enhanced mode), and contributor pictures on the ",
      { label: "About Us", href: "/aboutus" },
      " page come from GitHub. When your browser loads them, it sends that service what any web request does, such as your IP address and browser type. If you play the video, YouTube (owned by Google) may also set cookies and collect data under Google's own privacy policy. Redux receives none of that data.",
    ],
  },
  {
    key: "bug-reports",
    heading: "Bug reports",
    parts: [
      "Report a bug opens a new issue on GitHub with the address of the page you were on and your browser type filled in. You can edit or remove them, and nothing is posted until you submit it. Issues on GitHub are public.",
    ],
  },
  {
    key: "contact",
    heading: "Questions",
    parts: [
      `If you have a question about any of this, please contact ${MAINTAINER_NAME} at `,
      { label: MAINTAINER_CONTACT_EMAIL, href: `mailto:${MAINTAINER_CONTACT_EMAIL}` },
      ".",
    ],
  },
];
