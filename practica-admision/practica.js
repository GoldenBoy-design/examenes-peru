(() => {
    const main = document.querySelector('main');
    const boton = document.getElementById('corregir');
    const resultado = document.getElementById('resultado');
    const tituloResultado = document.getElementById('titulo-resultado');
    const resumenResultado = document.getElementById('resumen-resultado');
    if (!main || !boton || !resultado) return;

    const todasPreguntas = Array.from(main.querySelectorAll('.pregunta'));
    const areas = Array.from(resultado.querySelectorAll('[data-area]'), (contador) => ({
        contador,
        preguntas: Array.from(document.querySelectorAll(`#${contador.dataset.area} .pregunta`)),
    }));

    // Build sticky progress & optional timer toolbar
    const firstSection = main.querySelector('section');
    let progressText = null;
    let progressFill = null;

    if (firstSection && todasPreguntas.length) {
        const toolbar = document.createElement('div');
        toolbar.className = 'quiz-toolbar';
        toolbar.setAttribute('aria-label', 'Progreso de la práctica');

        const minutos = Number(main.dataset.minutos || 20);
        let segundosRestantes = minutos * 60;
        let timerId = null;

        const fmt = (s) => {
            const m = Math.floor(s / 60);
            const r = s % 60;
            return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
        };

        toolbar.innerHTML = `
            <div class="quiz-progress-wrap">
                <span class="quiz-progress-text" id="quiz-progress-text">Respondidas: 0 de ${todasPreguntas.length}</span>
                <div class="quiz-progress-track" aria-hidden="true"><div class="quiz-progress-fill" id="quiz-progress-fill"></div></div>
            </div>
            <div class="quiz-timer-group">
                <span class="quiz-timer-display" id="quiz-timer-display" aria-label="Tiempo sugerido">${fmt(segundosRestantes)}</span>
                <button type="button" class="quiz-timer-btn" id="quiz-timer-toggle">Iniciar cronómetro</button>
            </div>
        `;
        firstSection.insertAdjacentElement('afterend', toolbar);
        progressText = document.getElementById('quiz-progress-text');
        progressFill = document.getElementById('quiz-progress-fill');

        const display = document.getElementById('quiz-timer-display');
        const toggleBtn = document.getElementById('quiz-timer-toggle');
        toggleBtn.addEventListener('click', () => {
            if (timerId) {
                clearInterval(timerId);
                timerId = null;
                toggleBtn.textContent = 'Reanudar';
            } else {
                if (segundosRestantes <= 0) segundosRestantes = minutos * 60;
                toggleBtn.textContent = 'Pausar';
                timerId = setInterval(() => {
                    segundosRestantes = Math.max(0, segundosRestantes - 1);
                    display.textContent = fmt(segundosRestantes);
                    if (segundosRestantes === 0) {
                        clearInterval(timerId);
                        timerId = null;
                        toggleBtn.textContent = 'Tiempo cumplido';
                    }
                }, 1000);
            }
        });
    }

    function actualizarProgreso() {
        if (!progressText || !progressFill) return;
        const respondidas = todasPreguntas.filter((p) => p.querySelector('input:checked')).length;
        progressText.textContent = `Respondidas: ${respondidas} de ${todasPreguntas.length}`;
        progressFill.style.width = `${Math.round((respondidas / todasPreguntas.length) * 100)}%`;
    }

    function ponerFeedback(pregunta, clase, texto) {
        pregunta.classList.remove('is-correct', 'is-wrong', 'is-blank');
        let badge = pregunta.querySelector('.pregunta-feedback');
        if (!clase) {
            if (badge) badge.remove();
            return;
        }
        pregunta.classList.add(clase);
        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'pregunta-feedback';
            pregunta.querySelector('legend').insertAdjacentElement('afterend', badge);
        }
        badge.textContent = texto;
    }

    function actualizarResultado() {
        let total = 0;
        let aciertos = 0;
        let sinResponder = 0;

        for (const { contador, preguntas } of areas) {
            let aciertosArea = 0;
            for (const pregunta of preguntas) {
                const respuesta = pregunta.querySelector('input:checked');
                if (!respuesta) {
                    sinResponder += 1;
                    ponerFeedback(pregunta, 'is-blank', 'Sin responder');
                } else if (respuesta.value === pregunta.dataset.correcta) {
                    aciertosArea += 1;
                    ponerFeedback(pregunta, 'is-correct', 'Respuesta correcta');
                } else {
                    ponerFeedback(pregunta, 'is-wrong', `Incorrecta · Clave: ${pregunta.dataset.correcta.toUpperCase()}`);
                }
            }
            const pctArea = preguntas.length ? Math.round((aciertosArea / preguntas.length) * 100) : 0;
            contador.textContent = `${aciertosArea} de ${preguntas.length} (${pctArea} %)`;
            total += preguntas.length;
            aciertos += aciertosArea;
        }

        const pctTotal = total ? Math.round((aciertos / total) * 100) : 0;
        resumenResultado.textContent = `Puntaje: ${aciertos} de ${total} aciertos (${pctTotal} %). Sin responder: ${sinResponder}.`;
        return { aciertos, total, sinResponder, pctTotal };
    }

    async function guardarYMostrarEstado(stats) {
        let banner = document.getElementById('sim-auth-banner');
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'sim-auth-banner';
            banner.className = 'sim-auth-banner';
            resultado.appendChild(banner);
        }
        const desglose = areas.map(({ contador, preguntas }) => {
            const label = contador.parentElement?.querySelector('dt')?.textContent?.trim() || 'Bloque';
            let ok = 0;
            for (const p of preguntas) {
                const r = p.querySelector('input:checked');
                if (r && r.value === p.dataset.correcta) ok += 1;
            }
            return { area: label, aciertos: ok, total: preguntas.length };
        });

        if (window.EPAuth) {
            try {
                await window.EPAuth.init();
                const session = await window.EPAuth.getSession();
                if (session) {
                    await window.EPAuth.saveAttempt({
                        simulacro_slug: location.pathname.replace(/^\/|\/$/g, '') || 'practica-admision',
                        titulo: document.querySelector('h1')?.textContent?.trim() || document.title,
                        ruta: location.pathname,
                        aciertos: stats.aciertos,
                        total: stats.total,
                        sin_responder: stats.sinResponder,
                        porcentaje: stats.pctTotal,
                        desglose,
                    });
                    banner.className = 'sim-auth-banner sim-auth-banner--saved';
                    banner.innerHTML = `<span><strong>✓ Resultado guardado</strong> en tu cuenta (${session.user.nombre || session.user.email}).</span><a href="/mi-cuenta/" style="font-weight:700;">Ver historial en Mi panel →</a>`;
                    return;
                }
            } catch (err) {
                console.warn('No se pudo guardar el intento:', err);
            }
        }
        banner.className = 'sim-auth-banner';
        banner.innerHTML = `<span><strong>¿Quieres guardar tus puntajes?</strong> Únete gratis para ver tu evolución, el mapa de carreras y recordatorios.</span><a href="/acceso/#registro" style="font-weight:700;">Crear cuenta gratis →</a>`;
    }

    // Wrap action buttons cleanly
    const actions = document.createElement('div');
    actions.className = 'quiz-actions';
    boton.parentElement.insertBefore(actions, boton);
    actions.appendChild(boton);

    const btnSoluciones = document.createElement('button');
    btnSoluciones.type = 'button';
    btnSoluciones.className = 'quiz-secondary-btn';
    btnSoluciones.textContent = 'Abrir todas las soluciones';
    btnSoluciones.hidden = true;
    actions.appendChild(btnSoluciones);

    const btnReiniciar = document.createElement('button');
    btnReiniciar.type = 'button';
    btnReiniciar.className = 'quiz-secondary-btn';
    btnReiniciar.textContent = 'Reiniciar práctica';
    btnReiniciar.hidden = true;
    actions.appendChild(btnReiniciar);

    boton.addEventListener('click', () => {
        resultado.hidden = false;
        btnSoluciones.hidden = false;
        btnReiniciar.hidden = false;
        const stats = actualizarResultado();
        guardarYMostrarEstado(stats);
        tituloResultado.focus();
    });

    btnSoluciones.addEventListener('click', () => {
        const detalles = main.querySelectorAll('.pregunta details');
        const abrir = Array.from(detalles).some((d) => !d.open);
        for (const d of detalles) d.open = abrir;
        btnSoluciones.textContent = abrir ? 'Ocultar soluciones' : 'Abrir todas las soluciones';
    });

    btnReiniciar.addEventListener('click', () => {
        for (const input of main.querySelectorAll('.pregunta input:checked')) input.checked = false;
        for (const p of todasPreguntas) {
            ponerFeedback(p, '', '');
            const d = p.querySelector('details');
            if (d) d.open = false;
        }
        resultado.hidden = true;
        btnSoluciones.hidden = true;
        btnReiniciar.hidden = true;
        btnSoluciones.textContent = 'Abrir todas las soluciones';
        actualizarProgreso();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    main.addEventListener('change', () => {
        actualizarProgreso();
        if (!resultado.hidden) actualizarResultado();
    });

    boton.hidden = false;
    actualizarProgreso();
})();
