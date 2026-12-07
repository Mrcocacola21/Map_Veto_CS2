import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-20">
      <section className="w-full max-w-xl border-l border-primary/40 pl-6 sm:pl-8">
        <p className="mb-4 font-mono text-xs font-medium tracking-[0.2em] text-muted-foreground uppercase">
          Match control
        </p>
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          CS2 Map Veto
        </h1>
        <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground sm:text-lg">
          Professional map veto tool for competitive matches.
        </p>
        <Link
          className="mt-8 inline-flex h-9 items-center justify-center rounded-lg bg-primary px-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          href="/create"
        >
          Create Lobby
        </Link>
        <p className="mt-8 font-mono text-xs tracking-wide text-muted-foreground">
          BO1 &amp; BO3 <span aria-hidden="true">•</span> Real-time{" "}
          <span aria-hidden="true">•</span> Captain &amp; Observer modes
        </p>
      </section>
    </main>
  );
}
