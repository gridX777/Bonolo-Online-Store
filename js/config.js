// =====================================================================
//  REMOTE DATABASE CONNECTION
//  1. Open your Supabase project  >  Project Settings  >  API
//  2. Copy "Project URL" into SUPABASE_URL
//  3. Copy the "anon public" key into SUPABASE_ANON_KEY
//
//  The anon key is SAFE to publish on GitHub – the Row Level Security
//  rules in database/schema.sql decide what each user may read or change.
//  NEVER put the "service_role" key in this file.
//
//  On Netlify the key is filled in automatically at build time from the
//  SUPABASE_ANON_KEY environment variable, so it can stay as a placeholder here.
// =====================================================================
window.STORE_CONFIG = {
  SUPABASE_URL: "https://nkwlzoyroqzbiqasexyj.supabase.co",
  SUPABASE_ANON_KEY: "YOUR-ANON-PUBLIC-KEY",

  STORE_NAME: "Bonolo",
  CURRENCY: "R",          // South African Rand
  FREE_DELIVERY_FROM: 500, // orders above this get free delivery
  DELIVERY_FEE: 60
};
