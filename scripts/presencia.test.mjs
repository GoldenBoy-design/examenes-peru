import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempDisposable } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getStore, setEnvironmentContext } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import presencia, { contar, consultar } from '../netlify/functions/presencia.mjs';

// Pruebas con Blobs local, sin acceso a la cuenta ni al almacén del sitio.
test('Medición de sesiones del sitio', async t => {
    const temporal = await mkdtempDisposable(join(tmpdir(), 'ep-prueba-'));
    const servidor = new BlobsServer({ directory: temporal.path, token: 'local' });
    t.after(async () => {
        await servidor.stop();
        await temporal.remove();
    });
    const { port } = await servidor.start();
    const url = 'http://127.0.0.1:' + port;
    setEnvironmentContext({ edgeURL: url, uncachedEdgeURL: url, siteID: 'prueba', token: 'local' });
    const almacen = getStore({ name: 'sesiones-portada', consistency: 'strong' });
    const clave = 'actividad-v1';
    const leer = () => almacen.get(clave, { type: 'json' });
    const pagina = 'https://example.org/.netlify/functions/presencia';
    const solicitud = new Request(pagina, {
        method: 'POST', headers: { 'Sec-Fetch-Site': 'same-origin', 'X-EP-Portada': '1' }
    });
    let cookie;
    const contexto = { cookies: { get: () => cookie?.value, set: nueva => { cookie = nueva; } } };
    async function comprobarRespuesta(peticion, estado) {
        const respuesta = await presencia(peticion, contexto);
        assert.equal(respuesta.status, estado);
        assert.equal(respuesta.body, null);
        assert.equal(respuesta.headers.get('Cache-Control'), 'private, no-store');
        assert.deepEqual([...respuesta.headers.keys()], estado === 405 ? ['allow', 'cache-control'] : ['cache-control']);
    }

    await t.test('confirma la cookie antes de escribir y rechaza lecturas públicas', async () => {
        await comprobarRespuesta(new Request(pagina), 405);
        await comprobarRespuesta(new Request(pagina, { method: 'POST' }), 403);
        await comprobarRespuesta(solicitud, 202);
        assert.equal(cookie.maxAge, 3600);
        assert.ok(cookie.secure && cookie.httpOnly);
        assert.equal(await consultar(almacen), null);
        const { value } = cookie;
        for (let i = 0; i < 3; i++) {
            await comprobarRespuesta(solicitud, 204);
            assert.equal(cookie.value, value);
        }
        assert.equal((await consultar(almacen)).ultimaHora, 1);
    });

    await t.test('las respuestas nunca incluyen los recuentos de actividad', async () => {
        for (const total of [59, 60, 120, 121, 310]) {
            const ahora = Date.now();
            const sesiones = Object.fromEntries(Array.from({ length: total - 1 }, (_, i) => [i, ahora]));
            await almacen.setJSON(clave, { desde: ahora, sesiones, picos: {} });
            await comprobarRespuesta(solicitud, 204);
            const informe = await consultar(almacen);
            assert.equal(informe.activas, total);
            assert.equal(informe.ultimaHora, total);
            assert.ok(!JSON.stringify(informe).includes(cookie.value));
        }
    });

    await t.test('ventanas móviles, picos y caducidad sin depender de nuevas visitas', async () => {
        let ahora = Date.UTC(2026, 11, 29, 18);
        const reloj = () => ahora;
        await almacen.setJSON(clave, { desde: ahora, sesiones: {}, picos: {} });
        await Promise.all(['a', 'b', 'c', 'a'].map(id => contar(almacen, id, reloj)));
        assert.equal((await consultar(almacen, reloj)).activas, 3);
        ahora += 44_999;
        assert.equal((await consultar(almacen, reloj)).activas, 3);
        ahora += 1;
        let informe = await consultar(almacen, reloj);
        assert.equal(informe.activas, 0);
        assert.equal(informe.ultimaHora, 3);
        assert.equal(informe.horaCompleta, false);
        await contar(almacen, 'a', reloj);
        ahora += 3_555_000;
        informe = await consultar(almacen, reloj);
        assert.equal(informe.ultimaHora, 1);
        assert.equal(informe.horaCompleta, true);
        assert.equal(informe.picos[0].pico, 3);
        await contar(almacen, 'd', reloj);
        assert.deepEqual(Object.keys((await leer()).sesiones).sort(), ['a', 'd']);
        ahora += 7 * 24 * 3_600_000;
        await contar(almacen, 'x', reloj);
        assert.equal(Object.keys((await leer()).picos).length, 1);
        assert.deepEqual(Object.keys((await leer()).sesiones), ['x']);
    });

    await t.test('conserva las escrituras de otra instancia', async () => {
        let intentos = 0;
        const competidor = {
            list: opciones => almacen.list(opciones),
            getWithMetadata: (...args) => almacen.getWithMetadata(...args),
            setJSON: async (...args) => {
                if (!intentos++) {
                    const datos = await leer();
                    datos.sesiones.externa = Date.now();
                    await almacen.setJSON(clave, datos);
                }
                return almacen.setJSON(...args);
            }
        };
        await almacen.setJSON(clave, { desde: Date.now(), sesiones: {}, picos: {} });
        assert.equal(await contar(competidor, 'local'), 2);
        assert.equal(intentos, 2);
    });
});
