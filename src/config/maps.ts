export const ACTIVE_MAP_POOL = [
  { key: "ancient", label: "Ancient" },
  { key: "anubis", label: "Anubis" },
  { key: "cache", label: "Cache" },
  { key: "dust2", label: "Dust II" },
  { key: "inferno", label: "Inferno" },
  { key: "mirage", label: "Mirage" },
  { key: "nuke", label: "Nuke" },
] as const;

export const ACTIVE_MAP_POOL_KEYS = ACTIVE_MAP_POOL.map(({ key }) => key);
