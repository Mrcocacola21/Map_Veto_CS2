import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

import { MapArt } from "./map-art";

export type MapTileState =
  | "available"
  | "selected-ban"
  | "selected-pick"
  | "banned"
  | "picked"
  | "decider";

type MapTileProps = {
  /** Small label in the top-left corner (who banned / picked). */
  badge?: ReactNode;
  /** Secondary line under the map name. */
  caption?: ReactNode;
  className?: string;
  /** Position in the grid, used to stagger the entrance animation. */
  index?: number;
  imageSrc?: string;
  label: string;
  mapKey: string;
  onSelect?: () => void;
  selectable?: boolean;
  size?: "md" | "sm";
  state: MapTileState;
};

const stateRing: Record<MapTileState, string> = {
  available: "border-white/10",
  banned: "border-destructive/40",
  decider: "border-amber-300/70 ring-1 ring-amber-300/40",
  picked: "border-emerald-400/70 ring-1 ring-emerald-400/40",
  "selected-ban": "border-destructive ring-2 ring-destructive/60",
  "selected-pick": "border-emerald-400 ring-2 ring-emerald-400/60",
};

export function MapTile({
  badge,
  caption,
  className,
  imageSrc,
  index = 0,
  label,
  mapKey,
  onSelect,
  selectable = false,
  size = "md",
  state,
}: MapTileProps) {
  const isBanned = state === "banned";
  const isSelected = state === "selected-ban" || state === "selected-pick";
  const style = { animationDelay: `${index * 45}ms` } as CSSProperties;

  const content = (
    <>
      {/* Artwork: only the picture moves on hover, never the card. */}
      <span
        className={cn(
          "absolute inset-0 transition-[transform,filter] duration-500 ease-out",
          selectable && "group-hover:scale-[1.06]",
          isSelected && "scale-[1.06]",
          isBanned && "brightness-[0.45] grayscale",
        )}
      >
        {imageSrc ? (
          <Image
            alt=""
            className="object-cover"
            fill
            sizes={
              size === "sm"
                ? "(min-width: 640px) 25vw, 50vw"
                : "(min-width: 1024px) 360px, (min-width: 640px) 33vw, 50vw"
            }
            src={imageSrc}
          />
        ) : (
          <MapArt mapKey={mapKey} />
        )}
      </span>

      {/* Readability gradient */}
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent"
      />

      {/* Selection tint */}
      {isSelected ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-0 motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in",
            state === "selected-ban"
              ? "bg-destructive/20"
              : "bg-emerald-400/15",
          )}
        />
      ) : null}

      {/* Ban stamp */}
      {isBanned ? (
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center"
        >
          <span className="-rotate-12 rounded-sm border-2 border-destructive/90 px-2 py-0.5 font-mono text-xs font-bold tracking-[0.25em] text-destructive uppercase motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:zoom-in-150">
            Banned
          </span>
        </span>
      ) : null}

      {badge ? (
        <span className="absolute top-2 left-2 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-white/90 uppercase backdrop-blur-sm motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:slide-in-from-top-1">
          {badge}
        </span>
      ) : null}

      <span className="absolute inset-x-0 bottom-0 px-3 pb-2.5">
        <span
          className={cn(
            "block truncate font-semibold tracking-tight text-white drop-shadow",
            size === "md" ? "text-base" : "text-sm",
            isBanned && "text-white/60 line-through decoration-destructive/80",
          )}
        >
          {label}
        </span>
        {caption ? (
          <span className="mt-0.5 block truncate text-[11px] text-white/75">
            {caption}
          </span>
        ) : null}
      </span>
    </>
  );

  const shared = cn(
    "group relative isolate block overflow-hidden rounded-lg border bg-neutral-900 text-left",
    "transition-[border-color,box-shadow,opacity] duration-300",
    "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:fill-mode-both",
    size === "md" ? "aspect-[16/10]" : "aspect-[16/9]",
    stateRing[state],
    className,
  );

  if (!onSelect) {
    return (
      <div className={shared} style={style}>
        {content}
      </div>
    );
  }

  return (
    <button
      aria-label={label}
      aria-pressed={selectable ? isSelected : undefined}
      className={cn(
        shared,
        "focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none",
        selectable ? "cursor-pointer hover:border-white/40" : "cursor-default",
      )}
      disabled={!selectable}
      onClick={onSelect}
      style={style}
      type="button"
    >
      {content}
    </button>
  );
}
