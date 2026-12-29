// Alta inicial vinculada al registro local del propietario. Este archivo se retira tras el alta.
import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { configurado } from '../lib/clave-admin.mjs';

export default async function iniciar(request) {
    const responder = status => new Response(null, { status, headers: { 'Cache-Control': 'private, no-store' } });
    if (request.method !== 'POST' || new URL(request.url).origin !== 'https://examenesperu.netlify.app' ||
        request.headers.get('Content-Type') !== 'application/octet-stream' || process.env.EP_ADMIN_HASH) {
        return responder(404);
    }
    const registro = await request.text();
    if (!configurado(registro) || createHash('sha256').update(registro).digest('hex') !== 'a2910e9fe6370581b1a174606d2c84d856b7ffd6c6d1b6ee4dfcf8aa1a3c3101') {
        return responder(403);
    }
    const almacen = getStore({ name: 'acceso-administracion', consistency: 'strong' });
    const { modified } = await almacen.set('credencial-v1', registro, { onlyIfNew: true });
    if (!modified && await almacen.get('credencial-v1') !== registro) return responder(409);
    return responder(204);
}
