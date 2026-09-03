/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set to run against a hosted Supabase project; absent runs the local issuer. */
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
