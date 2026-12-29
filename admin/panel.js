(() => {
    const $ = id => document.getElementById(id);
    const formato = opciones => new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', ...opciones });
    const dia = formato({ weekday: 'long', day: 'numeric', month: 'long' });
    const hora = formato({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const horaExacta = formato({ hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    let picos = [], consulta, timer, cierre;
    const mensajes = {
        401: 'Usuario o contraseña incorrectos.',
        403: 'Abre el panel desde el mismo sitio para continuar.',
        429: 'Demasiados intentos. Espera un minuto para volver a intentarlo.',
        503: 'El acceso de administración no está disponible en este servidor.'
    };

    async function solicitar(method, data, signal) {
        const respuesta = await fetch('/admin/sesion', {
            method, credentials: 'same-origin', cache: 'no-store', signal,
            headers: { 'X-EP-Admin': '1', 'Content-Type': 'application/json' },
            body: data ? JSON.stringify(data) : undefined
        });
        if (!respuesta.ok) throw respuesta.status;
        if (method === 'GET') return respuesta.json();
    }

    function cancelar() {
        clearTimeout(timer);
        consulta?.abort();
        consulta = null;
    }

    function limpiar() {
        cancelar();
        clearTimeout(cierre);
        picos = [];
        $('actividad').hidden = $('salir').hidden = true;
        for (const id of ['activas','hora','pico','cobertura','momento','consulta','dia','filas']) $(id).replaceChildren();
        $('login').reset();
    }

    function acceso(mensaje = '') {
        limpiar();
        $('aviso').hidden = true;
        $('acceso').hidden = false;
        $('error').hidden = !mensaje;
        $('error').textContent = mensaje;
    }

    function dibujarHoras() {
        const filas = $('filas');
        filas.replaceChildren();
        const max = Math.max(1, ...picos.map(p => p.pico));
        for (const punto of picos.filter(p => dia.format(p.hora) === $('dia').value)) {
            const tr = document.createElement('tr');
            const th = document.createElement('th');
            th.scope = 'row';
            th.textContent = hora.format(punto.hora);
            const td = document.createElement('td');
            const barra = document.createElement('meter');
            barra.max = max;
            barra.value = punto.pico;
            barra.setAttribute('aria-hidden', 'true');
            td.append(barra, String(punto.pico));
            tr.append(th, td);
            filas.append(tr);
        }
    }

    function pintar({ resumen, vence }) {
        $('acceso').hidden = $('aviso').hidden = true;
        $('actividad').hidden = $('salir').hidden = false;
        $('sin-datos').hidden = Boolean(resumen);
        $('reporte').hidden = !resumen;
        $('consulta').textContent = 'Lima · ' + horaExacta.format(resumen?.consultado || Date.now()) + ' · Actualización cada 10 s';
        clearTimeout(cierre);
        cierre = setTimeout(() => acceso('La sesión ha vencido.'), Math.max(0, vence - Date.now()));
        if (!resumen) return;
        $('activas').textContent = resumen.activas;
        $('hora').textContent = resumen.ultimaHora;
        $('cobertura').textContent = resumen.horaCompleta ? 'Últimos 60 minutos' : 'Desde las ' + hora.format(resumen.desde);
        picos = resumen.picos.sort((a,b) => b.hora - a.hora);
        const mayor = picos.reduce((max, p) => !max || p.pico > max.pico ? p : max, null);
        $('pico').textContent = mayor?.pico ?? '–';
        $('momento').textContent = mayor ? dia.format(mayor.hora) + ', ' + hora.format(mayor.hora) : 'Sin mediciones recientes';
        const seleccion = $('dia').value;
        const sigueHoy = !seleccion || seleccion === $('dia').options[0]?.value;
        const dias = [...new Set(picos.map(p => dia.format(p.hora)))];
        $('dia').replaceChildren(...dias.map(d => new Option(d, d)));
        if (!sigueHoy && dias.includes(seleccion)) $('dia').value = seleccion;
        $('dia').hidden = !picos.length;
        $('sin-picos').hidden = Boolean(picos.length);
        dibujarHoras();
    }

    async function consultar() {
        cancelar();
        if (document.hidden) return;
        const peticion = new AbortController();
        consulta = peticion;
        $('actualizar').disabled = true;
        const timeout = setTimeout(() => peticion.abort(), 9000);
        try {
            const data = await solicitar('GET', null, peticion.signal);
            if (consulta === peticion) pintar(data);
        } catch (error) {
            if (consulta !== peticion) return;
            if (error === 401) return acceso($('actividad').hidden ? '' : 'La sesión ha finalizado.');
            const mensaje = mensajes[error] || 'No se pudo actualizar el informe. Comprueba la conexión.';
            if ($('actividad').hidden) return acceso(mensaje);
            $('aviso').textContent = mensaje;
            $('aviso').hidden = false;
            $('reporte').hidden = $('sin-datos').hidden = true;
        } finally {
            clearTimeout(timeout);
            $('actualizar').disabled = false;
            if (consulta === peticion && !$('actividad').hidden) timer = setTimeout(consultar, 10000);
        }
    }

    $('dia').onchange = dibujarHoras;
    $('actualizar').onclick = consultar;
    $('login').onsubmit = async evento => {
        evento.preventDefault();
        $('entrar').disabled = true;
        $('error').hidden = true;
        try {
            const accion = solicitar('POST', { usuario: $('usuario').value.trim(), clave: $('clave').value });
            $('clave').value = '';
            await accion;
            $('acceso').hidden = true;
            await consultar();
        } catch (error) {
            $('error').textContent = mensajes[error] || 'No se pudo iniciar sesión. Vuelve a intentarlo.';
            $('error').hidden = false;
            $('clave').focus();
        } finally {
            $('entrar').disabled = false;
        }
    };
    $('salir').onclick = async () => {
        limpiar();
        try {
            await solicitar('DELETE');
            acceso();
        } catch (error) {
            if (error === 401) return acceso();
            $('aviso').hidden = false;
            $('aviso').textContent = 'No se pudo confirmar el cierre. Vuelve a intentarlo.';
            $('salir').hidden = false;
        }
    };
    window.addEventListener('pagehide', limpiar);
    window.addEventListener('pageshow', consultar);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) cancelar();
        else if ($('acceso').hidden) consultar();
    });
})();
