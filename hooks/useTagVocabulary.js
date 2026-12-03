// hooks/useTagVocabulary.js
//
// #354: the backend's tag vocabulary (GET /Navigation/TagVocabulary, ReduxISU/Redux#1102),
// fetched once per visit and shared with every page through React context. It is the only
// source of the filters' values and of every tag label and description on this site
// (data/taxonomy.js reads it; there is no frontend copy to fall back on).
//
// `vocabulary` is null until the response arrives, and stays null if the request fails (an
// unreachable backend, or one from before #1102). Callers show a loading state while
// `loading` is true and say the values could not be loaded once it is false with no
// vocabulary; they never show a guessed list. Ground rule 6: a failed request never throws out
// of here.

import { createContext, createElement, useContext, useEffect, useState } from "react";
import { normalizeTagVocabulary } from "../data/taxonomy";
import { REDUX_API_BASE_URL, requestTagVocabulary } from "../lib/redux";

const NOT_LOADED = { vocabulary: null, loading: true, error: null };

const TagVocabularyContext = createContext(NOT_LOADED);

/**
 * Fetches the vocabulary once and hands it to everything below. Wraps every page in
 * pages/_app.js.
 *
 * @param {Object} props
 * @param {string} [props.url] Base API URL (REDUX_API_BASE_URL).
 * @param {React.ReactNode} props.children
 */
export function TagVocabularyProvider({ url = REDUX_API_BASE_URL, children }) {
  const [state, setState] = useState(NOT_LOADED);

  useEffect(() => {
    let cancelled = false;
    requestTagVocabulary(url).then(
      (raw) => {
        if (cancelled) return;
        const vocabulary = normalizeTagVocabulary(raw);
        setState({
          vocabulary,
          loading: false,
          error: vocabulary ? null : new Error("The tag vocabulary came back in an unknown shape."),
        });
      },
      (error) => {
        if (!cancelled) setState({ vocabulary: null, loading: false, error });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  return createElement(TagVocabularyContext.Provider, { value: state }, children);
}

/**
 * @returns {{vocabulary: Object|null, loading: boolean, error: Error|null}} The shared
 *   vocabulary (data/taxonomy.js's normalizeTagVocabulary shape) and its loading state.
 */
export function useTagVocabulary() {
  return useContext(TagVocabularyContext);
}
