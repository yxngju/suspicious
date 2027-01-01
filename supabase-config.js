window.SUSBOY_SUPABASE_URL = "";
window.SUSBOY_SUPABASE_ANON_KEY = "";

window.createSusboySupabaseClient = function () {
  const url = window.SUSBOY_SUPABASE_URL.trim();
  const key = window.SUSBOY_SUPABASE_ANON_KEY.trim();

  if (!url && !key) return null;
  if (!url || !key) {
    throw new Error("Set both the Supabase project URL and publishable key in supabase-config.js.");
  }
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    throw new Error("Supabase JS did not load. Check the network connection and CDN access.");
  }

  return window.supabase.createClient(url, key, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true
    }
  });
};
