import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const BAAS_URL =
  import.meta.env.VITE_ARIANET_BAAS_URL ||
  (typeof window !== 'undefined' ? (window as unknown as Record<string, string>).__ARIANET_BAAS_URL__ : '') ||
  '';

export const BAAS_ANON_KEY =
  import.meta.env.VITE_ARIANET_BAAS_ANON_KEY ||
  (typeof window !== 'undefined' ? (window as unknown as Record<string, string>).__ARIANET_BAAS_ANON_KEY__ : '') ||
  '';

export const REPORT_ID = 'report-50';
export const STORAGE_BUCKET = 'comment-attachments';

let clientInstance: SupabaseClient | null = null;

export function getBaaSClient(): SupabaseClient | null {
  if (!BAAS_URL || !BAAS_ANON_KEY) return null;
  if (!clientInstance) {
    clientInstance = createClient(BAAS_URL, BAAS_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }
  return clientInstance;
}
