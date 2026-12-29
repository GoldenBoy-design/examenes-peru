import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derivar = promisify(scrypt);
const opciones = { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };

export async function crearHash(clave) {
    const sal = randomBytes(16);
    const hash = await derivar(clave, sal, 32, opciones);
    return ['scrypt', sal.toString('base64url'), hash.toString('base64url')].join('.');
}

export function configurado(valor) {
    return typeof valor === 'string' && /^scrypt\.[\w-]{22}\.[\w-]{43}$/.test(valor);
}

export async function verificar(clave, valor) {
    if (!configurado(valor)) return false;
    const [, sal, hash] = valor.split('.');
    const resultado = await derivar(clave, Buffer.from(sal, 'base64url'), 32, opciones);
    return timingSafeEqual(resultado, Buffer.from(hash, 'base64url'));
}
