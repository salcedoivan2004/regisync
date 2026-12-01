import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/shell/portal-shell";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  // Defense in depth: middleware already guards routes; re-verify on the server.
  const role = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!role) redirect("/login");
  return (
    <Suspense>
      <PortalShell role={role}>{children}</PortalShell>
    </Suspense>
  );
}
