import { clerkMiddleware } from "@clerk/nextjs/server";

/**
 * Clerk's request handler: keeps the session cookie fresh and finishes sign-in redirects. It
 * protects no page; the studio works signed out, and the API checks every request itself.
 */
export default clerkMiddleware();

export const config = {
  matcher: [
    // Every page, skipping Next internals and static files unless a query string asks for them.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Route handlers, always.
    "/(api|trpc)(.*)"
  ]
};
