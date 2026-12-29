// Vista local de la web y sus dos funciones, solo en la interfaz de bucle local.
// Utiliza datos de prueba separados de los del sitio publicado.
import { createServer } from 'node:http';
import { readFile, mkdtempDisposable } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { setEnvironmentContext } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import admin from '../netlify/functions/admin.mjs';
import presencia from '../netlify/functions/presencia.mjs';
import { configurado } from '../netlify/lib/clave-admin.mjs';

const carpeta = join(process.env.LOCALAPPDATA || join(homedir(), '.config'), 'ExamenesPeru');
if (!process.env.EP_ADMIN_HASH) {
    process.loadEnvFile(join(carpeta, 'admin.env'));
}
if (!configurado(process.env.EP_ADMIN_HASH)) throw new Error('Ejecuta node scripts/configurar-admin.mjs.');
const puerto = Number(process.env.PORT || 4173);
const temporal = await mkdtempDisposable(join(tmpdir(), 'ep-web-'));
const token = randomBytes(32).toString('hex');
const blobs = new BlobsServer({ directory: temporal.path, token });
const { port } = await blobs.start();
const edgeURL = 'http://127.0.0.1:' + port;
setEnvironmentContext({ edgeURL, uncachedEdgeURL: edgeURL, token, siteID: 'local' });
const tipos = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon'
};
const funciones = new Map([['/admin/sesion', admin], ['/.netlify/functions/presencia', presencia]]);
let intentos = [];
const servidor = createServer(async (req, res) => {
    const fallo = codigo => { res.writeHead(codigo); res.end(); };
    if (!['localhost:' + puerto, '127.0.0.1:' + puerto].includes(req.headers.host)) return fallo(403);
    const origen = 'http://' + req.headers.host;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
        const url = new URL(req.url, origen);
        if (url.origin !== origen) return fallo(403);
        const ruta = url.pathname;
        const funcion = funciones.get(ruta);
        if (funcion) {
            if (funcion === admin && req.method === 'POST') {
                intentos = intentos.filter(hora => hora > Date.now() - 60000);
                if (intentos.length >= 8) return fallo(429);
                intentos.push(Date.now());
            }
            let body = '';
            for await (const parte of req) {
                body += parte;
                if (body.length > 2048) return fallo(413);
            }
            const request = new Request(url, { method: req.method, headers: req.headers, body: body || undefined });
            const cookies = {
                get: name => req.headers.cookie?.split(/;\s*/).find(v => v.startsWith(name + '='))?.slice(name.length + 1),
                set: c => res.setHeader('Set-Cookie', c.name + '=' + c.value + '; Path=' + c.path +
                    '; Max-Age=' + c.maxAge + '; HttpOnly; Secure; SameSite=Strict')
            };
            const respuesta = await funcion(request, { cookies });
            res.writeHead(respuesta.status, Object.fromEntries(respuesta.headers));
            res.end(Buffer.from(await respuesta.arrayBuffer()));
            return;
        }
        if (req.method !== 'GET') return fallo(405);
        if (ruta === '/admin') { res.writeHead(302, { Location: '/admin/' }); res.end(); return; }
        const archivo = ruta.endsWith('/') ? ruta + 'index.html' : ruta;
        if (!/^\/[a-zA-Z0-9_/-]+\.[a-z]+$/.test(archivo) || /^\/(scripts|node_modules|templates|output|netlify|supabase)\//.test(archivo)) return fallo(404);
        const tipo = tipos[extname(archivo)];
        if (!tipo) return fallo(404);
        const contenido = await readFile(new URL('..' + archivo, import.meta.url));
        res.writeHead(200, { 'Content-Type': tipo });
        res.end(contenido);
    } catch {
        fallo(404);
    }
});
servidor.listen(puerto, '127.0.0.1', () => console.log('Panel local en http://localhost:' + puerto + '/admin/'));
async function cerrar() {
    servidor.close();
    await blobs.stop();
    await temporal.remove();
}
process.once('SIGINT', cerrar);
process.once('SIGTERM', cerrar);
