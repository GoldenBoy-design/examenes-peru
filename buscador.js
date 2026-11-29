function iniciarBuscadorUniversitario() {
    if (typeof accessibleAutocomplete !== 'function') return;

    const fichas = new Map();
    const siglas = new Map();
    for (const ficha of document.querySelectorAll('.directory-item')) {
        const sigla = ficha.querySelector('.directory-code').firstChild.textContent.trim();
        const nombre = ficha.querySelector('.directory-name').textContent.trim();
        const etiqueta = `${sigla} · ${nombre} · ${ficha.dataset.region}`;
        fichas.set(etiqueta, ficha);
        siglas.set(searchable(sigla), etiqueta);
    }

    accessibleAutocomplete({
        element: document.getElementById('finder-field'),
        id: 'finder-input',
        placeholder: 'Sigla, nombre o región',
        minLength: 1,
        confirmOnBlur: false,
        source(consulta, responder) {
            const texto = searchable(consulta.trim());
            const exacta = siglas.get(texto);
            responder(exacta ? [exacta] : [...fichas.keys()].filter(etiqueta => searchable(etiqueta).includes(texto)));
        },
        onConfirm(etiqueta) {
            const ficha = fichas.get(etiqueta);
            if (!ficha) return;
            search.value = '';
            region.value = '';
            updateDirectory();
            // Espera a que el plugin termine de cerrar la lista y devolver el foco.
            requestAnimationFrame(() => {
                location.hash = ficha.id;
                ficha.scrollIntoView({ block: 'center' });
                ficha.querySelector('.directory-name a').focus({ preventScroll: true });
            });
        },
        tNoResults: () => 'Sin coincidencias',
        tStatusQueryTooShort: () => 'Escribe al menos una letra.',
        tStatusNoResults: () => 'Sin coincidencias.',
        tStatusSelectedOption: (opcion, total, indice) => `${opcion}, ${indice + 1} de ${total}.`,
        tStatusResults: (total, seleccionado) => `${total} coincidencias. ${seleccionado || ''}`,
        tAssistiveHint: () => 'Usa las flechas para recorrer las universidades y pulsa Intro para ir a la ficha.'
    });
    document.getElementById('finder-enhanced').hidden = false;
}

iniciarBuscadorUniversitario();
