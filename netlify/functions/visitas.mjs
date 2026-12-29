// Se retiró el acumulador público de puntos. No acepta lecturas ni escrituras.
export default function visitas() {
    return new Response(null, { status: 410, headers: { 'Cache-Control': 'no-store' } });
}
