import { randomBytes } from 'node:crypto';
import { getStore } from '@netlify/blobs';

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const cookie = 'ep_activa';
const clave = 'actividad-v1';
const headers = { 'Cache-Control': 'private, no-store' };

function medir(sesiones, ahora) {
    let activas = 0, ultimaHora = 0;
    for (const marca of Object.values(sesiones)) {
        if (marca > ahora - HORA) ultimaHora++;
        if (marca > ahora - 45_000) activas++;
    }
    return { activas, ultimaHora };
}

// Lectura interna desde el panel de administración o la CLI.
export async function consultar(almacen, reloj = Date.now) {
    const registro = await almacen.get(clave, { type: 'json' });
    if (!registro) return null;
    const ahora = reloj();
    return {
        consultado: ahora,
        desde: registro.desde,
        horaCompleta: ahora - registro.desde >= HORA,
        ...medir(registro.sesiones, ahora),
        picos: Object.entries(registro.picos)
            .filter(([hora]) => Number(hora) > ahora - 168 * HORA)
            .map(([hora, pico]) => ({ hora: Number(hora), pico }))
    };
}

// Una cola por instancia y escritura condicional entre instancias.
let pendiente = Promise.resolve();
export function contar(almacen, id, reloj = Date.now) {
    const recibido = reloj();
    const resultado = pendiente.then(() => registrar(almacen, id, recibido, reloj));
    pendiente = resultado.then(() => {}, () => {});
    return resultado;
}

async function registrar(almacen, id, recibido, reloj) {
    for (let intento = 0; intento < 6; intento++) {
        let registro = await almacen.getWithMetadata(clave, { type: 'json' });
        let etag = registro?.etag;
        if (registro && !etag) {
            // El servidor local de Blobs entrega la versión al listar.
            const { blobs } = await almacen.list({ prefix: clave });
            etag = blobs.find(item => item.key === clave)?.etag;
            if (!etag) return null;
            registro = await almacen.getWithMetadata(clave, { type: 'json' });
            if (!registro) continue;
        }
        const ahora = reloj();
        const datos = registro?.data ?? { desde: recibido, sesiones: {}, picos: {} };
        const { sesiones, picos } = datos;
        const anterior = sesiones[id];
        // Descarta señales repetidas entre pestañas y reintentos fuera de orden.
        if (anterior != null && recibido - anterior < 15_000) {
            return medir(sesiones, ahora).activas;
        }
        for (const claveSesion in sesiones) {
            if (sesiones[claveSesion] <= ahora - HORA) delete sesiones[claveSesion];
        }
        sesiones[id] = recibido;
        const { activas } = medir(sesiones, ahora);
        // Las horas completas de Lima coinciden con cambios de hora UTC.
        const hora = Math.floor(ahora / HORA) * HORA;
        for (const inicio in picos) {
            if (Number(inicio) <= hora - 168 * HORA) delete picos[inicio];
        }
        picos[hora] = Math.max(picos[hora] || 0, activas);
        const condicion = registro ? { onlyIfMatch: etag } : { onlyIfNew: true };
        const { modified } = await almacen.setJSON(clave, datos, condicion);
        if (modified) return activas;
        await new Promise(resolve => setTimeout(resolve, 30 + Math.random() * 40 * (intento + 1)));
    }
    return null;
}

function guardarCookie(context, value) {
    context.cookies.set({
        name: cookie, value, path: '/.netlify/functions/presencia',
        httpOnly: true, secure: true, sameSite: 'Strict', maxAge: HORA / 1000
    });
}

export default async function presencia(request, context) {
    if (request.method !== 'POST') {
        return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } });
    }
    if (request.headers.get('X-EP-Portada') !== '1' ||
        request.headers.get('Sec-Fetch-Site') !== 'same-origin') {
        return new Response(null, { status: 403, headers });
    }
    try {
        const id = context.cookies.get(cookie);
        // Primero comprobar que el navegador conserva la cookie. Si la bloquea,
        // cada actualización parecería una sesión nueva.
        if (!id || !/^[\w-]{22}$/.test(id)) {
            guardarCookie(context, randomBytes(16).toString('base64url'));
            return new Response(null, { status: 202, headers });
        }
        const almacen = getStore({ name: 'sesiones-portada', consistency: 'strong' });
        const activas = await contar(almacen, id);
        if (activas === null) return new Response(null, { status: 503, headers });
        guardarCookie(context, id);
        return new Response(null, { status: 204, headers });
    } catch {
        return new Response(null, { status: 503, headers });
    }
}
