// lib/supabase/server.ts
import { createServerClient } from "@supabase/ssr";
import { type SupabaseClient as SupabaseClientJS } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "../database.types";
import { cache } from "react";

export const createClient = cache(async () => {
  const cookieStore = await cookies();

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: any }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing
            // user sessions.
          }
        },
      },
    }
  ) as unknown as SupabaseClientJS<Database>; // Cast to fix type mismatch

  return supabase;
});

// Export types
export type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
export type { Database } from "../database.types";
