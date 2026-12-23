// QUIZVERSE — Safe Public Supabase Connection
// NEVER put your secret/service_role key here.

window.QUIZVERSE_CONFIG = {
  SUPABASE_URL: 'https://gfpzrxydksvxrwgtgjfh.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_AQmR1QgQygYpw5pWOLQUug_llpIoL3_'
};

// Initialize Supabase client from CDN
window.initSupabaseClient = function () {
  if (!window.supabase || !window.supabase.createClient) {
    console.error('Supabase JS library failed to load.');
    return null;
  }
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = window.QUIZVERSE_CONFIG;
  if (!SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY.includes('PASTE_YOUR')) {
    return null;
  }
  return window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
};