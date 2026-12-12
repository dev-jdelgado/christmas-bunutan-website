import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);
export const supabase = isSupabaseConfigured ? createClient(url, anonKey) : null;

export async function api(action, payload = {}) {
  if (!supabase) throw new Error("Supabase is not configured. Follow the setup instructions in README.md.");
  const { data, error } = await supabase.functions.invoke("bunutan-api", {
    body: { action, ...payload },
  });
  if (error) {
    let message = error.message || "Unable to contact the bunutan server.";
    try {
      const context = error.context;
      if (context && typeof context.json === "function") {
        const body = await context.json();
        if (body?.error) message = body.error;
      }
    } catch {}
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}