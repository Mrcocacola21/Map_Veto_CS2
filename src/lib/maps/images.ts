import { ACTIVE_MAP_POOL_KEYS } from "@/config/maps";

export type MapImages = Record<string, string>;

/**
 * Artwork shipped in public/maps. This is a static list rather than a
 * filesystem scan because public/ is not available inside serverless
 * functions (e.g. on Vercel). Add an entry here when adding a file; maps
 * without one fall back to the built-in illustrated art.
 */
const MAP_IMAGE_FILES: Readonly<Record<string, string>> = {
  ancient: "/maps/ancient.webp",
  anubis: "/maps/anubis.webp",
  cache: "/maps/cache.webp",
  dust2: "/maps/dust2.webp",
  inferno: "/maps/inferno.webp",
  mirage: "/maps/mirage.webp",
  nuke: "/maps/nuke.webp",
};

export function getMapImages(
  keys: readonly string[] = ACTIVE_MAP_POOL_KEYS,
): MapImages {
  const images: MapImages = {};

  for (const key of keys) {
    const src = MAP_IMAGE_FILES[key];

    if (src) {
      images[key] = src;
    }
  }

  return images;
}
