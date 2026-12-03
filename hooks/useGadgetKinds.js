// hooks/useGadgetKinds.js
//
// #1104: the backend's gadget kinds (GET /Navigation/GadgetKinds, ReduxISU/Redux#1104): what
// each kind of gadget is called, its one-line explanation, and the order the Gadgets section
// lists them in. The only source of those on this site; there is no frontend copy to fall back
// on (data/gadgetKinds.js holds only the page's own wording around them).
//
// The request goes out once per visit (lib/redux cachedRequest); a component mounted after it
// has answered starts with the kinds already there instead of flashing the loading state.
// `kinds` is null while loading, and stays null if the request fails (an unreachable backend, or
// one from before #1104): lib/gadgets.js then lists the gadgets under one neutral heading and
// calls a kind just "gadget". Ground rule 6: a failed request never throws out of here.

import { useEffect, useState } from "react";
import { normalizeGadgetKinds } from "../lib/gadgets";
import { REDUX_API_BASE_URL, requestGadgetKinds } from "../lib/redux";

/** The kinds already loaded, by base URL, so later mounts start with them. */
const loaded = new Map();

const NOT_LOADED = { kinds: null, loading: true };

/**
 * @param {string} [url] Base API URL (REDUX_API_BASE_URL).
 * @returns {{kinds: {kind: string, label: string, about: string}[]|null, loading: boolean}}
 *   The kinds in display order (lib/gadgets.js normalizeGadgetKinds), or null while loading or
 *   after a failure.
 */
export function useGadgetKinds(url = REDUX_API_BASE_URL) {
  const [state, setState] = useState(NOT_LOADED);

  useEffect(() => {
    if (loaded.has(url)) return undefined;
    let cancelled = false;
    requestGadgetKinds(url).then(
      (raw) => {
        const kinds = normalizeGadgetKinds(raw);
        if (kinds) loaded.set(url, kinds);
        if (!cancelled) setState({ kinds, loading: false });
      },
      () => {
        if (!cancelled) setState({ kinds: null, loading: false });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  const known = loaded.get(url);
  return known ? { kinds: known, loading: false } : state;
}
