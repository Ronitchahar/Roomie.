import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ALLOWED_TYPES = new Set([
  "new_message",
  "property_interest",
  "profile_saved",
  "visit_proposed",
  "visit_confirmed",
  "visit_declined",
  "property_updated",
  "rent_offer_created",
  "rent_offer_accepted",
  "rent_offer_rejected",
  "property_match",
  "flatmate_match",
  "visit_reminder",
  "rent_offer_pending",
  "profile_incomplete",
  "profile_complete",
  "welcome",
  "listing_summary",
]);

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" },
  });
}

function encodeBase64Url(value: string | Uint8Array) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function getGoogleAccessToken(serviceAccount: Record<string, unknown>) {
  const email = serviceAccount.client_email;
  const privateKeyPem = serviceAccount.private_key;
  const tokenUri = typeof serviceAccount.token_uri === "string"
    ? serviceAccount.token_uri
    : "https://oauth2.googleapis.com/token";
  if (typeof email !== "string" || typeof privateKeyPem !== "string") {
    throw new Error("Firebase service account is missing required fields.");
  }
  const privateKeyMatch = privateKeyPem.match(/-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/);
  if (!privateKeyMatch) throw new Error("Firebase service account private key is invalid.");

  const keyBytes = Uint8Array.from(atob(privateKeyMatch[1].replace(/\s/g, "")), (character) => character.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    keyBytes.buffer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const now = Math.floor(Date.now() / 1000);
  const assertionHeader = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const assertionPayload = encodeBase64Url(JSON.stringify({
    iss: email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  }));
  const unsignedAssertion = `${assertionHeader}.${assertionPayload}`;
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsignedAssertion),
  );
  const assertion = `${unsignedAssertion}.${encodeBase64Url(new Uint8Array(signature))}`;
  const tokenResponse = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!tokenResponse.ok) {
    console.error("Firebase OAuth token request failed:", { status: tokenResponse.status });
    throw new Error("Could not authenticate with Firebase Cloud Messaging.");
  }
  const tokenBody = await tokenResponse.json();
  if (typeof tokenBody.access_token !== "string") {
    throw new Error("Firebase OAuth response did not contain an access token.");
  }
  return tokenBody.access_token as string;
}

function pushContent(notificationType: string) {
  if (notificationType === "new_message") {
    return { title: "New message", body: "You received a new ROOMIE message.", channel: "messages" };
  }
  if (notificationType === "property_interest") {
    return { title: "New property interest", body: "Someone is interested in your listing.", channel: "property_inquiries" };
  }
  if (notificationType === "property_updated") {
    return { title: "Property update", body: "A listing you expressed interest in has new details.", channel: "property_inquiries" };
  }
  if (notificationType.startsWith("rent_offer_")) {
    return {
      title: notificationType === "rent_offer_pending" ? "Rent offer needs attention" : "Rent offer update",
      body: notificationType === "rent_offer_pending"
        ? "Your pending ROOMIE rent offer has not received a response."
        : "There is an update to a ROOMIE rent offer.",
      channel: "rent_offers",
    };
  }
  if (notificationType.startsWith("visit_")) {
    return {
      title: notificationType === "visit_reminder" ? "Property visit reminder" : "Property visit update",
      body: notificationType === "visit_reminder"
        ? "Your upcoming ROOMIE property visit is scheduled."
        : "There is an update to a ROOMIE property visit.",
      channel: "property_visits",
    };
  }
  if (notificationType === "listing_summary") {
    return { title: "Your listing summary", body: "Check new interests and activity on your ROOMIE listings.", channel: "property_inquiries" };
  }
  if (notificationType === "profile_saved") {
    return { title: "Your profile was saved", body: "A ROOMIE member saved your profile.", channel: "general_updates" };
  }
  if (notificationType === "property_match") {
    return { title: "New property match", body: "A new ROOMIE property matches your preferences.", channel: "general_updates" };
  }
  if (notificationType === "flatmate_match") {
    return { title: "New flatmate match", body: "A ROOMIE member matches your flatmate preferences.", channel: "general_updates" };
  }
  if (notificationType === "profile_incomplete") {
    return { title: "Complete your profile", body: "A complete profile helps you get better ROOMIE matches.", channel: "general_updates" };
  }
  if (notificationType === "profile_complete") {
    return { title: "Profile complete", body: "Your ROOMIE profile is ready for better matches.", channel: "general_updates" };
  }
  if (notificationType === "welcome") {
    return { title: "Welcome to ROOMIE", body: "Start exploring properties and flatmates.", channel: "general_updates" };
  }
  return { title: "Property update", body: "There is an update to your ROOMIE property activity.", channel: "property_inquiries" };
}

async function handlePushRequest(request: Request) {
  if (request.method !== "POST") return jsonResponse(405, { error: "Method not allowed." });

  const authorization = request.headers.get("authorization") || "";
  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) return jsonResponse(401, { error: "Authentication is required." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("ROOMIE push service is missing Supabase server configuration.");
    return jsonResponse(500, { error: "Push notifications are temporarily unavailable." });
  }

  const authenticatedClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${tokenMatch[1]}` } },
  });
  const { data: userData, error: authError } = await authenticatedClient.auth.getUser(tokenMatch[1]);
  if (authError || !userData.user) return jsonResponse(401, { error: "Your ROOMIE session is invalid." });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(400, { error: "A valid notification event is required." });
  }
  if (!body || typeof body !== "object") return jsonResponse(400, { error: "A valid notification event is required." });
  const input = body as { notificationType?: unknown; sourceId?: unknown };
  if (typeof input.notificationType !== "string" || !ALLOWED_TYPES.has(input.notificationType)
    || typeof input.sourceId !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.sourceId)) {
    return jsonResponse(400, { error: "The notification event is invalid." });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  let notificationQuery = admin
    .from("notifications")
    .select("id,user_id,actor_id,notification_type,source_id,conversation_id,property_id,push_sent_at")
    .eq("notification_type", input.notificationType);
  if (input.notificationType !== "welcome"
    && input.notificationType !== "profile_complete"
    && input.notificationType !== "profile_incomplete"
    && input.notificationType !== "property_match"
    && input.notificationType !== "flatmate_match"
    && input.notificationType !== "visit_reminder"
    && input.notificationType !== "rent_offer_pending") {
    notificationQuery = notificationQuery.eq("actor_id", userData.user.id);
  }
  if (input.notificationType === "property_updated"
    || input.notificationType === "property_match") {
    notificationQuery = notificationQuery
      .eq("property_id", input.sourceId)
      .is("push_sent_at", null)
      .gte("created_at", new Date(Date.now() - 120_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(50);
  } else if (input.notificationType === "flatmate_match") {
    notificationQuery = notificationQuery
      .eq("actor_id", input.sourceId)
      .is("push_sent_at", null)
      .gte("created_at", new Date(Date.now() - 120_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(50);
  } else {
    notificationQuery = notificationQuery.eq("source_id", input.sourceId);
  }
  let notifications: Array<{
    id: string;
    user_id: string;
    actor_id: string;
    notification_type: string;
    source_id: string | null;
    conversation_id: string | null;
    property_id: string | null;
    push_sent_at: string | null;
  }> = [];
  let notificationError: { code?: string } | null = null;
  if (input.notificationType === "property_updated") {
    const result = await notificationQuery;
    notifications = result.data || [];
    notificationError = result.error;
  } else {
    const result = await notificationQuery.maybeSingle();
    notifications = result.data ? [result.data] : [];
    notificationError = result.error;
  }
  if (notificationError) {
    console.error("ROOMIE push event lookup failed:", notificationError.code || "database_error");
    return jsonResponse(500, { error: "Push notification delivery could not be prepared." });
  }
  if (!notifications.length) {
    return input.notificationType === "property_updated"
      ? jsonResponse(200, { status: "no_interested_recipients" })
      : jsonResponse(404, { error: "The notification event was not found or is not yours." });
  }
  if (notifications.every((notification) => notification.push_sent_at)) {
    return jsonResponse(200, { status: "already_sent" });
  }

  const recipientIds = [...new Set(notifications.map((notification) => notification.user_id))];
  const { data: devices, error: devicesError } = await admin
    .from("roomie_push_tokens")
    .select("user_id,token")
    .in("user_id", recipientIds);
  if (devicesError) {
    console.error("ROOMIE push device lookup failed:", devicesError.code || "database_error");
    return jsonResponse(500, { error: "Push notification delivery could not be prepared." });
  }
  if (!devices?.length) return jsonResponse(200, { status: "no_registered_devices" });

  const serviceAccountValue = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
  if (!serviceAccountValue) {
    console.warn("FCM_SERVICE_ACCOUNT_JSON is not configured; no push was sent.");
    return jsonResponse(200, { status: "not_configured" });
  }

  let serviceAccount: Record<string, unknown>;
  try {
    serviceAccount = JSON.parse(serviceAccountValue);
  } catch {
    console.error("FCM service account secret is not valid JSON.");
    return jsonResponse(500, { error: "Push notifications are not configured correctly." });
  }
  if (typeof serviceAccount.project_id !== "string") {
    return jsonResponse(500, { error: "Push notifications are not configured correctly." });
  }
  const projectId = serviceAccount.project_id;

  let accessToken: string;
  try {
    accessToken = await getGoogleAccessToken(serviceAccount);
  } catch (error) {
    console.error("ROOMIE could not authenticate to FCM:", error instanceof Error ? error.message : "configuration_error");
    return jsonResponse(502, { error: "Push notifications could not connect to Firebase." });
  }

  const devicesByUser = new Map<string, string[]>();
  const notificationRecipientIds = new Set(notifications.map((notification) => notification.user_id));
  for (const device of devices || []) {
    if (!notificationRecipientIds.has(device.user_id)) continue;
    devicesByUser.set(device.user_id, [...(devicesByUser.get(device.user_id) || []), device.token]);
  }

  let sentCount = 0;
  for (const notification of notifications) {
    const recipientTokens = devicesByUser.get(notification.user_id) || [];
    if (!recipientTokens.length) continue;
    if (notification.push_sent_at) continue;

    const { data: claimed, error: claimError } = await admin.rpc("roomie_claim_push_delivery", {
      p_notification_id: notification.id,
    });
    if (claimError) {
      console.error("ROOMIE push delivery could not acquire its event lease:", claimError.code || "database_error");
      return jsonResponse(500, { error: "Push notification delivery could not be prepared." });
    }
    if (!claimed) continue;

    const content = pushContent(notification.notification_type);
    const messageData = {
      notification_id: notification.id,
      notification_type: notification.notification_type,
      source_id: notification.source_id || "",
      conversation_id: notification.conversation_id || "",
      property_id: notification.property_id || "",
    };
    try {
      await Promise.all(recipientTokens.map(async (deviceToken) => {
        const response = await fetch(
          `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              message: {
                token: deviceToken,
                notification: { title: content.title, body: content.body },
                data: messageData,
                android: {
                  priority: "HIGH",
                  notification: { channel_id: content.channel },
                },
              },
            }),
          },
        );
        if (response.ok) return;
        const responseText = await response.text();
        if (responseText.includes("UNREGISTERED") || responseText.includes("registration-token-not-registered")) {
          const { error } = await admin.from("roomie_push_tokens").delete().eq("token", deviceToken);
          if (error) throw new Error("Could not remove a stale FCM device token.");
          return;
        }
        console.error("FCM rejected a ROOMIE push request:", { status: response.status });
        throw new Error(`FCM returned HTTP ${response.status}.`);
      }));
      const { error: finishError } = await admin.rpc("roomie_finish_push_delivery", {
        p_notification_id: notification.id,
        p_sent: true,
      });
      if (finishError) throw new Error("Could not record successful push delivery.");
      sentCount += recipientTokens.length;
    } catch (error) {
      const { error: releaseError } = await admin.rpc("roomie_finish_push_delivery", {
        p_notification_id: notification.id,
        p_sent: false,
      });
      if (releaseError) console.error("ROOMIE push event lease could not be released:", releaseError.code || "database_error");
      console.error("ROOMIE push delivery failed:", error instanceof Error ? error.message : "delivery_error");
      return jsonResponse(502, { error: "Push notification delivery failed." });
    }
  }
  return jsonResponse(200, { status: sentCount ? "sent" : "no_pending_device_deliveries", devices: sentCount });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }
  try {
    return await handlePushRequest(request);
  } catch (error) {
    console.error("ROOMIE push handler failed:", error instanceof Error ? error.message : "handler_error");
    return jsonResponse(500, { error: "Push notification delivery failed." });
  }
});
