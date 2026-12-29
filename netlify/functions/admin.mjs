import { createHash, randomBytes } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { configurado, verificar } from '../lib/clave-admin.mjs';
import { consultar } from './presencia.mjs';

export const config = {
    path: '/admin/sesion',
    rateLimit: { windowLimit: 15, windowSize: 60, aggregateBy: ['ip', 'domain'] }
};

const cookie = '__Host-ep_admin';
const duracion = 8 * 3600;
const headers = {
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin'
};
const vacio = status => new Response(null, { status, headers });
const huella = (token, hash) => createHash('sha256').update(token).update(hash).digest('hex');

function ponerCookie(context, token) {
    context.cookies.set({
        name: cookie, value: token, path: '/', httpOnly: true, secure: true,
        sameSite: 'Strict', maxAge: token ? duracion : 0
    });
}

// La cuenta de administración es independiente de las sesiones del postulante.
// Una sesión nueva sustituye a la anterior. Cambiar el hash también la invalida.
export default async function admin(request, context) {
    const { method } = request;
    if (!['POST', 'GET', 'DELETE'].includes(method)) return vacio(405);
    if (request.headers.get('X-EP-Admin') !== '1' ||
        request.headers.get('Sec-Fetch-Site') !== 'same-origin' ||
        (method !== 'GET' && request.headers.get('Origin') !== new URL(request.url).origin)) {
        return vacio(403);
    }

    try {
        const almacen = getStore({ name: 'acceso-administracion', consistency: 'strong' });
        // Un secreto configurado en Netlify tiene preferencia sobre el registro inicial.
        const hash = process.env.EP_ADMIN_HASH || await almacen.get('credencial-v1');
        if (!configurado(hash)) return vacio(503);
        if (method === 'POST') {
            if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return vacio(415);
            if (Number(request.headers.get('Content-Length')) > 2048) return vacio(413);
            const datos = await request.json().catch(() => null);
            if (typeof datos?.clave !== 'string' || !datos.clave || datos.clave.length > 256) return vacio(400);
            const correcta = await verificar(datos.clave, hash);
            if (!correcta || datos.usuario !== 'admin') return vacio(401);
            const token = randomBytes(32).toString('base64url');
            await almacen.setJSON('actual', { huella: huella(token, hash), vence: Date.now() + duracion * 1000 });
            ponerCookie(context, token);
            return vacio(204);
        }
        const token = context.cookies.get(cookie);
        if (!token || !/^[\w-]{43}$/.test(token)) return vacio(401);
        const sesion = await almacen.get('actual', { type: 'json' });
        if (!sesion || sesion.vence <= Date.now() || sesion.huella !== huella(token, hash)) {
            ponerCookie(context, '');
            return vacio(401);
        }
        if (method === 'DELETE') {
            await almacen.delete('actual');
            ponerCookie(context, '');
            return vacio(204);
        }
        const visitas = getStore({ name: 'sesiones-portada', consistency: 'strong' });
        const resumen = await consultar(visitas);
        return Response.json({ resumen, vence: sesion.vence }, { headers });
    } catch {
        return vacio(503);
    }
}
