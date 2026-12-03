// Expone las credenciales públicas de Supabase (URL + clave anon) desde variables de entorno de Netlify.
// Nota: La clave "anon" de Supabase es segura para el navegador porque las tablas están protegidas con RLS.

export default async function supabaseConfig() {
    const url = (process.env.SUPABASE_URL || '').trim();
    const publishableKey = (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
    return Response.json(
        {
            configured: Boolean(url && publishableKey),
            url,
            publishableKey,
        },
        {
            headers: {
                'Cache-Control': 'public, max-age=300',
            },
        }
    );
}
