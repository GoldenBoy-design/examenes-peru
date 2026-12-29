import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempDisposable } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getStore, setEnvironmentContext } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import admin, { config } from '../netlify/functions/admin.mjs';
import visitas from '../netlify/functions/visitas.mjs';
import { crearHash } from '../netlify/lib/clave-admin.mjs';

const origen = 'https://example.org';
const ruta = '/admin/sesion';
const nombreCookie = '__Host-ep_admin';

function navegador() {
    let cookie;
    const contexto = {
        cookies: {
            get: nombre => nombre === cookie?.name ? cookie.value : undefined,
            set: nueva => { cookie = nueva; }
        }
    };
    async function pedir(method, estado, datos, cabeceras = {}) {
        const respuesta = await admin(new Request(origen + ruta, {
            method,
            headers: {
                'X-EP-Admin': '1', 'Sec-Fetch-Site': 'same-origin',
                Origin: origen, 'Content-Type': 'application/json', ...cabeceras
            },
            body: JSON.stringify(datos)
        }), contexto);
        assert.equal(respuesta.status, estado);
        assert.equal(respuesta.headers.get('Cache-Control'), 'private, no-store');
        assert.match(respuesta.headers.get('X-Robots-Tag'), /noindex/);
        if (estado === 200) return respuesta.json();
        assert.equal(respuesta.body, null);
    }
    return {
        pedir,
        get cookie() { return cookie; },
        restaurar: guardada => { cookie = guardada; }
    };
}

test('Sesión de administración y métricas privadas del sitio', async t => {
    assert.equal(config.path, ruta);
    const temporal = await mkdtempDisposable(join(tmpdir(), 'ep-admin-'));
    const servidor = new BlobsServer({ directory: temporal.path, token: 'local' });
    t.after(async () => {
        delete process.env.EP_ADMIN_HASH;
        await servidor.stop();
        await temporal.remove();
    });
    const { port } = await servidor.start();
    const url = 'http://127.0.0.1:' + port;
    setEnvironmentContext({ edgeURL: url, uncachedEdgeURL: url, siteID: 'prueba', token: 'local' });
    const acceso = getStore({ name: 'acceso-administracion', consistency: 'strong' });
    const actividad = getStore({ name: 'sesiones-portada', consistency: 'strong' });
    const datos = { usuario: 'admin', clave: randomBytes(32).toString('base64url') };
    process.env.EP_ADMIN_HASH = await crearHash(datos.clave);

    await t.test('sin configuración se cierra el acceso hasta que exista la credencial del propietario', async () => {
        const cliente = navegador();
        const hash = process.env.EP_ADMIN_HASH;
        delete process.env.EP_ADMIN_HASH;
        try {
            await cliente.pedir('GET', 503);
            await acceso.set('credencial-v1', hash, { onlyIfNew: true });
            await cliente.pedir('POST', 204, datos);
            const informe = await cliente.pedir('GET', 200);
            assert.equal(informe.resumen, null);
            await cliente.pedir('DELETE', 204);
        } finally {
            process.env.EP_ADMIN_HASH = hash;
        }
    });

    await t.test('rechaza solicitudes anónimas, de otro origen o con datos incorrectos', async () => {
        const cliente = navegador();
        await cliente.pedir('GET', 401);
        await cliente.pedir('DELETE', 401);
        await cliente.pedir('GET', 403, undefined, { 'Sec-Fetch-Site': 'cross-site' });
        await cliente.pedir('POST', 403, datos, { Origin: 'https://otro.example.org' });
        await cliente.pedir('POST', 401, { ...datos, usuario: 'postulante' });
        await cliente.pedir('POST', 401, { ...datos, clave: 'incorrecta' });
        assert.equal(cliente.cookie, undefined);
        assert.equal(await acceso.get('actual'), null);
    });

    await t.test('el panel recibe únicamente agregados y el vencimiento de su sesión', async () => {
        const cliente = navegador();
        const ahora = Date.now();
        const hora = Math.floor(ahora / 3_600_000) * 3_600_000;
        await actividad.setJSON('actividad-v1', {
            desde: ahora - 7_200_000,
            sesiones: { visitanteA: ahora, visitanteB: ahora - 300_000 },
            picos: { [hora]: 2 }
        });
        await cliente.pedir('POST', 204, datos);
        const cookie = cliente.cookie;
        assert.equal(cookie.name, nombreCookie);
        assert.equal(cookie.path, '/');
        assert.ok(cookie.httpOnly && cookie.secure);
        assert.equal(cookie.sameSite, 'Strict');
        assert.equal(cookie.maxAge, 8 * 3600);
        const sesion = await acceso.get('actual', { type: 'json' });
        assert.ok(sesion.vence >= ahora + cookie.maxAge * 1000);
        assert.ok(sesion.vence <= Date.now() + cookie.maxAge * 1000);
        assert.ok(!JSON.stringify(sesion).includes(cookie.value));
        await cliente.pedir('DELETE', 403, undefined, { Origin: 'https://otro.example.org' });
        const informe = await cliente.pedir('GET', 200);
        assert.ok(informe.resumen.consultado >= ahora && informe.resumen.consultado <= Date.now());
        assert.deepEqual(informe, {
            vence: sesion.vence,
            resumen: {
                consultado: informe.resumen.consultado, desde: ahora - 7_200_000,
                horaCompleta: true, activas: 1, ultimaHora: 2, picos: [{ hora, pico: 2 }]
            }
        });
    });

    await t.test('rechaza una cookie aún presente tras caducar la sesión en el servidor', async () => {
        const cliente = navegador();
        await cliente.pedir('POST', 204, datos);
        const sesion = await acceso.get('actual', { type: 'json' });
        await acceso.setJSON('actual', { ...sesion, vence: Date.now() - 1 });
        await cliente.pedir('GET', 401);
        assert.equal(cliente.cookie.maxAge, 0);
        assert.equal(cliente.cookie.value, '');
    });

    await t.test('cerrar sesión invalida también la cookie anterior', async () => {
        const cliente = navegador();
        await cliente.pedir('POST', 204, datos);
        const guardada = cliente.cookie;
        await cliente.pedir('DELETE', 204);
        assert.equal(cliente.cookie.maxAge, 0);
        assert.equal(cliente.cookie.value, '');
        assert.equal(await acceso.get('actual'), null);
        cliente.restaurar(guardada);
        await cliente.pedir('GET', 401);
    });
});

test('el antiguo contador de visitas ya no admite consultas ni escrituras', async () => {
    for (const method of ['GET', 'POST']) {
        const respuesta = await visitas(new Request(origen + '/.netlify/functions/visitas', { method }));
        assert.equal(respuesta.status, 410);
        assert.equal(respuesta.body, null);
        assert.equal(respuesta.headers.get('Cache-Control'), 'no-store');
    }
});
