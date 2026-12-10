import Link from "next/link";

import { AccountControl } from "@/components/layout/account-control";

/** Top bar on every screen: the wordmark, and the account control at the right end. */
export const AppHeader = () => (
  <header className="flex h-14 items-center gap-4 border-b border-line px-6">
    <Link href="/" className="font-mono text-[15px] font-semibold">
      OpenMascot
    </Link>
    <AccountControl />
  </header>
);
