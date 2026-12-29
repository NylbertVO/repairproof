// RepairProof Supabase Edge Function: get-public-evidence-urls
// Validates an unguessable customer tracking token against SHA-256 hashes in
// job_tracking_tokens and issues short-lived signed URLs ONLY for photos where
// is_customer_visible = true inside the private 'repair-evidence' bucket.
//
// Deploy with: supabase functions deploy get-public-evidence-urls --no-verify-jwt
// Note: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are read exclusively inside
// the Deno server runtime and are never exposed to the browser bundle.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const SIGNED_URL_TTL_SECONDS = 3600;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

async function sha256Hex(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server storage configuration missing' }, 500);
  }

  let token = '';
  try {
    const payload = (await req.json()) as { token?: unknown };
    token = typeof payload.token === 'string' ? payload.token.trim() : '';
  } catch {
    return jsonResponse({ error: 'Invalid request body' }, 400);
  }

  if (token.length < 16) {
    return jsonResponse({ status: 'invalid', photos: [] }, 404);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const tokenHash = await sha256Hex(token);

  const { data: tokenRow, error: tokenErr } = await admin
    .from('job_tracking_tokens')
    .select('business_id, repair_job_id, expires_at, revoked_at')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (tokenErr || !tokenRow) {
    return jsonResponse({ status: 'invalid', photos: [] }, 404);
  }

  if (tokenRow.revoked_at) {
    return jsonResponse({ status: 'revoked', photos: [] }, 403);
  }

  if (new Date(tokenRow.expires_at).getTime() <= Date.now()) {
    return jsonResponse({ status: 'expired', photos: [] }, 403);
  }

  const { data: photoRows, error: photoErr } = await admin
    .from('job_photos')
    .select('id, storage_path, category, description, mime_type, created_at')
    .eq('business_id', tokenRow.business_id)
    .eq('repair_job_id', tokenRow.repair_job_id)
    .eq('is_customer_visible', true)
    .order('created_at', { ascending: false });

  if (photoErr || !photoRows || photoRows.length === 0) {
    return jsonResponse({ status: 'ok', photos: [] }, 200);
  }

  const expiresAt = new Date(Date.now() + SIGNED_URL_TTL_SECONDS * 1000).toISOString();
  const signedEntries: Array<{
    id: string;
    category: string;
    description: string | null;
    mime_type: string | null;
    created_at: string;
    signedUrl: string;
    expiresAt: string;
  }> = [];

  for (const row of photoRows) {
    const { data: signed } = await admin.storage
      .from('repair-evidence')
      .createSignedUrl(row.storage_path, SIGNED_URL_TTL_SECONDS);

    if (signed?.signedUrl) {
      signedEntries.push({
        id: row.id,
        category: row.category,
        description: row.description,
        mime_type: row.mime_type,
        created_at: row.created_at,
        signedUrl: signed.signedUrl,
        expiresAt,
      });
    }
  }

  return jsonResponse({ status: 'ok', photos: signedEntries }, 200);
});
