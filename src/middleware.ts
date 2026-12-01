import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { canAccessPath } from "@/lib/roles";

/** Server-side route protection and role-based module authorization. */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const role = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login") {
    if (role) return NextResponse.redirect(new URL("/command-center", req.url));
    return NextResponse.next();
  }
  if (!role) {
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  if (!canAccessPath(role, pathname)) {
    const url = new URL("/command-center", req.url);
    url.searchParams.set("denied", pathname.slice(1));
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.headers.set("x-regisync-role", role);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|api/health|.*\\.(?:png|svg|jpg|webp|ico|txt)$).*)"],
};
