"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import { canAccessPath } from "@/lib/roles";

const RoleSchema = z.enum(["registrar", "cashier", "supervisor", "admin"]);

async function setSession(role: z.infer<typeof RoleSchema>) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await signSession(role), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 12 * 3600,
  });
}

export async function signIn(formData: FormData) {
  const role = RoleSchema.safeParse(formData.get("role"));
  if (!role.success) redirect("/login?error=role");
  await setSession(role.data);
  const next = String(formData.get("next") ?? "");
  const safeNext = next.startsWith("/") && !next.startsWith("//") && canAccessPath(role.data, next) ? next : "/command-center";
  redirect(safeNext);
}

/** Demo-mode role switch used by presenters to show separation of duties. */
export async function switchRole(role: string) {
  const parsed = RoleSchema.safeParse(role);
  if (!parsed.success) return { ok: false as const };
  await setSession(parsed.data);
  return { ok: true as const, role: parsed.data };
}

export async function signOut() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
