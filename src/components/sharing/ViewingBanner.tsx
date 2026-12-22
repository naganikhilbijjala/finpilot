import { exitSharedPortfolio } from "@/app/(dashboard)/admin/shared/actions";

/** Pinned to the top while the admin views someone's shared portfolio, so it's never mistaken for their own. */
export function ViewingBanner({ email }: { email: string }) {
  return (
    <div
      role="status"
      className="sticky top-0 z-40 flex h-10 items-center justify-center gap-3 bg-amber-400 px-4 text-sm text-amber-950 shadow-sm"
    >
      <span className="truncate">
        Viewing <span className="font-semibold">{email}</span>&apos;s portfolio (shared with you, read-only)
      </span>
      <form action={exitSharedPortfolio}>
        <button
          type="submit"
          className="shrink-0 rounded-lg bg-amber-950/90 px-3 py-1 text-xs font-semibold text-white transition hover:bg-amber-950 active:scale-95"
        >
          Exit
        </button>
      </form>
    </div>
  );
}
