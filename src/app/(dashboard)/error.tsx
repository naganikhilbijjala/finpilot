"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

/** Any page in the app that crashes shows this instead of a blank screen. */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl space-y-4 py-10">
      <Notice tone="error">
        <p className="font-semibold">Something went wrong on this page.</p>
        <p className="mt-1">
          If the app was just updated, reloading usually fixes it.
          {error.digest && (
            <>
              {" "}
              Error reference: <code>{error.digest}</code>
            </>
          )}
        </p>
      </Notice>
      <div className="flex gap-3">
        <Button onClick={() => window.location.reload()}>Reload page</Button>
        <Button variant="outline" onClick={reset}>
          Try again
        </Button>
      </div>
    </div>
  );
}
