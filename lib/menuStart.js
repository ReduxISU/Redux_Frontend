/**
 * #359: which item a menu (the Algorithm, the Visualization Type) opens on.
 *
 * 1. The one a link names (`?solver=`, `?viz=`), so shared links open where they were made.
 * 2. Otherwise the one the backend declares as the problem's default (allInfo's `defaultSolver`
 *    / `defaultVisualization`), so the backend alone decides where a problem starts and this
 *    frontend keeps no list of defaults of its own.
 * 3. Otherwise the first: the problem declares none, or declares one this frontend can't draw.
 *
 * The menus list in the backend's (alphabetical) order, so the first is only a fallback: it
 * opened Max Cut on the QAOA picture, which needs the quantum service.
 *
 * @param {Array<{name: string}>} items The menu's items, matched by display name.
 * @param {unknown} linkedName The name a link gave, if any.
 * @param {string|null|undefined} declaredName The backend's declared default's name.
 * @returns {number} The index to open on (0 for an empty menu).
 */
export function menuStartIndex(items, linkedName, declaredName) {
  for (const name of [linkedName, declaredName]) {
    if (typeof name !== "string" || !name) continue;
    const index = items.findIndex((item) => item.name === name);
    if (index !== -1) return index;
  }
  return 0;
}
