"use client";

import { useActionState, useTransition, useState } from "react";
import { removeBrokerageKey, saveBrokerageKey, type KeyState } from "@/app/(dashboard)/settings/brokerage/actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Notice } from "@/components/ui/Notice";

export function BrokerageKeyForm({ hasSavedKey }: { hasSavedKey: boolean }) {
  const [state, action, pending] = useActionState<KeyState | null, FormData>(saveBrokerageKey, null);
  const [removed, setRemoved] = useState<KeyState | null>(null);
  const [removing, startRemove] = useTransition();
  const shown = removed ?? state;

  return (
    <div className="space-y-4">
      {/* The inputs are uncontrolled and the form resets after each submit, so the key never lingers on the page. */}
      <form action={action} onSubmit={() => setRemoved(null)} className="space-y-4" autoComplete="off">
        <Input name="clientId" label="Client ID" required spellCheck={false} autoComplete="off" />
        <Input
          name="consumerKey"
          type="password"
          label="Consumer key"
          required
          spellCheck={false}
          autoComplete="new-password"
          helperText="Checked with SnapTrade, then encrypted before it's saved. It's never shown again."
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={pending} disabled={pending || removing}>
            {hasSavedKey ? "Replace key" : "Save and connect"}
          </Button>
          {hasSavedKey && (
            <Button
              type="button"
              variant="outline"
              disabled={pending || removing}
              loading={removing}
              onClick={() => {
                if (!confirm("Remove your SnapTrade key from this app?")) return;
                startRemove(async () => setRemoved(await removeBrokerageKey()));
              }}
            >
              Remove key
            </Button>
          )}
        </div>
      </form>
      {shown && <Notice tone={shown.ok ? "info" : "error"}>{shown.message}</Notice>}
    </div>
  );
}
