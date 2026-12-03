# Estado de conexión con Supabase · Exámenes Perú

Tu proyecto de Supabase **«Examenes de admision»** (`yicufgqmiinwrurscovz`) **ya está conectado en vivo**:

- **URL del proyecto:** `https://yicufgqmiinwrurscovz.supabase.co`
- **Clave pública (`publishable`):** configurada en [`auth/supabase-config.js`](../auth/supabase-config.js)
- **Tablas y seguridad RLS:** creadas y endurecidas (`profiles`, `universidades_favoritas`, `simulacro_intentos`, `recordatorios`) con `(select auth.uid())`, privilegios mínimos y trigger automático en el esquema `private.handle_new_user()` (**0 alertas** en Supabase Security Advisors).
- **Correo Gmail + contraseña:** activo y listo para producción.

## Únicos 2 pasos opcionales en el panel de Supabase

### 1. Activar el botón «Continuar con Google» (Google OAuth)
1. Abre [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) y crea un **OAuth 2.0 Client ID** (tipo *Web application*) con:
   - **Authorized redirect URI:** `https://yicufgqmiinwrurscovz.supabase.co/auth/v1/callback`
2. Abre [Supabase → Authentication → Providers → Google](https://supabase.com/dashboard/project/yicufgqmiinwrurscovz/auth/providers), actívalo y pega tu **Client ID** y **Client Secret**.

### 2. Configurar las URLs permitidas de redirección
Abre [Supabase → Authentication → URL Configuration](https://supabase.com/dashboard/project/yicufgqmiinwrurscovz/auth/url-configuration) y verifica:
- **Site URL:** `https://examenesperu.netlify.app`
- **Redirect URLs:** agrega `https://examenesperu.netlify.app/mi-cuenta/` y `https://examenesperu.netlify.app/acceso/`

> **Nota sobre confirmación de correo:** Actualmente está activada la confirmación por correo (`Confirm email`). Si deseas que los postulantes nuevos entren directo a `/mi-cuenta/` sin abrir primero su Gmail, desactiva *Confirm email* en [Authentication → Providers → Email](https://supabase.com/dashboard/project/yicufgqmiinwrurscovz/auth/providers).
