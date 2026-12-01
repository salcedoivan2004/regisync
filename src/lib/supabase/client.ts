import { createBrowserClient } from "@supabase/ssr";

/**
 * Supabase browser client. Only created when public env vars are configured;
 * otherwise REGISYNC runs in its clearly labeled persistent demo mode.
 */
export function supabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export function createSupabaseBrowserClient() {
  if (!supabaseConfigured()) return null;
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
