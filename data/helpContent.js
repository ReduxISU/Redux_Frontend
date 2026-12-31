// data/helpContent.js
//
// Static link lists for pages/help.js. Ported from Redux_GUI's pages/help/index.js,
// which keeps the same three lists as page-local consts -- pulled into their own data
// file here instead, per ground rule 3 ("no tag label text is written inside a
// component"): the same spirit applies to a static content page's own link labels,
// and it keeps pages/help.js itself to layout, not a list of URLs.

import { API_DOCS_URL } from "../lib/apiDocsUrl";
import { MAINTAINER_CONTACT_EMAIL, MAINTAINER_NAME } from "./contributeContent";

// #385: what visitors and new contributors ask most. Each answer is a list of paragraphs, each
// written as components/RichParagraph.js's parts.
export const FAQ = [
  {
    key: "what-is-redux",
    question: "What is Redux for?",
    answer: [
      [
        "Redux is for learning about and exploring hard computational problems, such as 3SAT, Clique and Graph Coloring. For each problem you can read what it asks, enter your own instance, run different solvers on it, check an answer, and watch many of the solvers work step by step.",
      ],
      [
        "It is free and open source, built by students and faculty at Idaho State University for students, teachers and researchers.",
      ],
    ],
  },
  {
    key: "what-is-a-reduction",
    question: "What is a reduction?",
    answer: [
      [
        "A reduction is a way to turn any instance of one problem into an instance of another, quickly, so that both have the same yes or no answer. For example, a 3SAT formula can be turned into a graph that has a large enough clique exactly when the formula can be satisfied.",
      ],
      [
        "If problem A reduces to problem B, then a fast way to solve B would also solve A, so B is at least as hard as A. Reductions like this are how most NP-complete problems were shown to be that hard.",
      ],
      [
        "To try one, open a problem and choose Reduce. The ",
        { label: "Reductions", href: "/reduction-graph" },
        " page shows how the problems connect.",
      ],
    ],
  },
  {
    key: "why-refused",
    question: "Why was my run refused or stopped?",
    answer: [
      [
        "Many of these problems have no known fast solution, so the work can grow enormously as the instance gets bigger. Before a run starts, Redux estimates the work from the size of your instance and the solver's Big-O. If the solver could not finish in the time allowed, Redux refuses the run right away instead of making you wait.",
      ],
      [
        "Some runs start but are stopped because they reach the time or memory limit. If the server is busy with other runs, wait a moment and try again.",
      ],
      [
        "Otherwise, try a smaller instance or a different solver. Some solvers handle much bigger instances than others, though some of those may miss an answer or give one that is good but not the best.",
      ],
    ],
  },
  {
    key: "is-it-saved",
    question: "Is what I enter saved?",
    answer: [
      [
        "Redux doesn't save the instances you run, but a changed instance becomes part of the page's address, so don't enter anything private. If you share a view that is too big for a link, that view is saved for about six months. The ",
        { label: "Privacy Policy", href: "/contribute#privacy-policy" },
        " has the details.",
      ],
    ],
  },
  {
    key: "report-a-problem",
    question: "How do I report a problem?",
    answer: [
      [
        "Use the Report a bug button at the top of any page (on a phone it is the bug icon). It opens a GitHub issue with the page and your browser already filled in, so you only add what happened. You need a free GitHub account.",
      ],
      [
        `Without one, email ${MAINTAINER_NAME} at `,
        { label: MAINTAINER_CONTACT_EMAIL, href: `mailto:${MAINTAINER_CONTACT_EMAIL}` },
        ".",
      ],
    ],
  },
  {
    key: "how-to-contribute",
    question: "How can I contribute?",
    answer: [
      [
        "You can add a problem, solver, verifier, reduction or visualization, fix a bug, or improve the documentation. Start with the ",
        { label: "Contribute", href: "/contribute" },
        " page, then follow the ",
        {
          label: "step-by-step guides",
          href: "https://github.com/ReduxISU/Redux/blob/CSharpAPI/Documentation/guides/README.md",
        },
        " on GitHub.",
      ],
    ],
  },
];

// Nested one level under "Complexity class" -- its `children` render as a sub-list
// indented under it.
export const BACKGROUND_READING_LINKS = [
  { label: "Computational problem", url: "https://en.wikipedia.org/wiki/Computational_problem" },
  { label: "Algorithm", url: "https://en.wikipedia.org/wiki/Algorithm" },
  { label: "List of algorithms", url: "https://en.wikipedia.org/wiki/List_of_algorithms" },
  {
    label: "Complexity class",
    url: "https://en.wikipedia.org/wiki/Complexity_class",
    children: [
      { label: "P (complexity)", url: "https://en.wikipedia.org/wiki/P_(complexity)" },
      { label: "NP (complexity)", url: "https://en.wikipedia.org/wiki/NP_(complexity)" },
      { label: "NP-hardness", url: "https://en.wikipedia.org/wiki/NP-hardness" },
      { label: "NP-completeness", url: "https://en.wikipedia.org/wiki/NP-completeness" },
      {
        label: "Karp's 21 NP-complete problems",
        url: "https://en.wikipedia.org/wiki/Karp%27s_21_NP-complete_problems",
      },
      {
        label: "List of NP-complete problems",
        url: "https://en.wikipedia.org/wiki/List_of_NP-complete_problems",
      },
    ],
  },
  { label: "Many-one reduction", url: "https://en.wikipedia.org/wiki/Many-one_reduction" },
  {
    label: "Approximation algorithm",
    url: "https://en.wikipedia.org/wiki/Approximation_algorithm",
  },
];

export const ACCESS_LINKS = [{ label: "RESTful API", url: API_DOCS_URL }];

export const LEARN_MORE_LINKS = [
  { label: "GitHub", url: "https://github.com/ReduxISU/" },
  {
    label: "Karp's 21 NP-Complete Problems",
    url: "https://cgi.di.uoa.gr/~sgk/teaching/grad/handouts/karp.pdf",
  },
  {
    label: "Redux GUI Documentation",
    url: "https://github.com/ReduxISU/Redux_GUI/blob/ReduxAPI_GUI/Documentation/index.md",
  },
  {
    label: "Redux Backend Documentation",
    url: "https://github.com/ReduxISU/Redux/blob/CSharpAPI/Documentation/index.md",
  },
];
