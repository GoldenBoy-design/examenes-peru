/**
 * Exámenes Perú · Cliente unificado de Autenticación y Base de Datos
 * - Modo nube (producción): Supabase Auth (Email/Contraseña + Google OAuth) + PostgreSQL con RLS.
 * - Modo local de respaldo: si aún no se configuran SUPABASE_URL y SUPABASE_ANON_KEY,
 *   funciona de inmediato con almacenamiento local del navegador usando el mismo esquema de tablas.
 */
(() => {
    const PREVIEW_KEY = 'ep_session_preview';
    const LOCAL_USERS_KEY = 'ep_local_users_v1';
    const LOCAL_CURRENT_KEY = 'ep_local_current_v1';
    const LOCAL_DATA_PREFIX = 'ep_local_data_v1_';

    let readyPromise = null;
    let mode = 'local';
    let supabase = null;

    function readJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch {
            return fallback;
        }
    }

    function writeJSON(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch {
            // Ignore storage quota errors
        }
    }

    function setPreview(profile) {
        if (!profile) {
            localStorage.removeItem(PREVIEW_KEY);
            window.dispatchEvent(new CustomEvent('ep-auth-changed', { detail: null }));
            return;
        }
        const preview = {
            id: profile.id,
            email: profile.email,
            nombre: profile.nombre || profile.email.split('@')[0],
            apellido: profile.apellido || '',
            carrera_interes: profile.carrera_interes || '',
            mode,
        };
        writeJSON(PREVIEW_KEY, preview);
        window.dispatchEvent(new CustomEvent('ep-auth-changed', { detail: preview }));
    }

    async function hashPassword(password, salt) {
        const text = `${salt}:${password}:ep_peru_2026`;
        if (window.crypto && window.crypto.subtle) {
            const data = new TextEncoder().encode(text);
            const buf = await window.crypto.subtle.digest('SHA-256', data);
            return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
        }
        // Fallback determinístico si no hay WebCrypto (contexto inseguro)
        let h = 2166136261;
        for (let i = 0; i < text.length; i++) {
            h ^= text.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (h >>> 0).toString(16);
    }

    function normalizeEmail(email) {
        return String(email || '').trim().toLowerCase();
    }

    function isValidGmail(email) {
        return /^[a-z0-9._%+-]+@gmail\.com$/i.test(normalizeEmail(email));
    }

    async function loadSupabaseConfig() {
        const inline = window.EXAMENES_PERU_SUPABASE || {};
        const inlineKey = (inline.publishableKey || inline.anonKey || '').trim();
        if (inline.url && inlineKey) {
            return { url: inline.url.trim(), apiKey: inlineKey };
        }
        try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 1600);
            const res = await fetch('/.netlify/functions/supabase-config', { signal: ctrl.signal });
            clearTimeout(timer);
            if (res.ok) {
                const cfg = await res.json();
                const remoteKey = (cfg && (cfg.publishableKey || cfg.anonKey)) || '';
                if (cfg && cfg.configured && cfg.url && remoteKey) {
                    return { url: cfg.url, apiKey: remoteKey };
                }
            }
        } catch {
            // En local o sin función desplegada, usa modo local automáticamente
        }
        return null;
    }

    async function readSessionInternal() {
        if (mode === 'supabase') {
            const { data } = await supabase.auth.getSession();
            const authUser = data?.session?.user;
            if (!authUser) {
                setPreview(null);
                return null;
            }
            const profile = await fetchSupabaseProfile(authUser);
            setPreview(profile);
            return { user: profile };
        }
        const currentId = localStorage.getItem(LOCAL_CURRENT_KEY);
        if (!currentId) return null;
        const users = readJSON(LOCAL_USERS_KEY, []);
        const found = users.find((u) => u.id === currentId);
        if (!found) {
            localStorage.removeItem(LOCAL_CURRENT_KEY);
            setPreview(null);
            return null;
        }
        const { passwordHash, ...safeUser } = found;
        setPreview(safeUser);
        return { user: safeUser };
    }

    async function init() {
        if (readyPromise) return readyPromise;
        readyPromise = (async () => {
            const cfg = await loadSupabaseConfig();
            if (cfg) {
                try {
                    const mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.50.0/+esm');
                    supabase = mod.createClient(cfg.url, cfg.apiKey, {
                        auth: {
                            persistSession: true,
                            autoRefreshToken: true,
                            detectSessionInUrl: true,
                        },
                    });
                    mode = 'supabase';
                } catch (err) {
                    console.warn('No se pudo cargar el SDK de Supabase; usando respaldo local.', err);
                    mode = 'local';
                }
            } else {
                mode = 'local';
            }
            const session = await readSessionInternal();
            setPreview(session ? session.user : null);
            return mode;
        })();
        return readyPromise;
    }

    function localUserStore(userId) {
        return readJSON(LOCAL_DATA_PREFIX + userId, {
            favorites: [],
            attempts: [],
            reminders: [],
        });
    }

    function saveLocalUserStore(userId, store) {
        writeJSON(LOCAL_DATA_PREFIX + userId, store);
    }

    async function fetchSupabaseProfile(authUser) {
        if (!authUser) return null;
        const { data } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', authUser.id)
            .maybeSingle();

        if (data) return data;

        const meta = authUser.user_metadata || {};
        const full = meta.full_name || meta.name || '';
        const parts = full.trim().split(/\s+/);
        const profile = {
            id: authUser.id,
            email: authUser.email || '',
            nombre: meta.nombre || parts[0] || (authUser.email || '').split('@')[0],
            apellido: meta.apellido || parts.slice(1).join(' ') || '',
            edad: meta.edad ? Number(meta.edad) : null,
            telefono: meta.telefono || '',
            carrera_interes: meta.carrera_interes || '',
            departamento: meta.departamento || '',
            proveedor: (authUser.app_metadata && authUser.app_metadata.provider) || 'email',
        };
        await supabase.from('profiles').upsert(profile, { onConflict: 'id' });
        return profile;
    }

    async function getSession() {
        await init();
        return readSessionInternal();
    }

    function traducirErrorSupabase(err) {
        const msg = String(err?.message || err || '');
        if (/already registered|already exists/i.test(msg)) {
            return 'Ya existe una cuenta registrada con ese correo Gmail. Inicia sesión en la pestaña «Iniciar sesión».';
        }
        if (/invalid login credentials/i.test(msg)) {
            return 'Correo o contraseña incorrectos. Verifica tus datos e intenta nuevamente.';
        }
        if (/email not confirmed/i.test(msg)) {
            return 'Tu correo Gmail aún no ha sido confirmado. Revisa tu bandeja de entrada o carpeta de spam.';
        }
        if (/rate limit|too many requests/i.test(msg)) {
            return 'Demasiados intentos en poco tiempo. Espera un minuto e intenta nuevamente.';
        }
        if (/provider is not enabled|unsupported provider/i.test(msg)) {
            return 'El acceso con Google aún no está activado en el panel de Supabase Auth. Mientras se activa, únete o inicia sesión con tu correo Gmail y contraseña.';
        }
        return msg || 'Ocurrió un error al conectar con el servidor.';
    }

    async function registerEmail({ nombre, apellido, edad, telefono, email, password, carrera_interes = '' }) {
        await init();
        const cleanEmail = normalizeEmail(email);
        const cleanNombre = String(nombre || '').trim();
        const cleanApellido = String(apellido || '').trim();
        const cleanTelefono = String(telefono || '').trim();
        const cleanEdad = Number(edad);

        if (cleanNombre.length < 2 || cleanApellido.length < 2) {
            throw new Error('Ingresa tu nombre y apellido completos.');
        }
        if (!Number.isInteger(cleanEdad) || cleanEdad < 12 || cleanEdad > 90) {
            throw new Error('Ingresa una edad válida entre 12 y 90 años.');
        }
        if (cleanTelefono.replace(/\D/g, '').length < 7) {
            throw new Error('Ingresa un número de teléfono válido (ej. 987654321).');
        }
        if (!isValidGmail(cleanEmail)) {
            throw new Error('Usa una cuenta de correo @gmail.com como nombre de usuario.');
        }
        if (String(password || '').length < 8) {
            throw new Error('La contraseña debe tener al menos 8 caracteres.');
        }

        if (mode === 'supabase') {
            const { data, error } = await supabase.auth.signUp({
                email: cleanEmail,
                password,
                options: {
                    emailRedirectTo: `${window.location.origin}/mi-cuenta/`,
                    data: {
                        nombre: cleanNombre,
                        apellido: cleanApellido,
                        edad: cleanEdad,
                        telefono: cleanTelefono,
                        carrera_interes: String(carrera_interes || '').trim(),
                    },
                },
            });
            if (error) throw new Error(traducirErrorSupabase(error));
            if (!data.session) {
                return { needsEmailConfirm: true, email: cleanEmail };
            }
            const profile = await fetchSupabaseProfile(data.user);
            setPreview(profile);
            return { user: profile, needsEmailConfirm: false };
        }

        // Modo local
        const users = readJSON(LOCAL_USERS_KEY, []);
        if (users.some((u) => u.email === cleanEmail)) {
            throw new Error('Ya existe una cuenta registrada con ese correo Gmail. Inicia sesión.');
        }
        const id = 'usr_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
        const passwordHash = await hashPassword(password, cleanEmail);
        const newUser = {
            id,
            email: cleanEmail,
            nombre: cleanNombre,
            apellido: cleanApellido,
            edad: cleanEdad,
            telefono: cleanTelefono,
            carrera_interes: String(carrera_interes || '').trim(),
            departamento: '',
            proveedor: 'email',
            passwordHash,
            created_at: new Date().toISOString(),
        };
        users.push(newUser);
        writeJSON(LOCAL_USERS_KEY, users);
        localStorage.setItem(LOCAL_CURRENT_KEY, id);
        const { passwordHash: _, ...safeUser } = newUser;
        setPreview(safeUser);
        return { user: safeUser, needsEmailConfirm: false };
    }

    async function loginEmail({ email, password }) {
        await init();
        const cleanEmail = normalizeEmail(email);
        if (!cleanEmail || !password) {
            throw new Error('Ingresa tu correo Gmail y tu contraseña.');
        }

        if (mode === 'supabase') {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: cleanEmail,
                password,
            });
            if (error) throw new Error(traducirErrorSupabase(error));
            const profile = await fetchSupabaseProfile(data.user);
            setPreview(profile);
            return { user: profile };
        }

        const users = readJSON(LOCAL_USERS_KEY, []);
        const found = users.find((u) => u.email === cleanEmail);
        if (!found) {
            throw new Error('No encontramos una cuenta con ese correo Gmail. Regístrate primero.');
        }
        if (found.proveedor === 'google' && !found.passwordHash) {
            throw new Error('Esta cuenta fue creada con Google. Usa el botón «Continuar con Google».');
        }
        const hash = await hashPassword(password, cleanEmail);
        if (hash !== found.passwordHash) {
            throw new Error('Contraseña incorrecta. Verifica e intenta nuevamente.');
        }
        localStorage.setItem(LOCAL_CURRENT_KEY, found.id);
        const { passwordHash: _, ...safeUser } = found;
        setPreview(safeUser);
        return { user: safeUser };
    }

    async function loginGoogle(demoInfo = null) {
        await init();
        if (mode === 'supabase') {
            try {
                const cfg = await loadSupabaseConfig();
                if (cfg) {
                    const settingsRes = await fetch(`${cfg.url}/auth/v1/settings`, {
                        headers: { apikey: cfg.apiKey },
                    });
                    if (settingsRes.ok) {
                        const settings = await settingsRes.json();
                        if (!settings?.external?.google) {
                            throw new Error('provider is not enabled');
                        }
                    }
                }
            } catch (checkErr) {
                if (/provider is not enabled/i.test(String(checkErr?.message || ''))) {
                    throw new Error(traducirErrorSupabase(checkErr));
                }
            }
            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: `${window.location.origin}/mi-cuenta/`,
                },
            });
            if (error) throw new Error(traducirErrorSupabase(error));
            return { redirecting: true };
        }

        // Modo local interactivo (cuando aún no se conectan claves de Supabase)
        const cleanEmail = normalizeEmail(demoInfo?.email || '');
        if (!isValidGmail(cleanEmail)) {
            throw new Error('Ingresa un correo @gmail.com válido para continuar con Google.');
        }
        const fullName = String(demoInfo?.nombre || '').trim() || cleanEmail.split('@')[0];
        const parts = fullName.split(/\s+/);
        const users = readJSON(LOCAL_USERS_KEY, []);
        let found = users.find((u) => u.email === cleanEmail);
        if (!found) {
            found = {
                id: 'goo_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
                email: cleanEmail,
                nombre: parts[0] || 'Postulante',
                apellido: parts.slice(1).join(' ') || '',
                edad: null,
                telefono: '',
                carrera_interes: demoInfo?.carrera_interes || '',
                departamento: '',
                proveedor: 'google',
                passwordHash: '',
                created_at: new Date().toISOString(),
            };
            users.push(found);
            writeJSON(LOCAL_USERS_KEY, users);
        }
        localStorage.setItem(LOCAL_CURRENT_KEY, found.id);
        const { passwordHash: _, ...safeUser } = found;
        setPreview(safeUser);
        return { user: safeUser, redirecting: false };
    }

    async function resetPassword(email) {
        await init();
        const cleanEmail = normalizeEmail(email);
        if (!isValidGmail(cleanEmail)) {
            throw new Error('Ingresa tu correo @gmail.com registrado para recuperar tu clave.');
        }
        if (mode === 'supabase') {
            const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
                redirectTo: `${window.location.origin}/acceso/`,
            });
            if (error) throw new Error(error.message);
            return 'Te enviamos un enlace de recuperación a tu correo Gmail.';
        }
        return 'En modo local de prueba, crea una cuenta nueva o activa Supabase para recuperar contraseñas por correo.';
    }

    async function logout() {
        await init();
        if (mode === 'supabase') {
            await supabase.auth.signOut();
        } else {
            localStorage.removeItem(LOCAL_CURRENT_KEY);
        }
        setPreview(null);
    }

    async function updateProfile(updates) {
        const session = await getSession();
        if (!session) throw new Error('Inicia sesión para actualizar tu perfil.');
        const uid = session.user.id;
        const clean = {
            nombre: String(updates.nombre ?? session.user.nombre).trim(),
            apellido: String(updates.apellido ?? session.user.apellido).trim(),
            edad: updates.edad ? Number(updates.edad) : null,
            telefono: String(updates.telefono ?? session.user.telefono ?? '').trim(),
            carrera_interes: String(updates.carrera_interes ?? session.user.carrera_interes ?? '').trim(),
            departamento: String(updates.departamento ?? session.user.departamento ?? '').trim(),
            updated_at: new Date().toISOString(),
        };

        if (mode === 'supabase') {
            const { data, error } = await supabase
                .from('profiles')
                .update(clean)
                .eq('id', uid)
                .select('*')
                .single();
            if (error) throw new Error(error.message);
            setPreview(data);
            return data;
        }

        const users = readJSON(LOCAL_USERS_KEY, []);
        const idx = users.findIndex((u) => u.id === uid);
        if (idx >= 0) {
            users[idx] = { ...users[idx], ...clean };
            writeJSON(LOCAL_USERS_KEY, users);
            const { passwordHash: _, ...safeUser } = users[idx];
            setPreview(safeUser);
            return safeUser;
        }
        return session.user;
    }

    async function getFavorites() {
        const session = await getSession();
        if (!session) return [];
        if (mode === 'supabase') {
            const { data } = await supabase
                .from('universidades_favoritas')
                .select('*')
                .eq('user_id', session.user.id)
                .order('created_at', { ascending: false });
            return data || [];
        }
        return localUserStore(session.user.id).favorites;
    }

    async function toggleFavorite(universidadId) {
        const session = await getSession();
        if (!session) throw new Error('Inicia sesión para guardar universidades favoritas.');
        if (mode === 'supabase') {
            const { data: existing } = await supabase
                .from('universidades_favoritas')
                .select('id')
                .eq('user_id', session.user.id)
                .eq('universidad_id', universidadId)
                .maybeSingle();
            if (existing) {
                await supabase.from('universidades_favoritas').delete().eq('id', existing.id);
                return false;
            }
            await supabase.from('universidades_favoritas').insert({
                user_id: session.user.id,
                universidad_id: universidadId,
            });
            return true;
        }

        const store = localUserStore(session.user.id);
        const exists = store.favorites.some((f) => f.universidad_id === universidadId);
        if (exists) {
            store.favorites = store.favorites.filter((f) => f.universidad_id !== universidadId);
            saveLocalUserStore(session.user.id, store);
            return false;
        }
        store.favorites.unshift({
            universidad_id: universidadId,
            nota: '',
            created_at: new Date().toISOString(),
        });
        saveLocalUserStore(session.user.id, store);
        return true;
    }

    async function getAttempts() {
        const session = await getSession();
        if (!session) return [];
        if (mode === 'supabase') {
            const { data } = await supabase
                .from('simulacro_intentos')
                .select('*')
                .eq('user_id', session.user.id)
                .order('created_at', { ascending: false })
                .limit(50);
            return data || [];
        }
        return localUserStore(session.user.id).attempts;
    }

    async function saveAttempt(attempt) {
        const session = await getSession();
        if (!session) return null;
        const payload = {
            simulacro_slug: attempt.simulacro_slug || location.pathname.replace(/^\/|\/$/g, ''),
            titulo: attempt.titulo || document.title.split('|')[0].trim(),
            ruta: attempt.ruta || location.pathname,
            aciertos: Number(attempt.aciertos) || 0,
            total: Number(attempt.total) || 1,
            sin_responder: Number(attempt.sin_responder) || 0,
            porcentaje: Number(attempt.porcentaje) || 0,
            desglose: attempt.desglose || [],
        };

        if (mode === 'supabase') {
            const { data, error } = await supabase
                .from('simulacro_intentos')
                .insert({ user_id: session.user.id, ...payload })
                .select('*')
                .single();
            if (error) throw new Error(error.message);
            return data;
        }

        const store = localUserStore(session.user.id);
        const row = {
            id: Date.now(),
            ...payload,
            created_at: new Date().toISOString(),
        };
        store.attempts.unshift(row);
        store.attempts = store.attempts.slice(0, 50);
        saveLocalUserStore(session.user.id, store);
        return row;
    }

    async function getReminders() {
        const session = await getSession();
        if (!session) return [];
        if (mode === 'supabase') {
            const { data } = await supabase
                .from('recordatorios')
                .select('*')
                .eq('user_id', session.user.id)
                .order('fecha_objetivo', { ascending: true });
            return data || [];
        }
        return localUserStore(session.user.id).reminders
            .slice()
            .sort((a, b) => a.fecha_objetivo.localeCompare(b.fecha_objetivo));
    }

    async function addReminder({ titulo, universidad_id = '', fecha_objetivo, dias_antes = 3, tipo = 'examen' }) {
        const session = await getSession();
        if (!session) throw new Error('Inicia sesión para crear recordatorios.');
        if (!String(titulo || '').trim() || !fecha_objetivo) {
            throw new Error('Completa el título y la fecha del recordatorio.');
        }
        const row = {
            titulo: String(titulo).trim(),
            universidad_id: String(universidad_id || ''),
            fecha_objetivo,
            dias_antes: Math.max(0, Math.min(60, Number(dias_antes) || 3)),
            tipo: tipo || 'examen',
            completado: false,
        };
        if (mode === 'supabase') {
            const { data, error } = await supabase
                .from('recordatorios')
                .insert({ user_id: session.user.id, ...row })
                .select('*')
                .single();
            if (error) throw new Error(error.message);
            return data;
        }
        const store = localUserStore(session.user.id);
        const created = { id: Date.now(), ...row, created_at: new Date().toISOString() };
        store.reminders.push(created);
        saveLocalUserStore(session.user.id, store);
        return created;
    }

    async function toggleReminder(id) {
        const session = await getSession();
        if (!session) return;
        if (mode === 'supabase') {
            const { data: current } = await supabase
                .from('recordatorios')
                .select('completado')
                .eq('id', id)
                .eq('user_id', session.user.id)
                .maybeSingle();
            if (current) {
                await supabase
                    .from('recordatorios')
                    .update({ completado: !current.completado })
                    .eq('id', id)
                    .eq('user_id', session.user.id);
            }
            return;
        }
        const store = localUserStore(session.user.id);
        const target = store.reminders.find((r) => String(r.id) === String(id));
        if (target) {
            target.completado = !target.completado;
            saveLocalUserStore(session.user.id, store);
        }
    }

    async function deleteReminder(id) {
        const session = await getSession();
        if (!session) return;
        if (mode === 'supabase') {
            await supabase
                .from('recordatorios')
                .delete()
                .eq('id', id)
                .eq('user_id', session.user.id);
            return;
        }
        const store = localUserStore(session.user.id);
        store.reminders = store.reminders.filter((r) => String(r.id) !== String(id));
        saveLocalUserStore(session.user.id, store);
    }

    window.EPAuth = {
        init,
        getMode: () => mode,
        getPreview: () => readJSON(PREVIEW_KEY, null),
        getSession,
        registerEmail,
        loginEmail,
        loginGoogle,
        resetPassword,
        logout,
        updateProfile,
        getFavorites,
        toggleFavorite,
        getAttempts,
        saveAttempt,
        getReminders,
        addReminder,
        toggleReminder,
        deleteReminder,
    };
})();
