import type { ReactNode } from "react";

/**
 * Original stylised artwork for each map, used when no image is provided in
 * public/maps/<key>.(webp|jpg|png). Each scene is a sky gradient, a sun and a
 * silhouette that hints at the map's setting.
 */
type Scene = {
  ground: string;
  horizon: string;
  silhouette: ReactNode;
  sky: [string, string];
  sun: string;
};

const SCENES: Record<string, Scene> = {
  ancient: {
    ground: "#0b2a22",
    horizon: "#1d5a46",
    sky: ["#0f3b36", "#5fa58a"],
    sun: "#d9f2c4",
    silhouette: (
      <>
        <path d="M44 90V70h8v-8h8v-8h8v-8h24v8h8v8h8v8h8v20Z" />
        <path d="M74 46v-6h12v6Z" />
        <path d="M0 90V72c8-10 18-8 24-2 6-10 18-10 22 0v20Z" />
        <path d="M120 90V74c6-12 18-12 24-4 6-6 14-4 16 2v18Z" />
      </>
    ),
  },
  anubis: {
    ground: "#3a2a12",
    horizon: "#a57b3c",
    sky: ["#1f5f73", "#e8c98c"],
    sun: "#fff4d6",
    silhouette: (
      <>
        <path d="M40 90V52l6-4h28l6 4v38h-14V66h-12v24Z" />
        <path d="M88 90V60l4-4h20l4 4v30Z" />
        <path d="M128 90V40l3-8 3 8v50Z" />
        <path d="M0 90v-6h160v6Z" />
      </>
    ),
  },
  cache: {
    ground: "#1d2320",
    horizon: "#4c5a4f",
    sky: ["#3c4a52", "#a9b39a"],
    sun: "#f3efd9",
    silhouette: (
      <>
        <circle
          cx="122"
          cy="46"
          fill="none"
          r="22"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M122 24v44M100 46h44M106 30l32 32M138 30l-32 32"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <path d="M116 90l6-22 6 22Z" />
        <path d="M8 90V58h40v32Z" />
        <path d="M52 90V66l18-12 18 12v24Z" />
        <path d="M10 62h36M10 68h36" stroke="#00000040" strokeWidth="1" />
      </>
    ),
  },
  dust2: {
    ground: "#4a3218",
    horizon: "#b8874c",
    sky: ["#c9864a", "#f5d9a8"],
    sun: "#fff3dc",
    silhouette: (
      <>
        <path d="M0 90V58h34v32Z" />
        <path d="M34 90V64h40v26H60V76a6 6 0 0 0-12 0v14Z" />
        <path d="M86 90V44h20v46Z" />
        <path d="M84 44h24v-4H84Z" />
        <path d="M106 90V62h54v28Z" />
      </>
    ),
  },
  inferno: {
    ground: "#2a120d",
    horizon: "#7a3322",
    sky: ["#5a1f2b", "#f08a4b"],
    sun: "#ffd8a8",
    silhouette: (
      <>
        <path d="M70 90V40l10-16 10 16v50Z" />
        <path d="M76 52h8v8h-8Z" fill="#00000055" />
        <path d="M0 90V66l14-8 14 8v24Z" />
        <path d="M28 90V70l16-10 16 10v20Z" />
        <path d="M96 90V64l16-10 16 10v26Z" />
        <path d="M128 90V70l16-8 16 8v20Z" />
      </>
    ),
  },
  mirage: {
    ground: "#3d2c14",
    horizon: "#9e7440",
    sky: ["#2d5d8a", "#f2c879"],
    sun: "#fff1cf",
    silhouette: (
      <>
        <path d="M46 90V62h44v28Z" />
        <path d="M48 62a20 20 0 0 1 40 0Z" />
        <path d="M66 42v-6h4v6Z" />
        <path d="M104 90V30l4-6 4 6v60Z" />
        <path d="M0 90V70h40v20H32V80a4 4 0 0 0-8 0v10h-8V80a4 4 0 0 0-8 0v10Z" />
        <path d="M118 90V72h42v18Z" />
      </>
    ),
  },
  nuke: {
    ground: "#141c26",
    horizon: "#3d5068",
    sky: ["#1b2a3f", "#8fb0cf"],
    sun: "#eaf4ff",
    silhouette: (
      <>
        <path d="M24 90c6-16 6-30 2-46h32c-4 16-4 30 2 46Z" />
        <path d="M84 90V56h48v34Z" />
        <path d="M100 56V40h16v16Z" />
        <path d="M132 90V64h28v26Z" />
        <path d="M0 90v-6h160v6Z" />
      </>
    ),
  },
};

const FALLBACK: Scene = {
  ground: "#18181b",
  horizon: "#3f3f46",
  sky: ["#27272a", "#71717a"],
  sun: "#e4e4e7",
  silhouette: <path d="M0 90V70h160v20Z" />,
};

export function MapArt({ mapKey }: { mapKey: string }) {
  const scene = SCENES[mapKey] ?? FALLBACK;
  const gradientId = `sky-${mapKey}`;

  return (
    <svg
      aria-hidden="true"
      className="size-full"
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 160 90"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={scene.sky[0]} />
          <stop offset="1" stopColor={scene.sky[1]} />
        </linearGradient>
      </defs>
      <rect fill={`url(#${gradientId})`} height="90" width="160" />
      <circle cx="136" cy="22" fill={scene.sun} opacity="0.6" r="9" />
      <circle cx="136" cy="22" fill={scene.sun} opacity="0.15" r="18" />
      <path
        d="M0 78c40-6 80-6 160 0v12H0Z"
        fill={scene.horizon}
        opacity="0.8"
      />
      <g color={scene.ground} fill={scene.ground}>
        {scene.silhouette}
      </g>
    </svg>
  );
}
