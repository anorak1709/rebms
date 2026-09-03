import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

/**
 * The identity provider, or null when no project is configured.
 *
 * Null is a supported state, not a failure: without a project the stack falls
 * back to the local token issuer so the whole application still runs on a
 * laptop with nothing to sign up for. The API makes the same choice through
 * AUTH_MODE, and the two have to agree.
 *
 * The anon key is public by design — it identifies the project, and every row
 * it can reach is guarded server-side. It is not a secret being leaked.
 */
export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          // The confirmation email returns here with the session in the URL.
          detectSessionInUrl: true,
        },
      })
    : null;

export const hostedAuth = supabase !== null;
