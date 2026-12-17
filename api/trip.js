import crypto from "crypto";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

const REST_URL = `${SUPABASE_URL}/rest/v1`;
// A paid trip remains recoverable until it is generated or explicitly archived.
// The count records attempts; it must never invalidate the paid entitlement.
const MAX_GENERATION_RUNS = null;
const MAX_DAYS_PER_DESTINATION = 10; // Legacy single-destination limit
const MAX_TRIP_STORY_DAYS = 30; // Continuous Trip Story limit; validated per physical stay

const ITBMO_ADMIN_TEST_BYPASS =
  String(process.env.ITBMO_ADMIN_TEST_BYPASS || "false").toLowerCase() === "true";
const ITBMO_ADMIN_USER_ID = String(process.env.ITBMO_ADMIN_USER_ID || "").trim();
const ITBMO_ADMIN_BYPASS_ALLOW_PRODUCTION =
  String(process.env.ITBMO_ADMIN_BYPASS_ALLOW_PRODUCTION || "false").toLowerCase() === "true";
const ITBMO_PREVIEW_PAYMENT_BYPASS =
  String(process.env.ITBMO_PREVIEW_PAYMENT_BYPASS || "true").toLowerCase() === "true";

function jsonHeaders(extra = {}) {
  return {
    apikey: SUPABASE_SECRET_KEY,
    // Legacy Supabase service keys are JWTs and PostgREST uses the bearer role.
    ...(SUPABASE_SECRET_KEY?.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_SECRET_KEY}` } : {}),
    "Content-Type": "application/json",
    Accept: "application/json",
    ...extra
  };
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function supabaseFetch(path, options = {}) {
  const response = await fetch(`${REST_URL}${path}`, {
    ...options,
    headers: jsonHeaders(options.headers || {})
  });

  const text = await response.text();

  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const error = new Error("Supabase request failed");
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

async function getActiveSession(rawToken) {
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);

  const sessions = await supabaseFetch(
    `/user_sessions?select=id,user_id,expires_at,revoked_at&token_hash=eq.${encodeURIComponent(
      tokenHash
    )}&limit=1`,
    { method: "GET" }
  );

  const session = Array.isArray(sessions)
    ? sessions[0] || null
    : null;

  if (!session) return null;

  if (session.revoked_at) return null;

  if (new Date(session.expires_at).getTime() <= Date.now()) {
    return null;
  }

  return session;
}

function generationAdminBypass(userId) {
  const isProduction = String(process.env.VERCEL_ENV || "").toLowerCase() === "production";

  // Vercel Preview is a test environment: any valid ITBMO session may
  // exercise generation/recovery/Info Chat without a real payment.
  // Production remains strictly payment-gated unless the explicit,
  // admin-only production bypass is deliberately enabled.
  if (!isProduction) return ITBMO_PREVIEW_PAYMENT_BYPASS && Boolean(userId);

  if (!ITBMO_ADMIN_TEST_BYPASS || !ITBMO_ADMIN_USER_ID) return false;
  if (String(userId || "") !== ITBMO_ADMIN_USER_ID) return false;
  return ITBMO_ADMIN_BYPASS_ALLOW_PRODUCTION;
}

async function getOwnedTripForGeneration(tripId, userId) {
  const rows = await supabaseFetch(
    `/trips?select=id,user_id,status,destinations,planner_input,itinerary_data,` +
    `generation_count,generated_at,created_at,updated_at&` +
    `id=eq.${encodeURIComponent(tripId)}&` +
    `user_id=eq.${encodeURIComponent(userId)}&limit=1`,
    { method: "GET" }
  );
  return Array.isArray(rows) ? rows[0] || null : null;
}

async function hasGenerationEntitlement(tripId, userId) {
  if (generationAdminBypass(userId)) return true;
  return hasStoredGenerationEntitlement(tripId, userId);
}

async function hasStoredGenerationEntitlement(tripId, userId) {
  const rows = await supabaseFetch(
    `/payments?select=id&trip_id=eq.${encodeURIComponent(tripId)}&` +
    `user_id=eq.${encodeURIComponent(userId)}&status=eq.paid&limit=1`,
    { method: "GET" }
  );
  if (Array.isArray(rows) && rows.length > 0) return true;

  const promoRows = await supabaseFetch(
    `/promo_redemptions?select=id&trip_id=eq.${encodeURIComponent(tripId)}&` +
    `user_id=eq.${encodeURIComponent(userId)}&status=eq.consumed&final_amount=eq.0&limit=1`,
    { method: "GET" }
  );
  return Array.isArray(promoRows) && promoRows.length > 0;
}

function generationCheckpoint(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
}

const RECOVERABLE_POST_PAYMENT_PHASES = new Set([
  "preferences",
  "preferences_confirmed",
  "collecting_hotels",
  "collecting_language",
  "generation_requested"
]);

export function tripTerminalState(trip) {
  const status = String(trip?.status || "").trim().toLowerCase();
  const checkpoint = generationCheckpoint(trip?.itinerary_data);
  const runStatus = String(checkpoint.run_status || "").trim().toLowerCase();

  if (status === "archived" || runStatus === "archived" || checkpoint.archived_at) {
    return { terminal:true, kind:"archived", reason:"TRIP_ARCHIVED" };
  }

  if (
    status === "generated" ||
    Boolean(trip?.generated_at) ||
    ["generated", "completed"].includes(runStatus) ||
    checkpoint.completed === true ||
    checkpoint.generation_completed === true ||
    Boolean(checkpoint.completed_at)
  ) {
    return { terminal:true, kind:"generated", reason:"TRIP_ALREADY_COMPLETED" };
  }

  return { terminal:false, kind:null, reason:null };
}

export function automaticRecoveryState(trip) {
  if (!trip?.id) return { eligible:false, reason:"TRIP_MISSING" };

  const terminal = tripTerminalState(trip);
  if (terminal.terminal) return { eligible:false, reason:terminal.reason, terminal };

  const status = String(trip.status || "").trim().toLowerCase();
  const plannerInput = generationCheckpoint(trip.planner_input);
  const checkpoint = generationCheckpoint(trip.itinerary_data);

  if (plannerInput.auto_recovery_disabled === true) {
    return { eligible:false, reason:"AUTO_RECOVERY_DISABLED" };
  }

  if (status === "saved") {
    const progress = generationCheckpoint(plannerInput.post_payment_progress);
    const phase = String(progress.phase || "").trim().toLowerCase();
    if (!RECOVERABLE_POST_PAYMENT_PHASES.has(phase)) {
      return { eligible:false, reason:"SAVED_WITHOUT_POST_PAYMENT_PROGRESS" };
    }
    return { eligible:true, reason:"POST_PAYMENT_INTERRUPTED", phase };
  }

  if (status === "generating" || status === "failed") {
    const runToken = String(checkpoint.run_token || "").trim();
    const generationCount = Math.max(0, Number(trip.generation_count || 0));
    if (!runToken || generationCount < 1) {
      return { eligible:false, reason:"GENERATION_IDENTITY_MISSING" };
    }
    return { eligible:true, reason:"GENERATION_INTERRUPTED", run_token:runToken };
  }

  return { eligible:false, reason:"STATUS_NOT_RECOVERABLE" };
}

async function patchOwnedTrip(tripId, userId, patch) {
  const rows = await supabaseFetch(
    `/trips?id=eq.${encodeURIComponent(tripId)}&` +
    `user_id=eq.${encodeURIComponent(userId)}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(patch)
    }
  );
  return Array.isArray(rows) ? rows[0] || null : null;
}

function validDateOrNull(value) {
  if (!value) return null;

  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return value;
}

function hasDestinationOverDayLimit(destinations, maxDays = MAX_DAYS_PER_DESTINATION) {
  if (!Array.isArray(destinations)) return false;

  return destinations.some(destination => {
    if (!destination || destination.days === undefined || destination.days === null || destination.days === "") {
      return false;
    }

    const days = Number(destination.days);
    return Number.isFinite(days) && days > maxDays;
  });
}

function tripStoryFromBody(body = {}) {
  const plannerInput = body?.planner_input;
  if (!plannerInput || typeof plannerInput !== "object" || Array.isArray(plannerInput)) return null;
  const model = plannerInput.travel_model_v2 || plannerInput.travelModelV2;
  const story = model?.trip_story || model?.tripStory;
  return story && typeof story === "object" && Array.isArray(story.stays) && story.stays.length
    ? story
    : null;
}

// V218: enforce aggregate effective itinerary days on the server, not only per stay.
function tripStoryEffectiveDays(story) {
  const dates = new Set();
  for (const stay of (story?.stays || [])) {
    if (stay?.transitOnly) continue;
    const days = Number(stay?.days || 0);
    if (!Number.isInteger(days) || days < 1 || days > MAX_TRIP_STORY_DAYS) continue;
    const start = String(stay?.startDate || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) continue;
    const base = new Date(`${start}T12:00:00Z`);
    if (!Number.isFinite(base.getTime())) continue;
    for (let i = 0; i < days; i++) {
      const window = stay?.perDay?.[i];
      if (window && !window.start && !window.end) continue;
      const from = window?.start || '09:00', to = window?.end || '20:00';
      if (from >= to) continue;
      const date = new Date(base.getTime() + i * 86400000).toISOString().slice(0,10);
      dates.add(date);
    }
  }
  return dates.size;
}

function tripStoryDayLimitError(body = {}) {
  const story = tripStoryFromBody(body);
  if (!story) return null;

  const invalidStay = story.stays.find(stay => {
    const days = Number(stay?.days || 0);
    return !Number.isInteger(days) || days < 1 || days > MAX_TRIP_STORY_DAYS;
  });
  if (invalidStay) return `A Trip Story stay cannot exceed ${MAX_TRIP_STORY_DAYS} days`;
  const effectiveDays = tripStoryEffectiveDays(story);
  if (effectiveDays > MAX_TRIP_STORY_DAYS) return `A Trip Story cannot exceed ${MAX_TRIP_STORY_DAYS} effective itinerary days (${effectiveDays} requested)`;

  return null;
}

function destinationLimitError(body = {}) {
  const storyError = tripStoryDayLimitError(body);
  if (storyError) return storyError;

  // Trip Story persists one compatibility planning unit spanning the continuous
  // journey. Its aggregate day count may legitimately exceed the old 10-day
  // single-destination limit; physical stays are validated above instead.
  if (tripStoryFromBody(body)) {
    // V219: the compatibility destination is a calendar envelope, not billable
    // itinerary days. The authoritative effective-day check ran above.
    return null;
  }

  return hasDestinationOverDayLimit(body.destinations, MAX_DAYS_PER_DESTINATION)
    ? `A destination cannot exceed ${MAX_DAYS_PER_DESTINATION} days`
    : null;
}

function normalizeString(value, maxLength = 500) {
  if (value === null || value === undefined) {
    return null;
  }

  const normalized = String(value)
    .trim()
    .replace(/\s+/g, " ");

  if (!normalized) return null;

  return normalized.slice(0, maxLength);
}

async function handleCreate(res, body, session) {
  const destinations = Array.isArray(body.destinations)
    ? body.destinations
    : [];

  if (destinations.length === 0) {
    return res.status(400).json({
      ok: false,
      error: "At least one destination is required"
    });
  }

  const destinationLimitMessage = destinationLimitError({ ...body, destinations });
  if (destinationLimitMessage) {
    return res.status(400).json({
      ok: false,
      error: destinationLimitMessage
    });
  }

  const travelersCount =
    body.travelers_count === null ||
    body.travelers_count === undefined ||
    body.travelers_count === ""
      ? null
      : Number(body.travelers_count);

  if (
    travelersCount !== null &&
    (
      !Number.isInteger(travelersCount) ||
      travelersCount < 1 ||
      travelersCount > 50
    )
  ) {
    return res.status(400).json({
      ok: false,
      error: "Invalid travelers count"
    });
  }

  const startDate = validDateOrNull(body.start_date);
  const endDate = validDateOrNull(body.end_date);

  if (
    body.start_date &&
    !startDate
  ) {
    return res.status(400).json({
      ok: false,
      error: "Invalid start date"
    });
  }

  if (
    body.end_date &&
    !endDate
  ) {
    return res.status(400).json({
      ok: false,
      error: "Invalid end date"
    });
  }

  if (
    startDate &&
    endDate &&
    new Date(endDate) < new Date(startDate)
  ) {
    return res.status(400).json({
      ok: false,
      error: "End date cannot be before start date"
    });
  }

  const plannerInput =
    body.planner_input &&
    typeof body.planner_input === "object" &&
    !Array.isArray(body.planner_input)
      ? body.planner_input
      : {};

  const createdTrips = await supabaseFetch("/trips", {
    method: "POST",
    headers: {
      Prefer: "return=representation"
    },
    body: JSON.stringify({
      user_id: session.user_id,
      session_id: session.id,

      trip_name: normalizeString(body.trip_name, 150),

      status: "saved",

      start_date: startDate,
      end_date: endDate,

      travelers_count: travelersCount,

      travel_style: normalizeString(body.travel_style, 150),
      transportation: normalizeString(body.transportation, 150),

      special_conditions:
        normalizeString(body.special_conditions, 5000),

      language:
        normalizeString(body.language, 20),

      destinations,

      planner_input: plannerInput,

      planner_version:
        normalizeString(body.planner_version, 50),

      api_version:
        normalizeString(body.api_version, 50)
    })
  });

  const trip = Array.isArray(createdTrips)
    ? createdTrips[0]
    : null;

  if (!trip?.id) {
    throw new Error("Trip creation returned no ID");
  }

  await supabaseFetch("/user_events", {
    method: "POST",
    body: JSON.stringify({
      user_id: session.user_id,
      trip_id: trip.id,
      session_id: session.id,

      event_name: "destinations_saved",
      event_category: "trip",

      properties: {
        destinations_count: destinations.length,
        travelers_count: travelersCount,
        language: body.language || null
      }
    })
  });

  return res.status(201).json({
    ok: true,
    action: "create",
    trip: {
      id: trip.id,
      status: trip.status,
      created_at: trip.created_at
    }
  });
}

async function handleUpdate(res, body, session) {
  const tripId = String(body.trip_id || "").trim();

  if (!tripId) {
    return res.status(400).json({
      ok: false,
      error: "Trip ID is required"
    });
  }

  const existingTrips = await supabaseFetch(
    `/trips?select=id,user_id,status,generated_at,itinerary_data,planner_input&` +
    `id=eq.${encodeURIComponent(tripId)}&` +
    `user_id=eq.${encodeURIComponent(session.user_id)}&limit=1`,
    { method: "GET" }
  );

  const existingTrip = Array.isArray(existingTrips)
    ? existingTrips[0] || null
    : null;

  if (!existingTrip) {
    return res.status(404).json({
      ok: false,
      error: "Trip not found"
    });
  }

  const terminal = tripTerminalState(existingTrip);
  const existingStatus = String(existingTrip.status || "").trim().toLowerCase();
  const postPaymentProgress = generationCheckpoint(existingTrip.planner_input).post_payment_progress;
  if (
    terminal.terminal ||
    !["draft", "saved"].includes(existingStatus) ||
    (postPaymentProgress && typeof postPaymentProgress === "object")
  ) {
    return res.status(409).json({
      ok: false,
      code: "TRIP_NOT_EDITABLE",
      error: "This trip can no longer be overwritten. Start a new trip instead."
    });
  }

  const patch = {};

  if (body.trip_name !== undefined) {
    patch.trip_name =
      normalizeString(body.trip_name, 150);
  }

  if (body.start_date !== undefined) {
    if (body.start_date === null || body.start_date === "") {
      patch.start_date = null;
    } else {
      const date = validDateOrNull(body.start_date);

      if (!date) {
        return res.status(400).json({
          ok: false,
          error: "Invalid start date"
        });
      }

      patch.start_date = date;
    }
  }

  if (body.end_date !== undefined) {
    if (body.end_date === null || body.end_date === "") {
      patch.end_date = null;
    } else {
      const date = validDateOrNull(body.end_date);

      if (!date) {
        return res.status(400).json({
          ok: false,
          error: "Invalid end date"
        });
      }

      patch.end_date = date;
    }
  }

  if (body.travelers_count !== undefined) {
    const count =
      body.travelers_count === null ||
      body.travelers_count === ""
        ? null
        : Number(body.travelers_count);

    if (
      count !== null &&
      (
        !Number.isInteger(count) ||
        count < 1 ||
        count > 50
      )
    ) {
      return res.status(400).json({
        ok: false,
        error: "Invalid travelers count"
      });
    }

    patch.travelers_count = count;
  }

  if (body.travel_style !== undefined) {
    patch.travel_style =
      normalizeString(body.travel_style, 150);
  }

  if (body.transportation !== undefined) {
    patch.transportation =
      normalizeString(body.transportation, 150);
  }

  if (body.special_conditions !== undefined) {
    patch.special_conditions =
      normalizeString(body.special_conditions, 5000);
  }

  if (body.language !== undefined) {
    patch.language =
      normalizeString(body.language, 20);
  }

  if (body.destinations !== undefined) {
    if (!Array.isArray(body.destinations)) {
      return res.status(400).json({
        ok: false,
        error: "Destinations must be an array"
      });
    }

    const destinationLimitMessage = destinationLimitError(body);
    if (destinationLimitMessage) {
      return res.status(400).json({
        ok: false,
        error: destinationLimitMessage
      });
    }

    patch.destinations = body.destinations;
  }

  if (body.planner_input !== undefined) {
    if (
      !body.planner_input ||
      typeof body.planner_input !== "object" ||
      Array.isArray(body.planner_input)
    ) {
      return res.status(400).json({
        ok: false,
        error: "Planner input must be an object"
      });
    }

    patch.planner_input = body.planner_input;
  }

  if (body.planner_version !== undefined) {
    patch.planner_version =
      normalizeString(body.planner_version, 50);
  }

  if (body.api_version !== undefined) {
    patch.api_version =
      normalizeString(body.api_version, 50);
  }

  if (body.status !== undefined) {
    const allowedStatuses = [
      "draft",
      "saved",
      "generating",
      "generated",
      "failed",
      "archived"
    ];

    if (!allowedStatuses.includes(body.status)) {
      return res.status(400).json({
        ok: false,
        error: "Invalid trip status"
      });
    }

    patch.status = body.status;
  }

  if (Object.keys(patch).length === 0) {
    return res.status(400).json({
      ok: false,
      error: "Nothing to update"
    });
  }

  const updatedTrips = await supabaseFetch(
    `/trips?id=eq.${encodeURIComponent(tripId)}&` +
    `user_id=eq.${encodeURIComponent(session.user_id)}&` +
    `status=in.(draft,saved)`,
    {
      method: "PATCH",
      headers: {
        Prefer: "return=representation"
      },
      body: JSON.stringify(patch)
    }
  );

  const trip = Array.isArray(updatedTrips)
    ? updatedTrips[0] || null
    : null;

  if (!trip) {
    return res.status(409).json({
      ok: false,
      code: "TRIP_NOT_EDITABLE",
      error: "This trip changed while it was being saved. Start a new trip instead."
    });
  }

  return res.status(200).json({
    ok: true,
    action: "update",
    trip: {
      id: trip?.id || tripId,
      status: trip?.status || patch.status || existingTrip.status,
      updated_at: trip?.updated_at || null
    }
  });
}

async function handleGet(res, body, session) {
  const tripId = String(body.trip_id || "").trim();

  if (!tripId) {
    return res.status(400).json({
      ok: false,
      error: "Trip ID is required"
    });
  }

  const trips = await supabaseFetch(
    `/trips?` +
    `select=id,trip_name,status,start_date,end_date,travelers_count,` +
    `travel_style,transportation,special_conditions,language,` +
    `destinations,planner_input,itinerary_data,planner_version,api_version,generation_count,` +
    `generated_at,created_at,updated_at&` +
    `id=eq.${encodeURIComponent(tripId)}&` +
    `user_id=eq.${encodeURIComponent(session.user_id)}&limit=1`,
    { method: "GET" }
  );

  const trip = Array.isArray(trips)
    ? trips[0] || null
    : null;

  if (!trip) {
    return res.status(404).json({
      ok: false,
      error: "Trip not found"
    });
  }

  let recovery;
  if (body.recovery_check === true) {
    const state = automaticRecoveryState(trip);
    let entitled = false;
    if (state.eligible) entitled = await hasGenerationEntitlement(trip.id, session.user_id);
    recovery = {
      ...state,
      eligible:Boolean(state.eligible && entitled),
      entitlement_verified:Boolean(entitled),
      reason:state.eligible && !entitled ? "GENERATION_PAYMENT_REQUIRED" : state.reason
    };
  }

  return res.status(200).json({
    ok: true,
    action: "get",
    trip,
    ...(recovery ? {recovery} : {})
  });
}

async function handleArchive(res, body, session) {
  const tripId = String(body.trip_id || "").trim();
  const preventAutoRecovery = body.prevent_auto_recovery === true;

  if (!tripId && !preventAutoRecovery) {
    return res.status(400).json({ ok:false, error:"Trip ID is required" });
  }

  if (!tripId) {
    return res.status(200).json({
      ok:true,
      action:"archive",
      trip:null,
      auto_recovery_disabled:false,
      disabled_recovery_count:0
    });
  }

  const trip = await getOwnedTripForGeneration(tripId, session.user_id);
  if (!trip) {
    return res.status(404).json({ ok:false, error:"Trip not found" });
  }

  const now = new Date().toISOString();
  const plannerInput = generationCheckpoint(trip.planner_input);

  if (trip.status === "archived") {
    const updated = preventAutoRecovery && plannerInput.auto_recovery_disabled !== true
      ? await patchOwnedTrip(tripId, session.user_id, {
          planner_input:{
            ...plannerInput,
            auto_recovery_disabled:true,
            auto_recovery_disabled_at:now
          }
        })
      : trip;
    return res.status(200).json({
      ok:true,
      action:"archive",
      trip:updated,
      auto_recovery_disabled:preventAutoRecovery,
      disabled_recovery_count:preventAutoRecovery ? 1 : 0
    });
  }

  const checkpoint = generationCheckpoint(trip.itinerary_data);
  const updated = await patchOwnedTrip(tripId, session.user_id, {
    status:"archived",
    ...(preventAutoRecovery ? {
      planner_input:{
        ...plannerInput,
        auto_recovery_disabled:true,
        auto_recovery_disabled_at:now
      }
    } : {}),
    itinerary_data:{
      ...checkpoint,
      run_status:"archived",
      archived_at:now,
      updated_at:now
    }
  });

  return res.status(200).json({
    ok:true,
    action:"archive",
    trip:updated,
    auto_recovery_disabled:preventAutoRecovery,
    disabled_recovery_count:preventAutoRecovery ? 1 : 0
  });
}

async function handleGenerationPreflight(res, body, session) {
  const tripId = String(body.trip_id || "").trim();
  if (!tripId) {
    return res.status(400).json({ ok:false, error:"Trip ID is required" });
  }

  const trip = await getOwnedTripForGeneration(tripId, session.user_id);
  if (!trip) {
    return res.status(404).json({ ok:false, error:"Trip not found" });
  }

  const terminal = tripTerminalState(trip);
  if (terminal.kind === "archived") {
    return res.status(409).json({ ok:false, code:"GENERATION_ARCHIVED", error:"Trip archived" });
  }
  if (terminal.kind === "generated") {
    return res.status(200).json({
      ok:true,
      action:"generation_preflight",
      can_begin:false,
      already_completed:true
    });
  }

  if (!(await hasGenerationEntitlement(tripId, session.user_id))) {
    return res.status(402).json({ ok:false, code:"GENERATION_PAYMENT_REQUIRED", error:"Payment required" });
  }

  if (!["saved", "generating", "failed"].includes(String(trip.status || "").toLowerCase())) {
    return res.status(409).json({ ok:false, code:"GENERATION_STATE_INVALID", error:"Trip state is not generatable" });
  }

  return res.status(200).json({
    ok:true,
    action:"generation_preflight",
    can_begin:true,
    already_completed:false
  });
}

async function handleGenerationBegin(res, body, session) {
  const tripId = String(body.trip_id || "").trim();
  if (!tripId) {
    return res.status(400).json({ ok:false, error:"Trip ID is required" });
  }

  const trip = await getOwnedTripForGeneration(tripId, session.user_id);
  if (!trip) {
    return res.status(404).json({ ok:false, error:"Trip not found" });
  }

  if (!(await hasGenerationEntitlement(tripId, session.user_id))) {
    return res.status(402).json({ ok:false, code:"GENERATION_PAYMENT_REQUIRED", error:"Payment required" });
  }

  const terminal = tripTerminalState(trip);
  if (terminal.kind === "archived") {
    return res.status(409).json({ ok:false, code:"GENERATION_ARCHIVED", error:"Trip archived" });
  }

  const checkpoint = generationCheckpoint(trip.itinerary_data);
  if (terminal.kind === "generated") {
    return res.status(200).json({
      ok:true,
      action:"generation_begin",
      already_completed:true,
      new_run:false,
      trip
    });
  }

  const previousRuns = Math.max(0, Number(trip.generation_count || 0));
  const newRun = trip.status !== "generating";
  const nextRuns = newRun ? previousRuns + 1 : Math.max(1, previousRuns);
  const completed = Array.isArray(checkpoint.completed_cities)
    ? checkpoint.completed_cities.map(String)
    : [];
  const attempts = generationCheckpoint(checkpoint.city_attempts);

  if (newRun && trip.status === "failed") {
    const destinations = Array.isArray(trip.destinations) ? trip.destinations : [];
    destinations.forEach(destination => {
      const city = String(destination?.city || "").trim();
      if (city && !completed.includes(city)) attempts[city] = 0;
    });
  }

  const nextCheckpoint = {
    ...checkpoint,
    run_token:newRun || !checkpoint.run_token ? crypto.randomUUID() : checkpoint.run_token,
    schema_version:1,
    run_status:"generating",
    completed_cities:completed,
    city_attempts:attempts,
    last_error:null,
    started_at:newRun ? new Date().toISOString() : (checkpoint.started_at || new Date().toISOString()),
    updated_at:new Date().toISOString()
  };

  const updated = await patchOwnedTrip(tripId, session.user_id, {
    status:"generating",
    generation_count:nextRuns,
    itinerary_data:nextCheckpoint
  });

  return res.status(200).json({
    ok:true,
    action:"generation_begin",
    already_completed:false,
    new_run:newRun,
    max_generation_runs:MAX_GENERATION_RUNS,
    trip:updated
  });
}

async function handleGenerationCheckpoint(res, body, session) {
  const tripId = String(body.trip_id || "").trim();
  const status = String(body.status || "generating").trim().toLowerCase();
  const checkpoint = generationCheckpoint(body.checkpoint);

  if (!tripId) {
    return res.status(400).json({ ok:false, error:"Trip ID is required" });
  }
  if (!["generating", "failed", "generated"].includes(status)) {
    return res.status(400).json({ ok:false, error:"Invalid generation status" });
  }

  const trip = await getOwnedTripForGeneration(tripId, session.user_id);
  if (!trip) {
    return res.status(404).json({ ok:false, error:"Trip not found" });
  }
  if (!(await hasGenerationEntitlement(tripId, session.user_id))) {
    return res.status(402).json({ ok:false, code:"GENERATION_PAYMENT_REQUIRED", error:"Payment required" });
  }
  if (trip.status === "archived") {
    return res.status(409).json({ ok:false, code:"GENERATION_ARCHIVED", error:"Trip archived" });
  }
  if (trip.status === "generated" && status !== "generated") {
    return res.status(409).json({ ok:false, code:"GENERATION_ALREADY_COMPLETED", error:"Generation already completed" });
  }

  // V243: each paid generation has an independent server-issued identity.
  // Reject stale tabs, old queued checkpoints and writes against a completed run.
  const serverRunToken=String(generationCheckpoint(trip.itinerary_data).run_token || '');
  const incomingRunToken=String(body.run_token || checkpoint.run_token || '');
  if (!serverRunToken || incomingRunToken !== serverRunToken) {
    return res.status(409).json({ok:false,code:'GENERATION_RUN_MISMATCH',error:'Generation run identity mismatch'});
  }
  if (trip.status === 'generated') {
    return res.status(409).json({ok:false,code:'GENERATION_ALREADY_COMPLETED',error:'Generation already completed'});
  }
  if (trip.status !== 'generating' && trip.status !== 'failed') {
    return res.status(409).json({ok:false,code:'GENERATION_STATE_CONFLICT',error:'Generation is not active'});
  }

  const destinations = Array.isArray(trip.destinations) ? trip.destinations : [];
  const expectedCities = destinations.map(x => String(x?.city || "").trim()).filter(Boolean);
  const completedCities = Array.isArray(checkpoint.completed_cities)
    ? checkpoint.completed_cities.map(String)
    : [];

  if (status === "generated" && !expectedCities.every(city => completedCities.includes(city))) {
    return res.status(400).json({
      ok:false,
      code:"GENERATION_INCOMPLETE",
      error:"Not every destination is complete"
    });
  }

  const now = new Date().toISOString();
  const persistedCheckpoint = {
    ...checkpoint,
    schema_version:1,
    run_status:status,
    updated_at:now,
    ...(status === "generated" ? { completed_at:now, last_error:null } : {})
  };

  const updatedRows = await supabaseFetch(
    `/trips?id=eq.${encodeURIComponent(tripId)}&user_id=eq.${encodeURIComponent(session.user_id)}&status=in.(generating,failed)&itinerary_data->>run_token=eq.${encodeURIComponent(serverRunToken)}`,
    {method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({
      status,
      itinerary_data:persistedCheckpoint,
      ...(status === 'generated' ? {generated_at:now} : {})
    })}
  );
  const updated = Array.isArray(updatedRows) ? updatedRows[0] || null : null;
  if (!updated) return res.status(409).json({ok:false,code:'GENERATION_RUN_MISMATCH',error:'Generation changed while saving checkpoint'});
  // V243 checkpoint committed under matching active run.
  return res.status(200).json({
    ok:true,
    action:"generation_checkpoint",
    trip:updated
  });
}

async function handlePostPaymentCheckpoint(res, body, session) {
  const tripId = String(body.trip_id || "").trim();
  const checkpoint = generationCheckpoint(body.checkpoint);

  if (!tripId) {
    return res.status(400).json({ ok:false, error:"Trip ID is required" });
  }

  const trip = await getOwnedTripForGeneration(tripId, session.user_id);
  if (!trip) {
    return res.status(404).json({ ok:false, error:"Trip not found" });
  }
  if (!(await hasGenerationEntitlement(tripId, session.user_id))) {
    return res.status(402).json({ ok:false, code:"GENERATION_PAYMENT_REQUIRED", error:"Payment required" });
  }
  const terminal = tripTerminalState(trip);
  if (terminal.terminal) {
    return res.status(409).json({
      ok:false,
      code:terminal.kind === "archived" ? "GENERATION_ARCHIVED" : "TRIP_NOT_EDITABLE",
      error:terminal.kind === "archived" ? "Trip archived" : "Generated trips cannot receive a new personalization checkpoint"
    });
  }

  const plannerInput = generationCheckpoint(trip.planner_input);
  const persistedCheckpoint = {
    ...checkpoint,
    schema_version:1,
    updated_at:new Date().toISOString()
  };

  const updated = await patchOwnedTrip(tripId, session.user_id, {
    planner_input:{
      ...plannerInput,
      post_payment_progress:persistedCheckpoint
    }
  });

  return res.status(200).json({
    ok:true,
    action:"post_payment_checkpoint",
    trip:updated
  });
}


async function handleInfoChatCheckpoint(res, body, session) {
  const tripId = String(body.trip_id || "").trim();
  const checkpoint = generationCheckpoint(body.checkpoint);

  if (!tripId) {
    return res.status(400).json({ ok:false, error:"Trip ID is required" });
  }

  const trip = await getOwnedTripForGeneration(tripId, session.user_id);
  if (!trip) {
    return res.status(404).json({ ok:false, error:"Trip not found" });
  }
  if (!(await hasGenerationEntitlement(tripId, session.user_id))) {
    return res.status(402).json({ ok:false, code:"INFO_CHAT_NOT_AUTHORIZED", error:"Payment required" });
  }
  if (trip.status === "archived") {
    return res.status(409).json({ ok:false, code:"GENERATION_ARCHIVED", error:"Trip archived" });
  }

  const plannerInput = generationCheckpoint(trip.planner_input);
  const history = Array.isArray(checkpoint.history)
    ? checkpoint.history
        .filter(message => message && (message.role === "user" || message.role === "assistant"))
        .slice(-40)
        .map(message => ({
          role: message.role,
          content: String(message.content || "").slice(0, 12000)
        }))
    : [];

  const persistedCheckpoint = {
    trip_id: tripId,
    authorized: true,
    remaining: Math.max(0, Math.min(10, Number(checkpoint.remaining) || 0)),
    used: Math.max(0, Math.min(10, Number(checkpoint.used) || 0)),
    history,
    updated_at: new Date().toISOString()
  };

  const updated = await patchOwnedTrip(tripId, session.user_id, {
    planner_input:{
      ...plannerInput,
      info_chat_state:persistedCheckpoint
    }
  });

  return res.status(200).json({
    ok:true,
    action:"info_chat_checkpoint",
    trip:updated
  });
}


async function handleList(res, body, session) {
  const requestedLimit = Number(body.limit ?? 30);
  const limit = Math.max(1, Math.min(30, Number.isFinite(requestedLimit) ? Math.floor(requestedLimit) : 30));
  // V217: bounded pages rather than an overall history cap.
  const requestedOffset = Number(body.offset ?? 0);
  const offset = Number.isSafeInteger(requestedOffset) && requestedOffset >= 0 ? requestedOffset : 0;

  const rows = await supabaseFetch(
    `/trips?select=id,trip_name,status,destinations,planner_input,itinerary_data,generation_count,` +
    `generated_at,created_at,updated_at&user_id=eq.${encodeURIComponent(session.user_id)}&` +
    `status=in.(saved,generating,failed,generated)&order=updated_at.desc,id.desc&limit=${limit}&offset=${offset}`,
    { method:"GET" }
  );

  return res.status(200).json({
    ok:true,
    action:"list",
    trips:Array.isArray(rows) ? rows : []
  });
}

async function handleRecoverable(res, session) {
  const rows = await supabaseFetch(
    `/trips?select=id,status,destinations,planner_input,itinerary_data,generation_count,` +
    `generated_at,created_at,updated_at&user_id=eq.${encodeURIComponent(session.user_id)}&` +
    // V272: include paid saved checkpoints, but prioritize actively interrupted
    // generations and never recover generated/archived trips.
    `status=in.(saved,generating,failed)&order=updated_at.desc&limit=100`,
    { method:"GET" }
  );

  const candidates = Array.isArray(rows) ? rows : [];
  // A recent saved draft must not hide an actual failed/in-progress generation.
  const priority = {generating:0, failed:0, saved:1};
  candidates.sort((a,b) => (priority[a?.status] ?? 2) - (priority[b?.status] ?? 2));
  for (const trip of candidates) {
    const recovery = automaticRecoveryState(trip);
    if (!recovery.eligible) continue;
    // Historical discovery never treats the broad Preview bypass as evidence
    // that an old server row belongs to the traveler's current browser flow.
    // Preview recovery still works through an explicitly owned active-trip pointer.
    if (trip?.id && await hasStoredGenerationEntitlement(trip.id, session.user_id)) {
      return res.status(200).json({ ok:true, action:"recoverable", trip, recovery:{...recovery,entitlement_verified:true} });
    }
  }

  return res.status(200).json({ ok:true, action:"recoverable", trip:null, recovery:null });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      ok: false,
      error: "Method not allowed"
    });
  }

  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    return res.status(500).json({
      ok: false,
      error: "Server configuration error"
    });
  }

  try {
    const body =
      typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {};

    const action =
      String(body.action || "")
        .trim()
        .toLowerCase();

    const sessionToken =
      String(body.session_token || "").trim();

    if (!sessionToken) {
      return res.status(401).json({
        ok: false,
        error: "Session required"
      });
    }

    const session =
      await getActiveSession(sessionToken);

    if (!session) {
      return res.status(401).json({
        ok: false,
        error: "Invalid or expired session"
      });
    }

    if (action === "create") {
      return await handleCreate(res, body, session);
    }

    if (action === "update") {
      return await handleUpdate(res, body, session);
    }

    if (action === "get") {
      return await handleGet(res, body, session);
    }

    if (action === "archive") {
      return await handleArchive(res, body, session);
    }

    if (action === "generation_begin") {
      return await handleGenerationBegin(res, body, session);
    }

    if (action === "generation_preflight") {
      return await handleGenerationPreflight(res, body, session);
    }

    if (action === "generation_checkpoint") {
      return await handleGenerationCheckpoint(res, body, session);
    }

    if (action === "post_payment_checkpoint") {
      return await handlePostPaymentCheckpoint(res, body, session);
    }

    if (action === "info_chat_checkpoint") {
      return await handleInfoChatCheckpoint(res, body, session);
    }

    if (action === "recoverable") {
      return await handleRecoverable(res, session);
    }

    if (action === "list") {
      return await handleList(res, body, session);
    }

    return res.status(400).json({
      ok: false,
      error: "Unknown action"
    });
  } catch (error) {
    console.error("ITBMO trip endpoint error:", error);

    return res.status(500).json({
      ok: false,
      error: "Unexpected server error"
    });
  }
}
