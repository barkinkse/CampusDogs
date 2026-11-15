import { createClient } from "npm:@supabase/supabase-js@2";

const ICON_BITS: Record<string, number> = {
  recovery: 1,
  limit_running: 2,
  special_diet: 4,
  vision_sensitivity: 8,
  hearing_sensitivity: 16,
  regular_checkup: 32,
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });

Deno.serve(async (req) => {
  if (req.method !== "GET") {
    return json({ error: "Method not allowed" }, 405);
  }

  const expectedKey = Deno.env.get("PAWLINK_DEVICE_KEY");
  const receivedKey = req.headers.get("x-device-key");

  if (!expectedKey || !receivedKey || receivedKey !== expectedKey) {
    return json({ error: "Unauthorized" }, 401);
  }

  const url = new URL(req.url);
  const collarId = url.searchParams.get("collar_id");

  if (!collarId || !/^[A-Za-z0-9_-]{1,64}$/.test(collarId)) {
    return json({ error: "Invalid collar_id" }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceKey) {
    return json({ error: "Server configuration missing" }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data: collar, error: collarError } = await supabase
      .from("collars")
      .select("id, hardware_identifier, advertisement_identifier, night_mode_enabled")
      .eq("advertisement_identifier", collarId)
      .eq("is_active", true)
      .maybeSingle();

    if (collarError) throw collarError;

    if (!collar) {
      return json({ error: "Collar not found" }, 404);
    }

    const { data: assignment, error: assignmentError } = await supabase
      .from("dog_collar_assignments")
      .select("dog_id")
      .eq("collar_id", collar.id)
      .is("unassigned_at", null)
      .maybeSingle();

    if (assignmentError) throw assignmentError;

    if (!assignment) {
      return json({ error: "No active dog assignment" }, 404);
    }

    const { data: assignedIcons, error: iconsError } = await supabase
      .from("dog_care_icons")
      .select("care_icon_id")
      .eq("dog_id", assignment.dog_id);

    if (iconsError) throw iconsError;

    const ids = (assignedIcons ?? []).map((row) => row.care_icon_id);

    let bitmask = 0;

    if (ids.length > 0) {
      const { data: icons, error: keysError } = await supabase
        .from("care_icons")
        .select("icon_key")
        .in("id", ids);

      if (keysError) throw keysError;

      for (const icon of icons ?? []) {
        const bit = ICON_BITS[icon.icon_key];

        if (bit === undefined) {
          return json({ error: "Unsupported care icon" }, 422);
        }

        bitmask |= bit;
      }
    }

    // 7. bit: gece modu. Ilk 6 bit bakim durumlari icin korunur.
    if (collar.night_mode_enabled) {
      bitmask |= 64;
    }

    return json({
      collar_id: collarId,
      bitmask,
    });
  } catch (error) {
    console.error("PAWLINK status lookup failed:", error);
    return json({ error: "Status lookup failed" }, 500);
  }
});
