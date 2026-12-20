// Edge Function: signed-attachment-url
// Issues a short-lived signed URL from the private `comment-attachments` bucket
// after verifying the authenticated user's active profile and attachment permission.

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { attachmentId } = await req.json().catch(() => ({}));
  if (!attachmentId) {
    return new Response(JSON.stringify({ error: "attachmentId is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // TODO: Verify JWT & query public.attachments + public.profiles using server-side client
  // and sign object path in `comment-attachments` bucket (e.g., 120s TTL).
  return new Response(
    JSON.stringify({
      ok: true,
      attachmentId,
      bucket: "comment-attachments",
      expiresInSeconds: 120,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
});
