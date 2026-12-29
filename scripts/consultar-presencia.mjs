// Ejecutar con node scripts/consultar-presencia.mjs desde un entorno autorizado.
// NETLIFY_AUTH_TOKEN solo se usa en la terminal, nunca en la página.
import { getStore } from '@netlify/blobs';
import { consultar } from '../netlify/functions/presencia.mjs';

const { NETLIFY_SITE_ID: siteID, NETLIFY_AUTH_TOKEN: token } = process.env;
const formato = new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima', day: '2-digit', month: '2-digit',
    year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

if (!siteID || !token) {
    console.error('La consulta requiere NETLIFY_SITE_ID y NETLIFY_AUTH_TOKEN en el entorno local.');
    process.exitCode = 1;
} else {
    try {
        const almacen = getStore({ name: 'sesiones-portada', siteID, token, consistency: 'strong' });
        const resumen = await consultar(almacen);
        if (!resumen) {
            console.log('Aún no hay mediciones del sitio.');
        } else {
            const { consultado, desde, horaCompleta, activas, ultimaHora, picos } = resumen;
            console.log('Exámenes Perú · Lima ·', formato.format(consultado));
            console.log('Sesiones activas en los últimos 45 segundos', activas);
            console.log(horaCompleta ? 'Sesiones en los últimos 60 minutos' :
                'Sesiones desde el inicio de la medición (' + formato.format(desde) + ')', ultimaHora);
            console.table(picos.map(({ hora, pico }) => ({
                'Inicio de la hora en Lima': formato.format(hora),
                'Máximo de sesiones activas': pico
            })));
        }
    } catch {
        console.error('No se pudo leer el registro de Netlify. Verifica el sitio y los permisos de lectura.');
        process.exitCode = 1;
    }
}
