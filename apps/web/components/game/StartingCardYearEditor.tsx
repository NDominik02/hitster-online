"use client";

import { useState } from "react";
import type { TimelineCardPublic } from "@/lib/game/types";
import { AppButton } from "../system/AppButton";

interface StartingCardYearEditorProps {
  card: TimelineCardPublic;
  saving?: boolean;
  onSave: (year: number) => Promise<void>;
}

/**
 * A kezdőkártya az aktuális parti saját állapota. Ez a vezérlő ezért csak a
 * játékos saját, egyetlen kezdőkártyája mellett jelenik meg; nem szerkeszti a
 * pakli eredeti kártyaadatát.
 */
export function StartingCardYearEditor({ card, saving = false, onSave }: StartingCardYearEditorProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(card.year));
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    const year = Number.parseInt(value, 10);
    if (!Number.isInteger(year) || year < 1800 || year > 2100) {
      setError("Adj meg egy érvényes évszámot.");
      return;
    }

    setError(null);
    try {
      await onSave(year);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nem sikerült elmenteni az évszámot.");
    }
  }

  if (!open) {
    return (
      <AppButton size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Kezdőkártya évszámának javítása
      </AppButton>
    );
  }

  return (
    <div className="w-full rounded-[var(--radius-card)] border border-border bg-surface-2 p-3">
      <label htmlFor={`starting-card-year-${card.id}`} className="block text-sm font-semibold">
        Kezdőkártya évszáma
      </label>
      <p className="mt-1 text-xs text-text-muted">Csak a saját, mostani játékbeli idővonaladat módosítja.</p>
      <div className="mt-3 flex items-center gap-2">
        <input
          id={`starting-card-year-${card.id}`}
          type="number"
          inputMode="numeric"
          min={1800}
          max={2100}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="w-24 min-h-11 rounded-[var(--radius-button)] border-2 border-border bg-bg px-3 py-2 text-base focus-visible:border-accent"
        />
        <AppButton size="sm" onClick={handleSubmit} disabled={saving || !value}>
          {saving ? "Mentés…" : "Rögzítés"}
        </AppButton>
        <button
          type="button"
          className="text-sm text-text-muted underline"
          onClick={() => {
            setOpen(false);
            setError(null);
            setValue(String(card.year));
          }}
        >
          Mégse
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
