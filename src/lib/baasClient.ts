import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const BAAS_URL = 'https://iij4sp15yug2zg0kewpf.baas.arianet.app';

export const BAAS_ANON_KEY = 'YOUR_ANON_KEY_HERE';

export const REPORT_ID = 'report-50';
export const STORAGE_BUCKET = 'comment-attachments';

let clientInstance: SupabaseClient | null = null;

export function getBaasClient(): SupabaseClient | null {
  if (!BAAS_URL || !BAAS_ANON_KEY || BAAS_ANON_KEY === 'YOUR_ANON_KEY_HERE') return null;
  if (!clientInstance) {
    clientInstance = createClient(BAAS_URL, BAAS_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }
  return clientInstance;
}
