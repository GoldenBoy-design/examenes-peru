// El directorio se publica íntegro en HTML. La mejora interactiva conserva
// las fichas enlazadas directamente y busca en todas las universidades.
(() => {
    const el = id => document.getElementById(id);
    const campo = el('directory-search');
    const region = el('directory-region');
    const mas = el('directory-more');
    const limpiar = valor => valor.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    const fichas = Array.from(el('directory-list').children, nodo => ({
        nodo, siglas: limpiar(nodo.dataset.siglas), texto: limpiar(nodo.textContent)
    }));
    const siglas = new Set(fichas.map(f => f.siglas));
    let limite = 12;
    function filtrar() {
        const palabras = limpiar(campo.value.trim()).split(/\s+/);
        let total = 0;
        for (const ficha of fichas) {
            const coincide = (!region.value || ficha.nodo.dataset.region === region.value) &&
                palabras.every(p => siglas.has(p) ? ficha.siglas === p : ficha.texto.includes(p));
            ficha.nodo.hidden = !coincide || ++total > limite;
        }
        el('directory-count').textContent = total === 1 ? '1 universidad' : total + ' universidades';
        el('directory-empty').hidden = total > 0;
        mas.hidden = total <= limite;
        mas.textContent = 'Ver más universidades (' + Math.max(0, total - limite) + ')';
    }
    function reiniciar() {
        limite = 12;
        filtrar();
    }
    function abrirEnlace() {
        const posicion = fichas.findIndex(f => f.nodo.id && '#' + f.nodo.id === location.hash);
        if (posicion < 0) return;
        campo.value = region.value = '';
        limite = Math.max(12, posicion + 1);
        filtrar();
        fichas[posicion].nodo.scrollIntoView();
    }
    campo.addEventListener('input', reiniciar);
    region.addEventListener('change', reiniciar);
    mas.addEventListener('click', () => {
        const anterior = limite;
        limite += 12;
        filtrar();
        const ficha = fichas.filter(f => !f.nodo.hidden)[anterior];
        ficha?.nodo.querySelector('a')?.focus();
    });
    el('directory-filter').hidden = false;
    window.addEventListener('hashchange', abrirEnlace);
    reiniciar();
    abrirEnlace();
})();
