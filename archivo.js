(() => {
    function normalizar(texto) {
        return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es").trim();
    }

    const archivos = document.getElementById("archive-universities");
    if (archivos) {
        const tarjetas = Array.from(archivos.querySelectorAll(".archive-item"), tarjeta => ({
            tarjeta,
            texto: normalizar(tarjeta.querySelector("summary").textContent),
        }));
        const busqueda = document.getElementById("archive-search");
        const cantidad = document.getElementById("archive-count");
        const sinResultados = document.getElementById("archive-empty");

        busqueda.addEventListener("input", () => {
            const consulta = normalizar(busqueda.value);
            let visibles = 0;
            for (const { tarjeta, texto } of tarjetas) {
                tarjeta.hidden = !texto.includes(consulta);
                if (!tarjeta.hidden) visibles++;
            }
            cantidad.textContent = visibles === 1 ? "1 archivo de universidad" : `${visibles} archivos de universidades`;
            sinResultados.hidden = visibles !== 0;
        });
        document.getElementById("archive-filter").hidden = false;
    }

    const tabla = document.getElementById("score-table");
    if (tabla) {
        const cuerpo = tabla.tBodies[0];
        const filas = Array.from(cuerpo.rows, fila => {
            const nombre = fila.cells[0].querySelector("a").textContent;
            const norm = normalizar(nombre);
            return {
                fila,
                nombre,
                norm,
                minimo: fila.cells[1].dataset.score ? Number(fila.cells[1].dataset.score) : -Infinity,
                maximo: fila.cells[2].dataset.score ? Number(fila.cells[2].dataset.score) : -Infinity,
            };
        });
        const busqueda = document.getElementById("score-search");
        const orden = document.getElementById("score-order");
        const targetInput = document.getElementById("score-target");
        const cantidad = document.getElementById("score-count");
        const sinResultados = document.getElementById("score-empty");
        const chips = Array.from(document.querySelectorAll("[data-score-chip]"));
        let filtroGrupo = "todas";

        function coincideGrupo(norm) {
            if (filtroGrupo === "todas") return true;
            if (filtroGrupo === "sedes") {
                return norm.includes(" - ") || norm.includes("s.j.l") || norm.includes("huaral") ||
                    norm.includes("villa rica") || norm.includes("oyon") || norm.includes("chilca") || norm.includes("huarmey");
            }
            if (filtroGrupo === "salud") {
                return /(medicina|enfermeria|obstetricia|odontologia|farmacia|nutricion|tecnologia medica|psicologia|veterinaria|toxicologia)/.test(norm);
            }
            if (filtroGrupo === "ingenieria") {
                return /(ingenieria|sistemas|software|arquitectura|computacion|investigacion operativa|matematica|fisica|quimica|estadistica|geologia)/.test(norm);
            }
            if (filtroGrupo === "gestion") {
                return /(administracion|contabilidad|economia|derecho|comunicacion|educacion|historia|literatura|sociologia|trabajo social|turismo|presupuesto|auditoria)/.test(norm);
            }
            return true;
        }

        function actualizarPuntajes() {
            const consulta = normalizar(busqueda.value);
            const puntajeUsuario = targetInput && targetInput.value.trim() !== "" ? Number(targetInput.value) : null;
            let visibles = 0;
            let alcanzables = 0;

            for (const { fila, norm, minimo } of filas) {
                const cumpleTexto = norm.includes(consulta);
                const cumpleGrupo = coincideGrupo(norm);
                const cumplePuntaje = puntajeUsuario === null || Number.isNaN(puntajeUsuario)
                    ? true
                    : (minimo > -Infinity && minimo <= puntajeUsuario);

                fila.hidden = !(cumpleTexto && cumpleGrupo && cumplePuntaje);
                fila.classList.toggle("is-match", !fila.hidden && puntajeUsuario !== null && !Number.isNaN(puntajeUsuario));
                if (!fila.hidden) {
                    visibles++;
                    if (puntajeUsuario !== null && !Number.isNaN(puntajeUsuario)) alcanzables++;
                }
            }

            if (puntajeUsuario !== null && !Number.isNaN(puntajeUsuario)) {
                cantidad.textContent = alcanzables === 1
                    ? `1 carrera con mínimo 2027-I ≤ ${puntajeUsuario} pts (referencia histórica)`
                    : `${alcanzables} carreras y sedes con mínimo 2027-I ≤ ${puntajeUsuario} pts (referencia histórica)`;
            } else {
                cantidad.textContent = visibles === 1 ? "1 carrera o sede" : `${visibles} carreras y sedes`;
            }
            sinResultados.hidden = visibles !== 0;
            tabla.parentElement.scrollTop = 0;
        }

        orden.addEventListener("change", () => {
            const criterio = orden.value;
            filas.sort((a, b) => {
                const diferencia = criterio === "escuela" ? 0 : b[criterio] - a[criterio];
                return diferencia || a.nombre.localeCompare(b.nombre, "es");
            });
            cuerpo.append(...filas.map(({ fila }) => fila));
            actualizarPuntajes();
        });

        for (const chip of chips) {
            chip.addEventListener("click", () => {
                filtroGrupo = chip.dataset.scoreChip;
                for (const other of chips) {
                    other.setAttribute("aria-pressed", String(other === chip));
                }
                actualizarPuntajes();
            });
        }

        busqueda.addEventListener("input", actualizarPuntajes);
        if (targetInput) targetInput.addEventListener("input", actualizarPuntajes);
        document.getElementById("score-filter").hidden = false;
        const chipsBar = document.getElementById("score-chips");
        if (chipsBar) chipsBar.hidden = false;
        cantidad.hidden = false;
    }

    function mostrarArchivoEnlazado() {
        const destino = document.getElementById(location.hash.slice(1));
        if (destino instanceof HTMLDetailsElement) {
            destino.open = true;
            destino.scrollIntoView();
        }
    }

    mostrarArchivoEnlazado();
    window.addEventListener("hashchange", mostrarArchivoEnlazado);
})();
