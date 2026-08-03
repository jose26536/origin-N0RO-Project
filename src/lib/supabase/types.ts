/**
 * Database types for the production Supabase project.
 * Replace / extend via `supabase gen types typescript` when the schema is managed in Supabase.
 * Prisma remains the ORM for application tables; this typing covers Auth + Supabase client surfaces.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type SupabaseEnv = {
  url: string;
  anonKey: string;
  serviceRoleKey?: string;
};
