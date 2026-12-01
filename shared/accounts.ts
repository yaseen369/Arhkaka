/**
 * Accounts (optional): Supabase project settings, used by both the app and
 * the room server. Both values are public by design (Supabase calls the
 * publishable key "safe to expose online"). While they're empty, Sahra runs
 * exactly as before, with no login.
 *
 * Fill them in from Supabase: Project Settings -> API.
 *   url:            "https://abcd1234.supabase.co"
 *   publishableKey: "sb_publishable_..."
 *
 * The SECRET key never goes in this file. The room server reads it from a
 * Cloudflare secret: npx wrangler secret put SUPABASE_SECRET_KEY
 */
export const SUPABASE = {
  url: "https://zjjdmsgpljsgfvqlqdqj.supabase.co",
  publishableKey: "sb_publishable_eqY5XW_tJDDo9ZQSMnZ__Q_uhxrOcJP",
};

export const accountsEnabled = () => !!(SUPABASE.url && SUPABASE.publishableKey);

/** Only Google profile pictures are shown, so a picture can't point anywhere else. */
export const isGooglePicture = (url: unknown): url is string =>
  typeof url === "string" && url.length < 500 && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(url);
