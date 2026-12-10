"use client";

import { useAuth } from "@clerk/nextjs";
import { useMemo } from "react";

import { API_URL, createApiClient } from "@/lib/api-client";

/** The API client for this page, sending the signed-in user's current session token. */
export const useApiClient = () => {
  const { getToken } = useAuth();
  return useMemo(
    () => createApiClient({ baseUrl: API_URL, getToken: () => getToken() }),
    [getToken]
  );
};
