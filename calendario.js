const calendarEvents = document.getElementById('calendar-events');
const controls = document.getElementById('calendar-controls');
const calendarArchive = document.getElementById('calendar-archive');
const pastEvents = document.getElementById('calendar-past-events');
const publicToggle = document.getElementById('public-only');
const openToggle = document.getElementById('open-only');
const dateOrder = document.getElementById('date-order');
const calendarSearch = document.getElementById('calendar-search');
const calendarCount = document.getElementById('calendar-count');
const calendarEmpty = document.getElementById('calendar-empty');
const showInstitutes = document.getElementById('show-institutes');
const institutesPanel = document.getElementById('calendar-institutes');
const instituteFilters = document.getElementById('calendar-institute-filters');
const events = [...calendarEvents.children, ...pastEvents.children];

function searchable(text) {
    return text.toLocaleLowerCase('es-PE').normalize('NFD').replace(/\p{M}/gu, '');
}

function orderCalendar(today) {
    const direction = dateOrder.value === 'desc' ? -1 : 1;
    const ordered = [...events].sort((a, b) => direction * a.dataset.fecha.localeCompare(b.dataset.fecha));
    calendarEvents.append(...ordered.filter(event => event.dataset.fecha >= today));
    pastEvents.append(...ordered.filter(event => event.dataset.fecha < today));
}

function peruDateTime() {
    const formatter = new Intl.DateTimeFormat('en', {
        timeZone: 'America/Lima',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    });
    const parts = Object.fromEntries(formatter.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    return { date: [parts.year, parts.month, parts.day].join('-'), time: `${parts.hour}:${parts.minute}` };
}

function daysBetween(isoStart, isoEnd) {
    const msPerDay = 86400000;
    const start = Date.parse(`${isoStart}T00:00:00Z`);
    const end = Date.parse(`${isoEnd}T00:00:00Z`);
    return Math.round((end - start) / msPerDay);
}

function updateCalendar() {
    const { date: today, time: now } = peruDateTime();
    const query = searchable(calendarSearch.value.trim());
    const institutes = showInstitutes.checked;
    institutesPanel.hidden = !institutes;
    instituteFilters.hidden = !institutes;
    publicToggle.disabled = institutes;
    openToggle.disabled = institutes;
    calendarCount.hidden = institutes;
    if (institutes) {
        calendarEvents.hidden = true;
        calendarArchive.hidden = true;
        calendarEmpty.hidden = true;
        updateInstituteList(query, today, dateOrder.value);
        return;
    }
    orderCalendar(today);

    for (const event of events) {
        const past = event.dataset.fecha < today;
        const diff = daysBetween(today, event.dataset.fecha);
        const state = event.querySelector('.event-state');

        let stateText = '';
        if (past) {
            stateText = 'Fecha pasada';
        } else if (diff === 0) {
            stateText = 'Hoy';
        } else if (diff === 1) {
            stateText = 'Mañana';
        } else if (diff > 1 && diff <= 30) {
            stateText = `En ${diff} días`;
        }

        state.textContent = stateText;
        state.hidden = !stateText;
        state.classList.toggle('is-past', past);
        state.classList.toggle('is-soon', !past && diff >= 0 && diff <= 14);

        const { apertura, cierre, horaCierre, tipo } = event.dataset;
        const expired = cierre && (cierre < today || (cierre === today && horaCierre && horaCierre <= now));
        const open = Boolean(apertura && cierre && apertura <= today && !expired && !past);
        const registration = event.querySelector('.registration-state');
        registration.textContent = open ? 'Inscripciones abiertas' :
            expired ? 'Plazo vencido' :
            apertura && apertura > today ? 'Inscripción próxima' : '';
        registration.hidden = !registration.textContent;
        registration.classList.toggle('is-open', open);

        const terms = searchable(`${event.dataset.nombre} ${event.dataset.region} ${event.textContent}`);
        const matchesQuery = query.split(/\s+/).every(word => terms.includes(word));
        event.hidden = !matchesQuery ||
            (publicToggle.checked && tipo !== 'publica') ||
            (openToggle.checked && !open);
    }

    const visible = [...calendarEvents.children].filter(event => !event.hidden).length;
    calendarCount.textContent = visible === 1 ? '1 fecha próxima' : `${visible} fechas próximas`;
    calendarEvents.hidden = !visible;
    calendarArchive.hidden = [...pastEvents.children].every(event => event.hidden);
    calendarEmpty.hidden = Boolean(visible);
}

const calendarQueries = { universities: '', institutes: '' };
showInstitutes.checked = new URLSearchParams(location.search).get('vista') === 'institutos';
showInstitutes.addEventListener('change', () => {
    const [previous, current] = showInstitutes.checked
        ? ['universities', 'institutes'] : ['institutes', 'universities'];
    calendarQueries[previous] = calendarSearch.value;
    calendarSearch.value = calendarQueries[current];
    calendarSearch.placeholder = showInstitutes.checked
        ? 'Busca por instituto, ciudad o código' : 'Busca por institución o ciudad';
});
if (showInstitutes.checked) calendarSearch.placeholder = 'Busca por instituto, ciudad o código';

controls.addEventListener('change', updateCalendar);
calendarSearch.addEventListener('input', updateCalendar);
controls.hidden = false;
updateCalendar();

const search = document.getElementById('directory-search');
const region = document.getElementById('directory-region');
const count = document.getElementById('directory-count');
const directory = Array.from(document.getElementById('directory-list').children);
const noResults = document.getElementById('directory-empty');

function updateDirectory() {
    const query = searchable(search.value.trim());
    let matches = 0;
    for (const entry of directory) {
        const inRegion = !region.value || entry.dataset.region === region.value;
        entry.hidden = !inRegion || !searchable(entry.textContent).includes(query);
        if (!entry.hidden) matches++;
    }
    count.textContent = matches === 1 ? '1 universidad' : `${matches} universidades`;
    noResults.hidden = matches !== 0;
}

search.addEventListener('input', updateDirectory);
region.addEventListener('change', updateDirectory);
document.getElementById('directory-filter').hidden = false;
updateDirectory();
