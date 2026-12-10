const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info, x-device-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: corsHeaders,
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey =
    Deno.env.get("SUPABASE_SECRET_KEY") ??
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseKey) {
    console.error("Supabase URL or server key is not configured");
    return jsonResponse({ error: "database is not configured" }, 500);
  }

  const deviceKey = Deno.env.get("DEVICE_KEY");
  if (!deviceKey) {
    return jsonResponse({ error: "device key is not configured" }, 500);
  }
  if (request.headers.get("x-device-key") !== deviceKey) {
    return jsonResponse({ error: "unauthorized" }, 401);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "invalid JSON" }, 400);
  }

  if (typeof payload !== "object" || payload === null) {
    return jsonResponse({ error: "invalid request" }, 400);
  }

  const { deviceId, value } = payload as {
    deviceId?: unknown;
    value?: unknown;
  };
  const numericValue = Number(value);
  if (
    typeof deviceId !== "string" ||
    deviceId.trim() === "" ||
    value === null ||
    value === undefined ||
    !Number.isFinite(numericValue)
  ) {
    return jsonResponse({ error: "invalid deviceId or value" }, 400);
  }

  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/readings`, {
      method: "POST",
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        device_id: deviceId,
        value: Math.min(100, Math.max(0, numericValue)),
      }),
    });

    if (!response.ok) {
      console.error("Supabase insert failed", response.status, await response.text());
      return jsonResponse({ error: "database insert failed" }, 502);
    }

    return jsonResponse({ ok: true });
  } catch (error) {
    console.error("Supabase insert request failed", error);
    return jsonResponse({ error: "database request failed" }, 502);
  }
});
