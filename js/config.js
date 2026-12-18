// =====================================================================
//  REMOTE DATABASE CONNECTION
//  1. Open your Supabase project  >  Project Settings  >  API
//  2. Copy "Project URL" into SUPABASE_URL
//  3. Copy the "anon public" key into SUPABASE_ANON_KEY
//
//  The anon key is SAFE to publish on GitHub – the Row Level Security
//  rules in database/schema.sql decide what each user may read or change.
//  NEVER put the "service_role" key in this file.
// =====================================================================
window.STORE_CONFIG = {
  SUPABASE_URL: "https://nkwlzoyroqzbiqasexyj.supabase.co",
SUPABASE_ANON_KEY: "sb_publishable_-5X4SwfytinnakABfEfzMg_m4g_xqBR",

  STORE_NAME: "Bonolo",
  CURRENCY: "R",          // South African Rand
  FREE_DELIVERY_FROM: 500, // orders above this get free delivery
  DELIVERY_FEE: 60
};
