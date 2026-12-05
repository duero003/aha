import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { SupabaseRepo } from "./supabase-repo";
import type { Actor, Deps } from "./service";

/**
 * Adapter between the API routes and your Supabase setup (session 2 / 11).
 * If you already have server helpers, change only the two functions below.
 */
function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export function getDeps(): Deps {
  const db = createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { repo: new SupabaseRepo(db) };
}

export async function getActor(): Promise<Actor & { clientId: string }> {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {
          /* read-only here: API routes in this session never refresh the cookie */
        },
      },
    },
  );
  const { data } = await supabase.auth.getUser();
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const userId = data.user?.id ?? null;
  return { userId, clientId: userId ?? ip };
}
