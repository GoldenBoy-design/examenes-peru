// Uso local. Guarda solo el hash fuera de la carpeta publicada.
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { crearHash } from '../netlify/lib/clave-admin.mjs';

const ruta = join(process.env.LOCALAPPDATA || join(homedir(), '.config'), 'ExamenesPeru');
const archivo = join(ruta, 'admin.env');
async function leerClave() {
    const entrada = process.stdin;
    if (!entrada.isTTY) throw new Error('Se necesita una terminal interactiva.');
    entrada.setRawMode(true);
    entrada.setEncoding('utf8');
    process.stdout.write('Nueva contraseña de admin (entrada oculta): ');
    let clave = '';
    try {
        for await (const trozo of entrada) {
            for (const ch of trozo) {
                if (ch === '\r' || ch === '\n') return clave;
                if (ch === '\u0003') throw new Error('Operación cancelada.');
                if (ch === '\b' || ch === '\x7f') clave = clave.slice(0, -1);
                else if (ch >= ' ') clave += ch;
            }
        }
    } finally {
        entrada.setRawMode(false);
        process.stdout.write('\n');
    }
}

const clave = await leerClave();
if (!clave || clave.length < 12 || clave.length > 256) throw new Error('Usa entre 12 y 256 caracteres.');
const valor = await crearHash(clave);
await mkdir(ruta, { recursive: true });
await writeFile(archivo, 'EP_ADMIN_HASH=' + valor + '\n', {
    flag: process.argv.includes('--cambiar') ? 'w' : 'wx', mode: 0o600
});
console.log('Cuenta admin configurada. Archivo local de entorno:', archivo);
