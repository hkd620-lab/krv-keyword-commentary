import { findVisuals } from "../features/bible-visuals/index.js";

// Pages and the offline shell need the same runtime modules and licensed media.
export const researchAssets = [
  "features/verse-research/data.js",
  "features/verse-research/index.js",
  "features/verse-research/resources.js",
  "features/verse-research/verse-research.css",
  "features/bible-lexicon/index.js",
  "features/bible-lexicon/catalog.js",
  "features/bible-visuals/index.js",
  "features/bible-visuals/gallery.js",
  "features/bible-visuals/catalog.js",
  ...new Set(findVisuals().flatMap(({ media }) =>
    media.map(({ file }) => `features/bible-visuals/assets/${file}`),
  )),
];
