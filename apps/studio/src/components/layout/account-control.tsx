"use client";

import { SignInButton, useClerk, useUser } from "@clerk/nextjs";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

/**
 * The right end of the top bar, on every screen: **Sign in** when signed out, the avatar and its
 * menu (name, email, Sign out) when signed in. Until Clerk has loaded it holds the space, so the
 * bar doesn't jump.
 */
export const AccountControl = () => {
  const { isLoaded, isSignedIn, user } = useUser();
  const { signOut } = useClerk();

  if (!isLoaded) return <span aria-hidden className="ml-auto h-8 w-8" />;

  if (!isSignedIn) {
    return (
      <SignInButton mode="modal">
        <Button className="ml-auto">Sign in</Button>
      </SignInButton>
    );
  }

  const name = user.fullName ?? user.username ?? "Your account";
  const email = user.primaryEmailAddress?.emailAddress;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="ml-auto flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-line p-0 transition-colors hover:border-clay focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay"
      >
        {/* Clerk serves the avatar (a generated one when the account has no photo), already sized. */}
        {/* oxlint-disable-next-line next/no-img-element -- a 32px avatar from Clerk's CDN */}
        <img src={user.imageUrl} alt="" width={32} height={32} className="h-full w-full" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <div className="flex flex-col gap-0.5 px-1.5 py-1.5">
          <span className="truncate text-[13px] font-medium text-ink">{name}</span>
          {email ? <span className="truncate text-xs text-muted">{email}</span> : null}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void signOut({ redirectUrl: "/" })}>
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
