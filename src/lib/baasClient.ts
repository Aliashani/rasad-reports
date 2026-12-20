import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const BAAS_URL = 'https://iij4sp15yug2zg0kewpf.baas.arianet.app';

export const BAAS_ANON_KEY = 'eyJhbGciOiJFUzI1NiIsImtpZCI6ImtfYzQxMWQxNjI2YTdmZTllZiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIxMTMxNjY0ODUsImlhdCI6MTc5NzgwNjQ4NSwiaXNzIjoiaHR0cHM6Ly9paWo0c3AxNXl1ZzJ6ZzBrZXdwZi5iYWFzLmFyaWFuZXQuYXBwL2F1dGgvdjEiLCJyZWYiOiJpaWo0c3AxNXl1ZzJ6ZzBrZXdwZiIsInJvbGUiOiJhbm9uIn0.fPlVrZHg5TkzWiEiAaZxNZy2UHYoTAo6U1UhyYxUgiPUMWbFFK4TtLYx7ZLLmJutpIMeK9xvnuGMcAzD--GUJA';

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
