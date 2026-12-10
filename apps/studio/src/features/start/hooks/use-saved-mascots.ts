"use client";

import type { SavedMascot } from "@/lib/mascot-repository";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";

import { mascotRepository } from "@/lib/local-mascot-repository";
import { useMascotDispatch } from "@/lib/mascot-store";
import { useApiClient } from "@/lib/use-api-client";

/**
 * The library on the start screen, newest first (null until read). Signed in, it is the account's
 * mascots from the API; signed out, this browser's saved mascots. `remove` is only for the
 * browser's library for now: deleting from the account arrives with `DELETE /mascots/:id`.
 */
export const useSavedMascots = () => {
  const [mascots, setMascots] = useState<SavedMascot[] | null>(null);
  const { isLoaded, isSignedIn } = useAuth();
  const api = useApiClient();
  const dispatch = useMascotDispatch();

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;
    const load = isSignedIn
      ? api.mascots.$get().then(async res => (res.ok ? (await res.json()).mascots : []))
      : mascotRepository.list();
    void load
      // The API being down shouldn't break the start screen; it just shows no library.
      .catch(() => [])
      .then(list => {
        if (!cancelled) setMascots(list);
      });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, api]);

  const remove = isSignedIn
    ? undefined
    : async (id: string) => {
        await mascotRepository.remove(id);
        // If the editor still holds it, close it so a later edit can't save it back.
        dispatch({ type: "close", id });
        setMascots(await mascotRepository.list());
      };

  return { mascots, remove };
};
