(() => {
    let currentUser = null;
    let universidades = [];
    let eventos = [];
    let favoritesSet = new Set();
    let reminders = [];
    let attempts = [];

    let mapInstance = null;
    let markersLayer = null;
    let markerByUniId = new Map();

    const CARRERAS_DESTACADAS = [
        'Todas',
        'Medicina Humana',
        'Ingeniería de Sistemas',
        'Ingeniería Civil',
        'Ingeniería Industrial',
        'Derecho',
        'Administración',
        'Economía',
        'Arquitectura',
        'Psicología',
        'Enfermería',
        'Ingeniería de Minas',
        'Agronomía',
        'Educación',
    ];

    function norm(text) {
        return String(text || '')
            .toLocaleLowerCase('es-PE')
            .normalize('NFD')
            .replace(/\p{M}/gu, '')
            .trim();
    }

    function esc(text) {
        return String(text ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function todayPeru() {
        const parts = Object.fromEntries(
            new Intl.DateTimeFormat('en', {
                timeZone: 'America/Lima',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
            })
                .formatToParts(new Date())
                .map(({ type, value }) => [type, value])
        );
        return `${parts.year}-${parts.month}-${parts.day}`;
    }

    function daysUntil(isoDate) {
        const ms = 86400000;
        const a = Date.parse(`${todayPeru()}T00:00:00Z`);
        const b = Date.parse(`${isoDate}T00:00:00Z`);
        return Math.round((b - a) / ms);
    }

    function formatDateEs(isoDate) {
        if (!isoDate) return '';
        const d = new Date(`${isoDate}T12:00:00Z`);
        return new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
    }

    function googleCalendarUrl(rem) {
        const ymd = rem.fecha_objetivo.replace(/-/g, '');
        const nextDay = new Date(Date.parse(`${rem.fecha_objetivo}T00:00:00Z`) + 86400000)
            .toISOString()
            .slice(0, 10)
            .replace(/-/g, '');
        const params = new URLSearchParams({
            action: 'TEMPLATE',
            text: `[Exámenes Perú] ${rem.titulo}`,
            dates: `${ymd}/${nextDay}`,
            details: `Recordatorio creado en Exámenes Perú (https://examenesperu.netlify.app/mi-cuenta/). Verifica siempre el portal oficial de la universidad.`,
        });
        return `https://calendar.google.com/calendar/render?${params.toString()}`;
    }

    function downloadICS(rem) {
        const ymd = rem.fecha_objetivo.replace(/-/g, '');
        const ics = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Examenes Peru//Recordatorio//ES',
            'BEGIN:VEVENT',
            `UID:ep-${rem.id}@examenesperu.netlify.app`,
            `DTSTART;VALUE=DATE:${ymd}`,
            `SUMMARY:${rem.titulo.replace(/[\r\n]/g, ' ')}`,
            'DESCRIPTION:Recordatorio de Exámenes Perú (https://examenesperu.netlify.app/mi-cuenta/)',
            'END:VEVENT',
            'END:VCALENDAR',
        ].join('\r\n');
        const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `recordatorio-${ymd}.ics`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    // ===========================
    // TABS CONTROLLER
    // ===========================
    const tabs = Array.from(document.querySelectorAll('[data-dash-tab]'));
    const panels = Array.from(document.querySelectorAll('[data-dash-panel]'));

    function activateTab(name) {
        for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.dashTab === name));
        for (const p of panels) p.hidden = p.dataset.dashPanel !== name;
        const bar = document.querySelector('.dash-tabs-bar');
        if (bar && window.scrollY > bar.offsetTop) {
            window.scrollTo({ top: bar.offsetTop - 70, behavior: 'smooth' });
        }
        if (name === 'mapa') {
            initMapIfNeeded();
            setTimeout(() => {
                if (mapInstance) mapInstance.invalidateSize();
                renderMapAndResults();
            }, 60);
        }
    }

    for (const t of tabs) {
        t.addEventListener('click', () => activateTab(t.dataset.dashTab));
    }

    // ===========================
    // HEADER & KPIs
    // ===========================
    function renderUserHeader() {
        const fullName = [currentUser.nombre, currentUser.apellido].filter(Boolean).join(' ') || currentUser.email;
        const initials = ((currentUser.nombre || 'E')[0] + (currentUser.apellido || currentUser.nombre || 'P')[0]).toUpperCase();
        document.getElementById('dash-avatar').textContent = initials;
        document.getElementById('dash-greeting').textContent = `Hola, ${currentUser.nombre || fullName}`;
        const bits = [currentUser.email];
        if (currentUser.carrera_interes) bits.push(`Carrera objetivo: ${currentUser.carrera_interes}`);
        if (currentUser.departamento) bits.push(currentUser.departamento);
        document.getElementById('dash-sub').textContent = bits.join(' · ');
        const mode = window.EPAuth.getMode();
        document.getElementById('dash-mode-pill').textContent =
            mode === 'supabase' ? 'Panel del postulante · Sincronizado con Supabase' : 'Panel del postulante · Sesión local activa';

        // Fill profile form
        document.getElementById('prof-nombre').value = currentUser.nombre || '';
        document.getElementById('prof-apellido').value = currentUser.apellido || '';
        document.getElementById('prof-edad').value = currentUser.edad || '';
        document.getElementById('prof-telefono').value = currentUser.telefono || '';
        document.getElementById('prof-email').value = currentUser.email || '';
        document.getElementById('prof-carrera').value = currentUser.carrera_interes || '';
        document.getElementById('prof-depto').value = currentUser.departamento || '';
    }

    function renderKPIs() {
        document.getElementById('kpi-attempts').innerHTML = `${attempts.length}<small>Se guardan automáticamente</small>`;
        if (attempts.length) {
            const avg = Math.round(attempts.reduce((s, a) => s + Number(a.porcentaje || 0), 0) / attempts.length);
            document.getElementById('kpi-avg').innerHTML = `${avg} %<small>Promedio en ${attempts.length} práctica(s)</small>`;
        } else {
            document.getElementById('kpi-avg').innerHTML = `—<small>Rinde tu primer simulacro</small>`;
        }
        document.getElementById('kpi-favs').innerHTML = `${favoritesSet.size}<small>Con seguimiento de fechas</small>`;
        const pendingRem = reminders.filter((r) => !r.completado).length;
        document.getElementById('kpi-reminders').innerHTML = `${pendingRem}<small>Pagos, cierres y exámenes</small>`;
    }

    // ===========================
    // TAB 1: ATTEMPTS HISTORY
    // ===========================
    function renderAttempts() {
        const container = document.getElementById('attempts-list');
        if (!attempts.length) {
            container.innerHTML = `<p class="calendar-empty" style="margin:0;">Todavía no registras simulacros. Elige cualquiera de las tarjetas de arriba, resuélvelo y pulsa <strong>Corregir simulacro</strong> para ver aquí tu evolución.</p>`;
            return;
        }
        container.innerHTML = attempts
            .map((a) => {
                const cls = a.porcentaje >= 70 ? 'is-high' : a.porcentaje < 45 ? 'is-low' : '';
                const fecha = a.created_at ? new Date(a.created_at).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
                const desglose = Array.isArray(a.desglose) && a.desglose.length
                    ? a.desglose.map((b) => `${esc(b.area)}: ${b.aciertos}/${b.total}`).join(' · ')
                    : '';
                return `<div class="attempt-row">
                    <div>
                        <strong>${esc(a.titulo)}</strong>
                        <small>${fecha}${desglose ? ' · ' + desglose : ''}</small>
                    </div>
                    <span class="score-pill ${cls}">${a.aciertos}/${a.total} (${a.porcentaje} %)</span>
                    <a class="mini-btn" href="${esc(a.ruta || '/simulacros/')}">Volver a practicar →</a>
                </div>`;
            })
            .join('');
    }

    // ===========================
    // TAB 2: INTERACTIVE PERU MAP
    // ===========================
    const PERU_BORDER = [
        [-3.40, -80.28], [-4.45, -79.20], [-4.55, -78.40], [-3.00, -77.60],
        [-0.04, -75.20], [-1.50, -73.70], [-2.60, -70.60], [-4.22, -69.95],
        [-7.30, -73.80], [-9.45, -70.60], [-10.95, -69.57], [-12.50, -68.65],
        [-14.70, -69.15], [-15.70, -69.40], [-17.28, -69.48], [-18.35, -70.38],
        [-17.65, -71.35], [-16.40, -73.20], [-15.40, -75.15], [-13.85, -76.35],
        [-12.05, -77.15], [-10.80, -77.78], [-9.10, -78.60], [-8.12, -79.10],
        [-6.85, -79.95], [-5.80, -81.08], [-4.68, -81.33], [-3.40, -80.28],
    ];

    function initMapIfNeeded() {
        if (mapInstance || typeof window.L === 'undefined') return;
        mapInstance = window.L.map('peru-map', { scrollWheelZoom: true }).setView([-9.8, -75.0], 5);
        window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            maxZoom: 18,
        }).addTo(mapInstance);
        // Contorno vectorial del Perú (visible incluso si la red bloquea mosaicos externos)
        window.L.polygon(PERU_BORDER, {
            color: '#122642',
            weight: 1.5,
            opacity: 0.45,
            fillColor: '#f5efe2',
            fillOpacity: 0.32,
            interactive: false,
        }).addTo(mapInstance);
        markersLayer = window.L.layerGroup().addTo(mapInstance);
    }

    function setupMapFilters() {
        const chipsBox = document.getElementById('career-chips');
        const careerInput = document.getElementById('map-career');
        const regionSelect = document.getElementById('map-region');
        const typeSelect = document.getElementById('map-type');
        const favOnly = document.getElementById('map-fav-only');

        if (currentUser.carrera_interes && !careerInput.value) {
            careerInput.value = currentUser.carrera_interes;
        }

        const regions = [...new Set(universidades.map((u) => u.departamento))].sort((a, b) => a.localeCompare(b, 'es'));
        regionSelect.innerHTML = '<option value="">Todo el Perú</option>' + regions.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join('');

        chipsBox.innerHTML = CARRERAS_DESTACADAS.map((c) => {
            const active = (c === 'Todas' && !careerInput.value) || norm(c) === norm(careerInput.value);
            return `<button type="button" class="career-chip${active ? ' is-active' : ''}" data-career-chip="${esc(c)}">${esc(c)}</button>`;
        }).join('');

        chipsBox.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-career-chip]');
            if (!btn) return;
            const val = btn.dataset.careerChip;
            careerInput.value = val === 'Todas' ? '' : val;
            for (const b of chipsBox.querySelectorAll('.career-chip')) b.classList.toggle('is-active', b === btn);
            renderMapAndResults();
        });

        careerInput.addEventListener('input', () => {
            for (const b of chipsBox.querySelectorAll('.career-chip')) {
                b.classList.toggle('is-active', norm(b.dataset.careerChip) === norm(careerInput.value));
            }
            renderMapAndResults();
        });
        regionSelect.addEventListener('change', renderMapAndResults);
        typeSelect.addEventListener('change', renderMapAndResults);
        favOnly.addEventListener('change', renderMapAndResults);
    }

    function renderMapAndResults() {
        const q = norm(document.getElementById('map-career').value);
        const reg = document.getElementById('map-region').value;
        const tipo = document.getElementById('map-type').value;
        const onlyFav = document.getElementById('map-fav-only').checked;

        const filtered = universidades.filter((u) => {
            if (reg && u.departamento !== reg) return false;
            if (tipo && u.tipo !== tipo) return false;
            if (onlyFav && !favoritesSet.has(u.id)) return false;
            if (!q) return true;
            const hayNombre = norm(`${u.siglas} ${u.nombre} ${u.sede} ${u.departamento}`).includes(q);
            const hayCarrera = u.carreras.some((c) => norm(c).includes(q));
            return hayNombre || hayCarrera;
        });

        document.getElementById('map-count').textContent =
            filtered.length === 1
                ? '1 universidad encontrada en el mapa'
                : `${filtered.length} universidades encontradas en el mapa`;

        // Update Leaflet markers
        if (mapInstance && markersLayer) {
            markersLayer.clearLayers();
            markerByUniId.clear();
            const bounds = [];
            for (const u of filtered) {
                const isFav = favoritesSet.has(u.id);
                const color = isFav ? '#d49a3a' : u.guia ? '#b02532' : '#122642';
                const marker = window.L.circleMarker([u.lat, u.lng], {
                    radius: isFav ? 10 : u.guia ? 8.5 : 7,
                    fillColor: color,
                    color: '#ffffff',
                    weight: 2,
                    opacity: 1,
                    fillOpacity: 0.92,
                });
                const matchingCareers = q
                    ? u.carreras.filter((c) => norm(c).includes(q)).slice(0, 4)
                    : u.carreras.slice(0, 4);
                const popupHtml = `
                    <div style="font-family:Inter,sans-serif;min-width:210px;">
                        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                            <img src="/logos/${esc(u.id)}.png" alt="" width="28" height="28" style="object-fit:contain;">
                            <div>
                                <strong style="color:#122642;font-size:14px;">${esc(u.siglas)}</strong>
                                <div style="font-size:11px;color:#58687d;">${esc(u.sede)}</div>
                            </div>
                        </div>
                        <div style="font-size:12px;color:#31435a;margin-bottom:6px;">${esc(u.nombre)}</div>
                        <div style="font-size:11px;color:#146c43;margin-bottom:8px;"><strong>Carreras:</strong> ${esc(matchingCareers.join(', '))}</div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            ${u.guia ? `<a href="${esc(u.guia)}" style="background:#122642;color:#fff;padding:4px 8px;border-radius:5px;font-size:11px;font-weight:700;text-decoration:none;">Ver guía →</a>` : `<a href="${esc(u.portal)}" target="_blank" rel="noopener" style="background:#122642;color:#fff;padding:4px 8px;border-radius:5px;font-size:11px;font-weight:700;text-decoration:none;">Portal oficial ↗</a>`}
                            <button type="button" data-toggle-fav="${esc(u.id)}" style="background:${isFav ? '#fdf6e6' : '#edf3fa'};color:#122642;border:1px solid #c8c0b2;padding:4px 8px;border-radius:5px;font-size:11px;font-weight:700;cursor:pointer;">${isFav ? '★ Guardada' : '☆ Guardar'}</button>
                        </div>
                    </div>
                `;
                marker.bindPopup(popupHtml);
                marker.addTo(markersLayer);
                markerByUniId.set(u.id, marker);
                bounds.push([u.lat, u.lng]);
            }
            if (bounds.length === 1) {
                mapInstance.setView(bounds[0], 11);
            } else if (bounds.length > 1) {
                mapInstance.fitBounds(bounds, { padding: [30, 30], maxZoom: 9 });
            }
        }

        // Render matching cards grid
        const resultsEl = document.getElementById('map-results');
        if (!filtered.length) {
            resultsEl.innerHTML = `<p class="calendar-empty" style="grid-column:1/-1;margin:0;">No hay universidades con esa combinación de filtros. Prueba otra carrera o limpia el departamento.</p>`;
            return;
        }
        resultsEl.innerHTML = filtered
            .map((u) => {
                const isFav = favoritesSet.has(u.id);
                const sortedCareers = q
                    ? [...u.carreras].sort((a, b) => Number(norm(b).includes(q)) - Number(norm(a).includes(q)))
                    : u.carreras;
                const tags = sortedCareers
                    .slice(0, 5)
                    .map((c) => `<span class="${q && norm(c).includes(q) ? 'is-hit' : ''}">${esc(c)}</span>`)
                    .join('');
                return `<article class="map-uni-card">
                    <div class="fav-id">
                        <img src="/logos/${esc(u.id)}.png" alt="" width="36" height="36" loading="lazy">
                        <div>
                            <h3>${esc(u.siglas)} · ${esc(u.departamento)}</h3>
                            <p>${esc(u.nombre)}</p>
                        </div>
                    </div>
                    <div class="map-tags">${tags}</div>
                    <div class="fav-actions">
                        <button type="button" class="mini-btn" data-fly-uni="${esc(u.id)}">📍 Ver en mapa</button>
                        <button type="button" class="mini-btn ${isFav ? 'mini-btn--gold' : ''}" data-toggle-fav="${esc(u.id)}">${isFav ? '★ Favorita' : '☆ Guardar'}</button>
                        ${u.guia ? `<a class="mini-btn" href="${esc(u.guia)}">Guía →</a>` : `<a class="mini-btn" href="${esc(u.portal)}" target="_blank" rel="noopener">Portal ↗</a>`}
                    </div>
                </article>`;
            })
            .join('');
    }

    // ===========================
    // TAB 3: FAVORITES + VERIFIED DATES
    // ===========================
    function renderFavorites() {
        const picker = document.getElementById('fav-picker');
        picker.innerHTML =
            '<option value="">Selecciona una universidad…</option>' +
            universidades
                .slice()
                .sort((a, b) => a.siglas.localeCompare(b.siglas, 'es'))
                .map((u) => `<option value="${esc(u.id)}">${esc(u.siglas)} — ${esc(u.nombre)} (${esc(u.departamento)})</option>`)
                .join('');

        const list = document.getElementById('fav-list');
        const favUnis = universidades.filter((u) => favoritesSet.has(u.id));
        if (!favUnis.length) {
            list.innerHTML = `<p class="calendar-empty" style="grid-column:1/-1;margin:0;">Aún no has guardado universidades favoritas. Agrégalas arriba o desde el <strong>Mapa de carreras</strong> para seguir aquí sus fechas oficiales.</p>`;
            return;
        }
        const today = todayPeru();
        list.innerHTML = favUnis
            .map((u) => {
                const prox = eventos
                    .filter((e) => e.institucion === u.id && e.fecha >= today)
                    .sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
                let examHtml = `<div class="fav-next-exam">Sin nueva fecha futura confirmada todavía. Revisa su portal oficial o guía.</div>`;
                let remBtn = '';
                if (prox) {
                    const diff = daysUntil(prox.fecha);
                    const badge = diff === 0 ? '¡Es hoy!' : diff === 1 ? 'Mañana' : `Faltan ${diff} días`;
                    examHtml = `<div class="fav-next-exam"><strong>Próximo examen (${formatDateEs(prox.fecha)} · ${badge}):</strong><br>${esc(prox.proceso)}</div>`;
                    remBtn = `<button type="button" class="mini-btn mini-btn--gold" data-quick-rem-title="${esc(`${u.siglas}: ${prox.proceso}`)}" data-quick-rem-date="${esc(prox.fecha)}" data-quick-rem-uni="${esc(u.id)}">🔔 Crear recordatorio</button>`;
                }
                return `<article class="fav-card">
                    <div class="fav-head">
                        <div class="fav-id">
                            <img src="/logos/${esc(u.id)}.png" alt="" width="42" height="42" loading="lazy">
                            <div>
                                <h3>${esc(u.siglas)}</h3>
                                <small>${esc(u.nombre)} · ${esc(u.sede)}</small>
                            </div>
                        </div>
                        <button type="button" class="fav-remove" data-toggle-fav="${esc(u.id)}">Quitar</button>
                    </div>
                    ${examHtml}
                    <div class="fav-actions">
                        ${u.guia ? `<a class="mini-btn" href="${esc(u.guia)}">Ver guía completa →</a>` : ''}
                        <a class="mini-btn" href="${esc(u.portal)}" target="_blank" rel="noopener">Portal oficial ↗</a>
                        ${remBtn}
                    </div>
                </article>`;
            })
            .join('');
    }

    // ===========================
    // TAB 4: REMINDERS
    // ===========================
    function renderReminders() {
        const list = document.getElementById('reminder-list');
        if (!reminders.length) {
            list.innerHTML = `<p class="calendar-empty" style="margin:0;">Todavía no tienes recordatorios. Crea uno arriba o pulsa <strong>Crear recordatorio</strong> desde tus universidades favoritas.</p>`;
            return;
        }
        const tipoLabels = { examen: 'Examen', inscripcion: 'Inscripción', pago: 'Pago bancario', estudio: 'Estudio' };
        list.innerHTML = reminders
            .map((r) => {
                const diff = daysUntil(r.fecha_objetivo);
                const when = diff < 0 ? `Pasó hace ${Math.abs(diff)} d.` : diff === 0 ? '¡Hoy!' : diff === 1 ? 'Mañana' : `En ${diff} días`;
                return `<div class="reminder-item${r.completado ? ' is-done' : ''}">
                    <label class="reminder-left">
                        <input type="checkbox" data-rem-toggle="${esc(r.id)}" ${r.completado ? 'checked' : ''}>
                        <span>
                            <strong>${esc(r.titulo)}</strong>
                            <small>${tipoLabels[r.tipo] || 'Evento'} · ${formatDateEs(r.fecha_objetivo)} (${when})</small>
                        </span>
                    </label>
                    <div class="reminder-right">
                        <a class="mini-btn" href="${googleCalendarUrl(r)}" target="_blank" rel="noopener">Google Calendar ↗</a>
                        <button type="button" class="mini-btn" data-rem-ics="${esc(r.id)}">Descargar .ics</button>
                        <button type="button" class="fav-remove" data-rem-del="${esc(r.id)}">Eliminar</button>
                    </div>
                </div>`;
            })
            .join('');
    }

    function triggerUpcomingBrowserAlerts() {
        if (!('Notification' in window) || Notification.permission !== 'granted') return;
        const shownKey = `ep_notified_${todayPeru()}`;
        if (sessionStorage.getItem(shownKey)) return;
        const urgent = reminders.filter((r) => !r.completado && daysUntil(r.fecha_objetivo) >= 0 && daysUntil(r.fecha_objetivo) <= 7);
        if (urgent.length) {
            sessionStorage.setItem(shownKey, '1');
            new Notification('Exámenes Perú · Recordatorio próximo', {
                body: urgent.slice(0, 2).map((r) => `${r.titulo} (${formatDateEs(r.fecha_objetivo)})`).join(' · '),
                icon: '/logos/favicon.png',
            });
        }
    }

    // ===========================
    // GLOBAL DELEGATED EVENTS
    // ===========================
    document.addEventListener('click', async (e) => {
        const favBtn = e.target.closest('[data-toggle-fav]');
        if (favBtn) {
            const uid = favBtn.dataset.toggleFav;
            const added = await window.EPAuth.toggleFavorite(uid);
            if (added) favoritesSet.add(uid);
            else favoritesSet.delete(uid);
            renderKPIs();
            renderFavorites();
            if (!document.querySelector('[data-dash-panel="mapa"]').hidden) renderMapAndResults();
            return;
        }

        const flyBtn = e.target.closest('[data-fly-uni]');
        if (flyBtn) {
            const uid = flyBtn.dataset.flyUni;
            const u = universidades.find((x) => x.id === uid);
            if (u && mapInstance) {
                mapInstance.setView([u.lat, u.lng], 12, { animate: true });
                const m = markerByUniId.get(uid);
                if (m) m.openPopup();
                document.getElementById('peru-map').scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            return;
        }

        const qRem = e.target.closest('[data-quick-rem-title]');
        if (qRem) {
            await window.EPAuth.addReminder({
                titulo: qRem.dataset.quickRemTitle,
                fecha_objetivo: qRem.dataset.quickRemDate,
                universidad_id: qRem.dataset.quickRemUni,
                tipo: 'examen',
            });
            reminders = await window.EPAuth.getReminders();
            renderKPIs();
            renderReminders();
            activateTab('recordatorios');
            return;
        }

        const icsBtn = e.target.closest('[data-rem-ics]');
        if (icsBtn) {
            const rem = reminders.find((r) => String(r.id) === icsBtn.dataset.remIcs);
            if (rem) downloadICS(rem);
            return;
        }

        const delBtn = e.target.closest('[data-rem-del]');
        if (delBtn) {
            await window.EPAuth.deleteReminder(delBtn.dataset.remDel);
            reminders = await window.EPAuth.getReminders();
            renderKPIs();
            renderReminders();
        }
    });

    document.addEventListener('change', async (e) => {
        const chk = e.target.closest('[data-rem-toggle]');
        if (chk) {
            await window.EPAuth.toggleReminder(chk.dataset.remToggle);
            reminders = await window.EPAuth.getReminders();
            renderKPIs();
            renderReminders();
        }
    });

    document.getElementById('btn-add-fav').addEventListener('click', async () => {
        const uid = document.getElementById('fav-picker').value;
        if (!uid) return;
        if (!favoritesSet.has(uid)) {
            await window.EPAuth.toggleFavorite(uid);
            favoritesSet.add(uid);
            renderKPIs();
            renderFavorites();
        }
    });

    document.getElementById('form-reminder').addEventListener('submit', async (e) => {
        e.preventDefault();
        await window.EPAuth.addReminder({
            titulo: document.getElementById('rem-title').value,
            fecha_objetivo: document.getElementById('rem-date').value,
            tipo: document.getElementById('rem-type').value,
        });
        document.getElementById('rem-title').value = '';
        reminders = await window.EPAuth.getReminders();
        renderKPIs();
        renderReminders();
    });

    document.getElementById('btn-notify-perm').addEventListener('click', async () => {
        const status = document.getElementById('notify-status');
        if (!('Notification' in window)) {
            status.textContent = 'Tu navegador no soporta notificaciones nativas.';
            return;
        }
        const perm = await Notification.requestPermission();
        status.textContent =
            perm === 'granted'
                ? '✓ Notificaciones activadas para próximos exámenes.'
                : 'Permiso no concedido; siempre puedes usar Google Calendar o .ics.';
        if (perm === 'granted') triggerUpcomingBrowserAlerts();
    });

    document.getElementById('form-profile').addEventListener('submit', async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById('profile-alert');
        try {
            currentUser = await window.EPAuth.updateProfile({
                nombre: document.getElementById('prof-nombre').value,
                apellido: document.getElementById('prof-apellido').value,
                edad: document.getElementById('prof-edad').value,
                telefono: document.getElementById('prof-telefono').value,
                carrera_interes: document.getElementById('prof-carrera').value,
                departamento: document.getElementById('prof-depto').value,
            });
            renderUserHeader();
            alertEl.className = 'auth-alert auth-alert--success';
            alertEl.textContent = '✓ Datos de tu perfil guardados correctamente.';
            alertEl.hidden = false;
        } catch (err) {
            alertEl.className = 'auth-alert auth-alert--error';
            alertEl.textContent = err.message || 'No se pudo actualizar el perfil.';
            alertEl.hidden = false;
        }
    });

    document.getElementById('btn-logout').addEventListener('click', async () => {
        await window.EPAuth.logout();
        location.href = '/acceso/';
    });

    // ===========================
    // BOOTSTRAP DASHBOARD
    // ===========================
    (async () => {
        await window.EPAuth.init();
        const session = await window.EPAuth.getSession();
        if (!session) {
            document.getElementById('dash-guest').hidden = false;
            return;
        }
        currentUser = session.user;
        document.getElementById('dash-app').hidden = false;

        const [mapaData, cronoData, favs, atts, rems] = await Promise.all([
            fetch('/data/mapa-universidades.json').then((r) => r.json()).catch(() => ({ universidades: [] })),
            fetch('/data/cronogramas-verificados.json').then((r) => r.json()).catch(() => ({ eventos: [] })),
            window.EPAuth.getFavorites(),
            window.EPAuth.getAttempts(),
            window.EPAuth.getReminders(),
        ]);

        universidades = mapaData.universidades || [];
        eventos = cronoData.eventos || [];
        favoritesSet = new Set(favs.map((f) => f.universidad_id));
        attempts = atts || [];
        reminders = rems || [];

        renderUserHeader();
        renderKPIs();
        renderAttempts();
        setupMapFilters();
        renderFavorites();
        renderReminders();
        triggerUpcomingBrowserAlerts();

        // Deep-link tab support (e.g. /mi-cuenta/#mapa)
        const hashTab = location.hash.replace('#', '');
        if (['resumen', 'mapa', 'favoritas', 'recordatorios', 'perfil'].includes(hashTab)) {
            activateTab(hashTab);
        }
    })();
})();
