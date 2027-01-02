(() => {
    const porId = id => document.getElementById(id);
    const normalizar = texto => texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    const busqueda = porId('buscar-carrera');
    const duracion = porId('duracion');
    const limpiar = porId('limpiar-carreras');
    const areas = [...document.querySelectorAll('.sen-area')].map(grupo => ({
        grupo,
        contador: grupo.querySelector('summary span'),
        filas: [...grupo.querySelectorAll('li')].map(fila => ({
            fila,
            texto: normalizar(grupo.querySelector('summary').firstChild.textContent + ' ' + fila.querySelector('a').textContent)
        }))
    }));

    function filtrar() {
        const consulta = normalizar(busqueda.value.trim());
        const palabras = consulta.split(/\s+/);
        const activo = Boolean(consulta || duracion.value);
        let total = 0;
        for (const { grupo, contador, filas } of areas) {
            let cantidad = 0;
            for (const { fila, texto } of filas) {
                fila.hidden = (duracion.value && duracion.value !== fila.dataset.semestres)
                    || !palabras.every(palabra => texto.includes(palabra));
                if (!fila.hidden) cantidad++;
            }
            grupo.hidden = !cantidad;
            grupo.open = activo && cantidad > 0;
            contador.textContent = cantidad;
            total += cantidad;
        }
        limpiar.hidden = !activo;
        porId('resultados-carreras').textContent = !total ? 'Sin coincidencias. Prueba con otra carrera.'
            : total === 1 ? '1 opción' : total + ' opciones';
    }
    limpiar.onclick = () => {
        duracion.value = busqueda.value = '';
        filtrar();
        busqueda.focus();
    };
    busqueda.oninput = duracion.onchange = filtrar;
    porId('filtros-carreras').hidden = porId('resultados-carreras').parentElement.hidden = false;
    filtrar();

    const sedes = [...porId('lista-sedes').children].map(fila => ({
        fila, texto: normalizar([...fila.children].map(el => el.textContent).join(' '))
    }));
    const ciudad = porId('buscar-sede');
    function filtrarSedes() {
        const palabras = normalizar(ciudad.value.trim()).split(/\s+/);
        for (const {fila, texto} of sedes) fila.hidden = !palabras.every(p => texto.includes(p));
        porId('sin-sedes').hidden = sedes.some(({fila}) => !fila.hidden);
    }
    porId('filtro-sedes').hidden = false;
    ciudad.oninput = filtrarSedes;
    filtrarSedes();
})();
