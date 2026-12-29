// Cada navegador comparte la misma sesión temporal en todas las páginas públicas.
(() => {
    if (!navigator.cookieEnabled || !/^https?:$/.test(location.protocol)) return;

    let timer, pending;
    function stop() {
        clearTimeout(timer);
        pending?.abort();
        pending = undefined;
    }

    async function send(signal) {
        const url = new URL('/.netlify/functions/presencia', location.origin);
        const options = {
            method: 'POST', headers: { 'X-EP-Portada': '1' },
            credentials: 'same-origin', cache: 'no-store', signal
        };
        const response = await fetch(url, options);
        // El 202 solicita confirmar la cookie una sola vez. El 204 termina el envío.
        if (response.status === 202) await fetch(url, options);
    }

    async function update() {
        if (document.hidden || !navigator.onLine) return stop();
        if (pending) return;
        clearTimeout(timer);
        const request = new AbortController();
        pending = request;
        const timeout = setTimeout(() => request.abort(), 8000);
        try {
            // Dos pestañas que se abren juntas deben recibir la misma cookie.
            const { signal } = request;
            if (navigator.locks) {
                await navigator.locks.request('ep-presencia', { signal }, () => send(signal));
            } else {
                await send(signal);
            }
        } catch {
            // Ante un fallo de red se espera a la siguiente señal programada.
        } finally {
            clearTimeout(timeout);
            if (pending === request) {
                pending = undefined;
                timer = setTimeout(update, 18000 + Math.random() * 2000);
            }
        }
    }

    document.addEventListener('visibilitychange', update);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', update);
    window.addEventListener('offline', stop);
    window.addEventListener('online', update);
    if (document.readyState === 'complete') update();
})();
