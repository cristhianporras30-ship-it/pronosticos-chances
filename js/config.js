// Configuración de conexión. La llave "publishable" es pública por diseño:
// la seguridad la dan las políticas RLS y el PIN del grupo en la base de datos.
// Si se dejan vacías, la app funciona en "modo local" (datos solo en este navegador).
export const CONFIG = {
  supabaseUrl: 'https://inmaptlpphtgvvcgzyju.supabase.co',
  supabaseKey: 'sb_publishable_fUCwMGlYXrmi8cuH_GV0tg_V17ff_C7',
};
