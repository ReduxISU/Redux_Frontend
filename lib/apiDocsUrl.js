// The Redux API's Swagger page, linked from the Help and Contribute pages. Set NEXT_PUBLIC_REDUX_API_DOCS_URL to point a
// deployment at its own API (Redux #143); the same setting and default as Redux_GUI. NEXT_PUBLIC_ variables are read at
// build time, so changing it takes a rebuild. It is a separate setting from REDUX_BASE_URL, which the server reads and
// which may be an address only the server can reach (such as a Docker network name).
export const API_DOCS_URL =
  process.env.NEXT_PUBLIC_REDUX_API_DOCS_URL ||
  "https://api.redux.portneuf.cose.isu.edu/swagger/index.html";
