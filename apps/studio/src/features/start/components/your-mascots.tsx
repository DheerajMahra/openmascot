"use client";

import { SectionLabel } from "@/components/ui/section-label";
import { MascotRow } from "@/features/start/components/mascot-row";
import { useSavedMascots } from "@/features/start/hooks/use-saved-mascots";

/** The library: the account's mascots, or this browser's when signed out. Hidden while empty. */
export const YourMascots = () => {
  const { mascots, remove } = useSavedMascots();
  if (!mascots?.length) return null;

  return (
    <section aria-labelledby="your-mascots" className="flex flex-col gap-3">
      <SectionLabel id="your-mascots">Your mascots</SectionLabel>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {mascots.map(mascot => (
          <li key={mascot.doc.id}>
            <MascotRow
              mascot={mascot}
              onDelete={remove ? () => void remove(mascot.doc.id) : undefined}
            />
          </li>
        ))}
      </ul>
    </section>
  );
};
