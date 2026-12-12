import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const bytes = new Uint32Array(1);
    crypto.getRandomValues(bytes);
    const j = bytes[0] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function createMatching(names: string[], exclusions: { giver_name: string; recipient_name: string }[]) {
  if (names.length < 2) throw new Error("Add at least two participants before generating the draw.");
  const blocked = new Set(exclusions.map((x) => `${x.giver_name.toLocaleLowerCase()}::${x.recipient_name.toLocaleLowerCase()}`));
  const randomOrder = shuffle(names);
  const giverOrder = [...names].sort((a, b) => {
    const count = (giver: string) => names.filter((n) =>
      n.toLocaleLowerCase() !== giver.toLocaleLowerCase() &&
      !blocked.has(`${giver.toLocaleLowerCase()}::${n.toLocaleLowerCase()}`)
    ).length;
    return count(a) - count(b);
  });
  const assignments: Record<string, string> = {};
  const used = new Set<string>();

  function visit(index: number): boolean {
    if (index === giverOrder.length) return true;
    const giver = giverOrder[index];
    const candidates = randomOrder.filter((candidate) =>
      candidate.toLocaleLowerCase() !== giver.toLocaleLowerCase() &&
      !used.has(candidate.toLocaleLowerCase()) &&
      !blocked.has(`${giver.toLocaleLowerCase()}::${candidate.toLocaleLowerCase()}`)
    );
    for (const recipient of candidates) {
      assignments[giver] = recipient;
      used.add(recipient.toLocaleLowerCase());
      if (visit(index + 1)) return true;
      delete assignments[giver];
      used.delete(recipient.toLocaleLowerCase());
    }
    return false;
  }

  if (!visit(0)) {
    throw new Error("No valid draw is possible with these exclusions. Remove one or more exclusion rules and try again.");
  }
  return assignments;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const adminPassword = Deno.env.get("BUNUTAN_ADMIN_PASSWORD");
    if (!url || !serviceKey || !adminPassword) return json({ error: "Server configuration is incomplete." }, 500);

    const supabase = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const body = await req.json();
    const { action, eventId } = body;

    if (action === "createEvent" || action === "adminList" || action === "updateEvent" ||
        action === "addParticipant" || action === "removeParticipant" ||
        action === "addExclusion" || action === "removeExclusion" ||
        action === "generateDraw" || action === "resetDraw") {
      if (body.adminPassword !== adminPassword) return json({ error: "Organizer password is incorrect." }, 401);
    }

    if (action === "createEvent") {
      const name = String(body.name || "Christmas Party 2026").trim();
      const budget = String(body.budget || "500").trim();
      if (!name) return json({ error: "Event name is required." }, 400);
      const { data, error } = await supabase.from("bunutan_events").insert({ name, budget }).select("id,name,budget,draw_generated").single();
      if (error) throw error;
      return json({ event: data });
    }

    if (!eventId) return json({ error: "Event ID is required." }, 400);

    if (action === "getEvent") {
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("id,name,budget,draw_generated").eq("id", eventId).maybeSingle();
      if (eventError) throw eventError;
      if (!event) return json({ error: "This bunutan event could not be found." }, 404);
      const { data: participants, error } = await supabase.from("bunutan_participants")
        .select("name,drawn_at").eq("event_id", eventId).order("name");
      if (error) throw error;
      return json({ event, participants: participants || [] });
    }

    if (action === "draw") {
      const name = String(body.name || "").trim();
      if (!name) return json({ error: "Select your name first." }, 400);
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).maybeSingle();
      if (eventError) throw eventError;
      if (!event?.draw_generated) return json({ error: "The organizer has not generated the draw yet." }, 409);
      const { data: recipient, error } = await supabase.rpc("claim_bunutan_result", {
        p_event_id: eventId,
        p_name: name,
      });
      if (error) return json({ error: error.message.includes("already drawn") ? "This participant has already drawn." : error.message }, 409);
      return json({ recipient });
    }

    if (action === "getAllWishlists") {
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).maybeSingle();
      if (eventError) throw eventError;
      if (!event?.draw_generated) return json({ error: "Wishlists are available after the draw has been generated." }, 409);

      const [{ data: participants, error: participantsError }, { data: items, error: itemsError }] = await Promise.all([
        supabase.from("bunutan_participants").select("id,name").eq("event_id", eventId).order("name"),
        supabase.from("bunutan_wishlist_items").select("id,participant_id,gift_name,online_shop_url,created_at").eq("event_id", eventId).order("created_at"),
      ]);
      if (participantsError || itemsError) throw participantsError || itemsError;

      const itemsByParticipant = new Map<string, { id: string; gift_name: string; online_shop_url: string | null; created_at: string }[]>();
      for (const item of items || []) {
        const current = itemsByParticipant.get(item.participant_id) || [];
        current.push({ id: item.id, gift_name: item.gift_name, online_shop_url: item.online_shop_url, created_at: item.created_at });
        itemsByParticipant.set(item.participant_id, current);
      }
      const wishlists = (participants || []).map((participant) => ({
        participantId: participant.id,
        participantName: participant.name,
        items: itemsByParticipant.get(participant.id) || [],
      }));
      return json({ wishlists });
    }

    if (action === "getWishlist") {
      const name = String(body.name || "").trim();
      if (!name) return json({ error: "Select your name to open your wishlist." }, 400);
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).maybeSingle();
      if (eventError) throw eventError;
      if (!event?.draw_generated) return json({ error: "Wishlists are available after the draw has been generated." }, 409);

      const { data: participant, error: participantError } = await supabase.from("bunutan_participants")
        .select("id,name").eq("event_id", eventId).eq("name", name).maybeSingle();
      if (participantError) throw participantError;
      if (!participant) return json({ error: "Participant not found for this event." }, 404);

      const { data: assignment, error: assignmentError } = await supabase.from("bunutan_assignments")
        .select("recipient_name").eq("event_id", eventId).eq("giver_name", participant.name).maybeSingle();
      if (assignmentError) throw assignmentError;
      if (!assignment) return json({ error: "No draw assignment was found for this participant." }, 404);

      const { data: recipient, error: recipientError } = await supabase.from("bunutan_participants")
        .select("id,name").eq("event_id", eventId).eq("name", assignment.recipient_name).maybeSingle();
      if (recipientError) throw recipientError;
      if (!recipient) return json({ error: "The assigned recipient could not be found." }, 404);

      const [{ data: myWishlist, error: myError }, { data: recipientWishlist, error: recipientWishlistError }] = await Promise.all([
        supabase.from("bunutan_wishlist_items").select("id,gift_name,online_shop_url,created_at").eq("event_id", eventId).eq("participant_id", participant.id).order("created_at"),
        supabase.from("bunutan_wishlist_items").select("id,gift_name,online_shop_url,created_at").eq("event_id", eventId).eq("participant_id", recipient.id).order("created_at"),
      ]);
      if (myError || recipientWishlistError) throw myError || recipientWishlistError;
      return json({ participantName: participant.name, recipientName: recipient.name, myWishlist: myWishlist || [], recipientWishlist: recipientWishlist || [] });
    }

    if (action === "addWishlistItem") {
      const name = String(body.name || "").trim();
      const giftName = String(body.giftName || "").trim();
      const onlineShopUrl = String(body.onlineShopUrl || "").trim();
      if (!name || !giftName) return json({ error: "Select your name and enter a gift name." }, 400);
      if (giftName.length > 100) return json({ error: "Gift names must be 100 characters or fewer." }, 400);
      if (onlineShopUrl) {
        if (onlineShopUrl.length > 2048) return json({ error: "Online shop links must be 2,048 characters or fewer." }, 400);
        try {
          const parsedUrl = new URL(onlineShopUrl);
          if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new Error("unsupported protocol");
        } catch {
          return json({ error: "Enter a valid online shop URL starting with http:// or https://." }, 400);
        }
      }
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).maybeSingle();
      if (eventError) throw eventError;
      if (!event?.draw_generated) return json({ error: "Wishlists are available after the draw has been generated." }, 409);
      const { data: participant, error: participantError } = await supabase.from("bunutan_participants")
        .select("id,name").eq("event_id", eventId).eq("name", name).maybeSingle();
      if (participantError) throw participantError;
      if (!participant) return json({ error: "Participant not found for this event." }, 404);
      const { data: assignment, error: assignmentError } = await supabase.from("bunutan_assignments")
        .select("id").eq("event_id", eventId).eq("giver_name", participant.name).maybeSingle();
      if (assignmentError) throw assignmentError;
      if (!assignment) return json({ error: "No draw assignment was found for this participant." }, 404);
      const { data, error } = await supabase.from("bunutan_wishlist_items")
        .insert({ event_id: eventId, participant_id: participant.id, gift_name: giftName, online_shop_url: onlineShopUrl || null })
        .select("id,gift_name,online_shop_url,created_at").single();
      if (error?.code === "23505") return json({ error: "That gift is already on your wishlist." }, 409);
      if (error) throw error;
      return json({ item: data });
    }

    if (action === "updateWishlistItem") {
      const name = String(body.name || "").trim();
      const itemId = String(body.itemId || "").trim();
      const giftName = String(body.giftName || "").trim();
      const onlineShopUrl = String(body.onlineShopUrl || "").trim();
      if (!name || !itemId || !giftName) return json({ error: "Select your name and enter a gift name." }, 400);
      if (giftName.length > 100) return json({ error: "Gift names must be 100 characters or fewer." }, 400);
      if (onlineShopUrl) {
        if (onlineShopUrl.length > 2048) return json({ error: "Online shop links must be 2,048 characters or fewer." }, 400);
        try {
          const parsedUrl = new URL(onlineShopUrl);
          if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new Error("unsupported protocol");
        } catch {
          return json({ error: "Enter a valid online shop URL starting with http:// or https://." }, 400);
        }
      }
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).maybeSingle();
      if (eventError) throw eventError;
      if (!event?.draw_generated) return json({ error: "Wishlists are available after the draw has been generated." }, 409);
      const { data: participant, error: participantError } = await supabase.from("bunutan_participants")
        .select("id,name").eq("event_id", eventId).eq("name", name).maybeSingle();
      if (participantError) throw participantError;
      if (!participant) return json({ error: "Participant not found for this event." }, 404);
      const { data: assignment, error: assignmentError } = await supabase.from("bunutan_assignments")
        .select("id").eq("event_id", eventId).eq("giver_name", participant.name).maybeSingle();
      if (assignmentError) throw assignmentError;
      if (!assignment) return json({ error: "No draw assignment was found for this participant." }, 404);
      const { data, error } = await supabase.from("bunutan_wishlist_items")
        .update({ gift_name: giftName, online_shop_url: onlineShopUrl || null })
        .eq("id", itemId).eq("event_id", eventId).eq("participant_id", participant.id)
        .select("id,gift_name,online_shop_url,created_at").maybeSingle();
      if (error?.code === "23505") return json({ error: "That gift is already on your wishlist." }, 409);
      if (error) throw error;
      if (!data) return json({ error: "Wishlist item not found for this participant." }, 404);
      return json({ item: data });
    }

    if (action === "updateWishlistLink") {
      const name = String(body.name || "").trim();
      const itemId = String(body.itemId || "").trim();
      const onlineShopUrl = String(body.onlineShopUrl || "").trim();
      if (!name || !itemId) return json({ error: "Select your name and a wishlist item." }, 400);
      if (onlineShopUrl) {
        if (onlineShopUrl.length > 2048) return json({ error: "Online shop links must be 2,048 characters or fewer." }, 400);
        try {
          const parsedUrl = new URL(onlineShopUrl);
          if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new Error("unsupported protocol");
        } catch {
          return json({ error: "Enter a valid online shop URL starting with http:// or https://." }, 400);
        }
      }
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).maybeSingle();
      if (eventError) throw eventError;
      if (!event?.draw_generated) return json({ error: "Wishlists are available after the draw has been generated." }, 409);
      const { data: participant, error: participantError } = await supabase.from("bunutan_participants")
        .select("id,name").eq("event_id", eventId).eq("name", name).maybeSingle();
      if (participantError) throw participantError;
      if (!participant) return json({ error: "Participant not found for this event." }, 404);
      const { data: assignment, error: assignmentError } = await supabase.from("bunutan_assignments")
        .select("id").eq("event_id", eventId).eq("giver_name", participant.name).maybeSingle();
      if (assignmentError) throw assignmentError;
      if (!assignment) return json({ error: "No draw assignment was found for this participant." }, 404);
      const { data, error } = await supabase.from("bunutan_wishlist_items").update({ online_shop_url: onlineShopUrl || null })
        .eq("id", itemId).eq("event_id", eventId).eq("participant_id", participant.id)
        .select("id,online_shop_url").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "Wishlist item not found for this participant." }, 404);
      return json({ item: data });
    }

    if (action === "removeWishlistItem") {
      const name = String(body.name || "").trim();
      const itemId = String(body.itemId || "").trim();
      if (!name || !itemId) return json({ error: "Select your name and a wishlist item." }, 400);
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).maybeSingle();
      if (eventError) throw eventError;
      if (!event?.draw_generated) return json({ error: "Wishlists are available after the draw has been generated." }, 409);
      const { data: participant, error: participantError } = await supabase.from("bunutan_participants")
        .select("id,name").eq("event_id", eventId).eq("name", name).maybeSingle();
      if (participantError) throw participantError;
      if (!participant) return json({ error: "Participant not found for this event." }, 404);
      const { data: assignment, error: assignmentError } = await supabase.from("bunutan_assignments")
        .select("id").eq("event_id", eventId).eq("giver_name", participant.name).maybeSingle();
      if (assignmentError) throw assignmentError;
      if (!assignment) return json({ error: "No draw assignment was found for this participant." }, 404);
      const { error } = await supabase.from("bunutan_wishlist_items").delete()
        .eq("id", itemId).eq("event_id", eventId).eq("participant_id", participant.id);
      if (error) throw error;
      return json({ success: true });
    }

    if (action === "adminList") {
      const [{ data: event, error: e1 }, { data: participants, error: e2 },
        { data: exclusions, error: e3 }, { data: assignments, error: e4 }] = await Promise.all([
        supabase.from("bunutan_events").select("*").eq("id", eventId).single(),
        supabase.from("bunutan_participants").select("*").eq("event_id", eventId).order("name"),
        supabase.from("bunutan_exclusions").select("*").eq("event_id", eventId),
        supabase.from("bunutan_assignments").select("*").eq("event_id", eventId).order("giver_name"),
      ]);
      if (e1 || e2 || e3 || e4) throw e1 || e2 || e3 || e4;
      return json({ event, participants, exclusions, assignments });
    }

    if (action === "updateEvent") {
      const { error } = await supabase.from("bunutan_events").update({
        name: String(body.name || "").trim(),
        budget: String(body.budget || "").trim(),
      }).eq("id", eventId);
      if (error) throw error;
      return json({ success: true });
    }

    if (action === "addParticipant") {
      const name = String(body.name || "").trim();
      if (!name) return json({ error: "Participant name is required." }, 400);
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).single();
      if (eventError) throw eventError;
      if (event.draw_generated) return json({ error: "Reset the draw before changing participants." }, 409);
      const { error } = await supabase.from("bunutan_participants").insert({ event_id: eventId, name });
      if (error?.code === "23505") return json({ error: "That participant is already on the list." }, 409);
      if (error) throw error;
      return json({ success: true });
    }

    if (action === "removeParticipant") {
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).single();
      if (eventError) throw eventError;
      if (event.draw_generated) return json({ error: "Reset the draw before changing participants." }, 409);
      const name = String(body.name || "").trim();
      const { error } = await supabase.from("bunutan_participants").delete().eq("event_id", eventId).eq("name", name);
      if (error) throw error;
      return json({ success: true });
    }

    if (action === "addExclusion") {
      const giver = String(body.giver || "").trim();
      const recipient = String(body.recipient || "").trim();
      if (!giver || !recipient || giver.toLocaleLowerCase() === recipient.toLocaleLowerCase()) {
        return json({ error: "Choose two different participants." }, 400);
      }
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).single();
      if (eventError) throw eventError;
      if (event.draw_generated) return json({ error: "Reset the draw before changing exclusions." }, 409);
      const { error } = await supabase.from("bunutan_exclusions").insert({ event_id: eventId, giver_name: giver, recipient_name: recipient });
      if (error?.code === "23505") return json({ error: "That exclusion already exists." }, 409);
      if (error) throw error;
      return json({ success: true });
    }

    if (action === "removeExclusion") {
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).single();
      if (eventError) throw eventError;
      if (event.draw_generated) return json({ error: "Reset the draw before changing exclusions." }, 409);
      const { error } = await supabase.from("bunutan_exclusions").delete().eq("id", body.exclusionId).eq("event_id", eventId);
      if (error) throw error;
      return json({ success: true });
    }

    if (action === "generateDraw") {
      const { data: event, error: eventError } = await supabase.from("bunutan_events")
        .select("draw_generated").eq("id", eventId).single();
      if (eventError) throw eventError;
      if (event.draw_generated) return json({ error: "The draw has already been generated. Reset it first if you need to start over." }, 409);
      const [{ data: participants, error: pError }, { data: exclusions, error: xError }] = await Promise.all([
        supabase.from("bunutan_participants").select("name").eq("event_id", eventId),
        supabase.from("bunutan_exclusions").select("giver_name,recipient_name").eq("event_id", eventId),
      ]);
      if (pError || xError) throw pError || xError;
      const names = (participants || []).map((p) => p.name);
      const mapping = createMatching(names, exclusions || []);
      const rows = Object.entries(mapping).map(([giver_name, recipient_name]) => ({ event_id: eventId, giver_name, recipient_name }));
      const { error: insertError } = await supabase.from("bunutan_assignments").insert(rows);
      if (insertError) throw insertError;
      const { error: lockError } = await supabase.from("bunutan_events").update({ draw_generated: true }).eq("id", eventId).eq("draw_generated", false);
      if (lockError) {
        await supabase.from("bunutan_assignments").delete().eq("event_id", eventId);
        throw lockError;
      }
      return json({ success: true, participantCount: names.length });
    }

    if (action === "resetDraw") {
      const { error: aError } = await supabase.from("bunutan_assignments").delete().eq("event_id", eventId);
      if (aError) throw aError;
      const { error: pError } = await supabase.from("bunutan_participants").update({ drawn_at: null }).eq("event_id", eventId);
      if (pError) throw pError;
      const { error: eError } = await supabase.from("bunutan_events").update({ draw_generated: false }).eq("id", eventId);
      if (eError) throw eError;
      return json({ success: true });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});