const instituteEvents = document.getElementById('institute-events');
const instituteStatus = document.getElementById('institute-status');
const instituteRegion = document.getElementById('institute-region');
const instituteKind = document.getElementById('institute-kind');
const instituteMore = document.getElementById('institute-more');
const institutePageSize = Math.max(24, instituteEvents.childElementCount);
const instituteControls = document.getElementById('institute-controls');
const instituteMonths = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
let instituteRequest;
let instituteRecords;
let instituteMatches = [];
let instituteShown = 0;

function searchable(text) {
    return text.toLocaleLowerCase('es-PE').normalize('NFD').replace(/\p{M}/gu, '');
}

function peruDateTime() {
    const formatter = new Intl.DateTimeFormat('en', {
        timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
    const parts = Object.fromEntries(formatter.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    return { date: [parts.year, parts.month, parts.day].join('-'), time: `${parts.hour}:${parts.minute}` };
}

function instituteNode(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
}

function instituteLink(url, label) {
    const link = instituteNode('a', 'official-link', label);
    link.href = url;
    return link;
}

function instituteDate(row, today) {
    const dateColumn = instituteNode('div', 'event-date');
    if (!row.fecha) {
        dateColumn.append(instituteNode('span', 'event-period', row.periodo || 'Fecha por verificar'));
        return dateColumn;
    }

    const time = instituteNode('time');
    time.dateTime = row.fecha;
    const exact = row.fecha.length === 10;
    const date = new Date(exact ? row.fecha : `${row.fecha}-01`);
    if (exact) time.append(instituteNode('span', 'event-day', String(date.getUTCDate())));
    time.append(instituteNode('span', exact ? 'event-month' : 'event-period', instituteMonths.format(date)));
    dateColumn.append(time);

    const past = row.fecha < today.slice(0, row.fecha.length);
    const status = past ? 'Fecha pasada' : exact ? 'Examen programado' : 'Día por confirmar';
    dateColumn.append(instituteNode('span', `event-state ${past ? 'is-past' : 'is-soon'}`, status));
    return dateColumn;
}

function instituteCard(row, today) {
    const item = instituteNode('li', 'event institute-event');
    item.id = `instituto-${row.codigo}`;
    const detail = instituteNode('div', 'event-detail');
    const description = instituteNode('div');
    const place = instituteNode('div', 'event-location');
    const admission = instituteNode('div', 'event-deadline');
    if (row.logo) {
        const logo = instituteNode('span', 'institution-logo');
        const img = document.createElement('img');
        img.src = row.logo;
        img.alt = `Logo de ${row.nombre}`;
        img.loading = 'lazy';
        logo.append(img);
        detail.append(logo);
    }
    description.append(instituteNode('h3', null, row.nombre), instituteNode('p', 'event-process', row.proceso));
    if (row.inscripcion?.fin) {
        const cierre = new Date(row.inscripcion.fin).toLocaleDateString('es-PE', { dateStyle: 'long', timeZone: 'UTC' });
        description.append(instituteNode('p', 'event-note', 'Cierre de inscripción el ' + cierre + '.'));
    }
    if (row.nota) description.append(instituteNode('p', 'event-note', row.nota));
    for (const plazo of row.plazos || []) {
        description.append(instituteNode('p', 'event-note', plazo));
    }
    detail.append(description);
    place.append(instituteNode('p', 'deadline-label', 'Ubicación'), instituteNode('p', null, row.sedes?.[instituteRegion.value] || row.ubicacion));
    admission.append(instituteNode('p', 'deadline-label', 'Admisión'));
    const past = row.fecha && row.fecha < today.slice(0, row.fecha.length);
    const sourceLabel = past ? 'Ver convocatoria anterior' : 'Ver convocatoria oficial';
    if (row.guia) admission.append(instituteLink(row.guia, 'Ver carreras y requisitos'));
    if (row.fuente) admission.append(instituteLink(row.fuente, row.etiqueta || sourceLabel));
    else admission.append(instituteNode('p', null, `Código modular ${row.codigo}`));
    if (row.postulacion) admission.append(instituteLink(row.postulacion, 'Postular en línea'));
    if (row.escuela) admission.append(instituteLink(row.escuela, 'Ver admisión de la Escuela Superior'));
    item.append(instituteDate(row, today), detail, place, admission);
    return item;
}

async function loadInstitutes() {
    const [padron, admision] = await Promise.all(['/data/institutos-publicos.json', '/data/admision-institutos.json'].map(async url => {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Directorio no disponible');
        return response.json();
    }));
    const regions = [...new Set(padron.institutos.map(row => row.departamento))].sort((a, b) => a.localeCompare(b, 'es'));
    instituteRegion.append(...regions.map(region => new Option(region, region)));
    return [
        admision.senati,
        ...admision.sencico.evaluaciones.map(examen => ({ ...admision.sencico, ...examen })),
        ...padron.institutos.map(row => ({
            ...row,
            ubicacion: [...new Set([row.distrito, row.provincia, row.departamento])].join(', '),
            proceso: `Formación ${row.formacion.toLocaleLowerCase('es-PE')}`,
            ...admision.convocatorias[row.codigo],
        })),
    ].map(row => ({
        ...row, search: searchable([row.nombre, row.codigo, row.ubicacion, row.departamento, row.formacion, row.proceso, row.nota].join(' ')),
    }));
}

function appendInstitutes(today) {
    const next = instituteMatches.slice(instituteShown, instituteShown + institutePageSize);
    instituteEvents.append(...next.map(row => instituteCard(row, today)));
    instituteShown += next.length;
    instituteMore.hidden = instituteShown >= instituteMatches.length;
}

function updateInstituteList(query, today, order) {
    if (!instituteRecords) {
        if (instituteRequest) return;
        instituteStatus.textContent = 'Cargando institutos…';
        instituteRequest = loadInstitutes().then(records => {
            instituteRecords = records;
            if (instituteControls) filterInstitutes();
            else if (showInstitutes.checked) updateCalendar();
        }).catch(() => {
            instituteStatus.textContent = 'No se pudo cargar el directorio completo. Recarga la página para volver a intentarlo.';
        }).finally(() => {
            instituteRequest = null;
        });
        return;
    }

    const words = query.split(/\s+/);
    const direction = order === 'desc' ? -1 : 1;
    function priority(row) {
        if (row.fecha) return row.fecha >= today.slice(0, row.fecha.length) ? 0 : 2;
        if (row.codigo === 'senati' || row.proceso.includes('2027')) return 1;
        return 3;
    }
    instituteMatches = instituteRecords.filter(row =>
        (!instituteRegion.value || row.departamento === instituteRegion.value || row.sedes?.[instituteRegion.value]) &&
        (!instituteKind.value || row.formacion === instituteKind.value) &&
        words.every(word => row.search.includes(word) || row.sedes && Object.entries(row.sedes).some(([region, cities]) =>
            (!instituteRegion.value || region === instituteRegion.value) && searchable(region + ' ' + cities).includes(word)))
    ).sort((a, b) => priority(a) - priority(b) ||
        (a.fecha && b.fecha ? direction * (priority(a) === 2 ? -1 : 1) * a.fecha.localeCompare(b.fecha) :
            Number(b.departamento === 'Lima') - Number(a.departamento === 'Lima') || Number(Boolean(b.fuente)) - Number(Boolean(a.fuente))) ||
        a.nombre.localeCompare(b.nombre, 'es'));

    const count = instituteMatches.length;
    instituteStatus.textContent = count === 1 ? '1 resultado' : count ? `${count} resultados` : 'No hay institutos con esa búsqueda.';
    instituteEvents.hidden = !count;
    instituteEvents.replaceChildren();
    instituteShown = 0;
    appendInstitutes(today);
}

instituteMore.addEventListener('click', () => {
    const firstNew = instituteShown;
    appendInstitutes(peruDateTime().date);
    const card = instituteEvents.children[firstNew];
    if (card) {
        card.tabIndex = -1;
        card.focus();
    }
});

function filterInstitutes() {
    const query = searchable(document.getElementById('calendar-search').value.trim());
    updateInstituteList(query, peruDateTime().date, document.getElementById('date-order').value);
}

if (instituteControls) {
    instituteControls.hidden = false;
    instituteControls.addEventListener('change', filterInstitutes);
    document.getElementById('calendar-search').addEventListener('input', filterInstitutes);
    filterInstitutes();
}
