const calendarEvents = document.getElementById('calendar-events');
const controls = document.getElementById('calendar-controls');
const calendarArchive = document.getElementById('calendar-archive');
const pastEvents = document.getElementById('calendar-past-events');
const publicToggle = document.getElementById('public-only');
const openToggle = document.getElementById('open-only');
const dateOrder = document.getElementById('date-order');
const calendarSearch = document.getElementById('calendar-search');
const calendarCount = document.getElementById('calendar-count');
const calendarMore = document.getElementById('calendar-more');
const calendarPageSize = 12;
let calendarLimit = calendarPageSize;
let calendarOrderKey;
const calendarEmpty = document.getElementById('calendar-empty');
const calendarSummary = document.getElementById('calendar-summary');
const calendarToday = document.getElementById('calendar-today');
const showInstitutes = document.getElementById('show-institutes');
const institutesPanel = document.getElementById('calendar-institutes');
const instituteFilters = document.getElementById('calendar-institute-filters');
const events = [...calendarEvents.children, ...pastEvents.children];

// Si el usuario escribe «UNI», no debe coincidir con «Universidad» o «UNICA».
const acronyms = new Set([...document.querySelectorAll('#directory-list [data-siglas]')]
    .map(entry => searchable(entry.dataset.siglas)));

function matchesSearch(query, acronym, text) {
    return query.split(/\s+/).every(word =>
        acronyms.has(word) ? word === searchable(acronym) : text.includes(word));
}

function orderCalendar(today) {
    const key = today + dateOrder.value;
    if (key === calendarOrderKey) return;
    calendarOrderKey = key;
    const direction = dateOrder.value === 'desc' ? -1 : 1;
    const ordered = [...events].sort((a, b) => direction * a.dataset.fecha.localeCompare(b.dataset.fecha));
    calendarEvents.append(...ordered.filter(event => event.dataset.fecha >= today));
    pastEvents.append(...ordered.filter(event => event.dataset.fecha < today));
}

function daysBetween(isoStart, isoEnd) {
    const msPerDay = 86400000;
    const start = Date.parse(`${isoStart}T00:00:00Z`);
    const end = Date.parse(`${isoEnd}T00:00:00Z`);
    return Math.round((end - start) / msPerDay);
}

const dateLabel = new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima', day: 'numeric', month: 'long'
});

function updateSummary(today, visibleEvents) {
    const formatDate = iso => dateLabel.format(new Date(iso + 'T12:00:00-05:00'));
    const firstDay = visibleEvents.map(event => event.dataset.fecha).sort()[0];
    const universities = [...new Set(visibleEvents
        .filter(event => event.dataset.fecha === firstDay)
        .map(event => event.querySelector('h3').textContent.trim()))];
    const label = document.createElement('strong');
    label.textContent = 'Hoy, ' + formatDate(today);
    calendarToday.replaceChildren(label);
    if (firstDay === today) {
        calendarToday.append(' · ' + universities.join(', '));
    } else {
        const filtered = calendarSearch.value.trim() || publicToggle.checked || openToggle.checked;
        calendarToday.append(filtered ? ', no hay exámenes con estos filtros.' : ', no hay exámenes en el calendario.');
        if (firstDay) {
            const next = document.createElement('strong');
            next.textContent = formatDate(firstDay);
            calendarToday.append(' La siguiente fecha es el ', next, ' (' + universities.join(', ') + ').');
        }
    }
}

function updateCalendar() {
    const { date: today, time: now } = peruDateTime();
    const query = searchable(calendarSearch.value.trim());
    const institutes = showInstitutes.checked;
    calendarSummary.hidden = institutes;
    institutesPanel.hidden = !institutes;
    instituteFilters.hidden = !institutes;
    publicToggle.disabled = institutes;
    openToggle.disabled = institutes;
    calendarCount.hidden = institutes;
    if (institutes) {
        calendarMore.hidden = true;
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
        const open = Boolean(apertura && apertura <= today && (cierre || apertura === today) && !expired && !past);
        const registration = event.querySelector('.registration-state');
        registration.querySelector('span').textContent = open ? 'Inscripciones abiertas' :
            expired ? 'Plazo vencido' :
            apertura && apertura > today ? 'Inscripción próxima' : '';
        registration.hidden = !registration.textContent;
        registration.classList.toggle('is-open', open);

        const terms = searchable(`${event.dataset.nombre} ${event.dataset.region} ${event.textContent}`);
        const matchesQuery = matchesSearch(query, event.querySelector('h3').textContent.trim(), terms);
        event.hidden = !matchesQuery ||
            (publicToggle.checked && tipo !== 'publica') ||
            (openToggle.checked && !open);
    }

    const visibleEvents = [...calendarEvents.children].filter(event => !event.hidden);
    const visible = visibleEvents.length;
    updateSummary(today, visibleEvents);
    // Mantener juntas todas las modalidades que coinciden el mismo día.
    while (calendarLimit < visible && visibleEvents[calendarLimit - 1].dataset.fecha === visibleEvents[calendarLimit].dataset.fecha) {
        calendarLimit++;
    }
    for (const event of visibleEvents.slice(calendarLimit)) event.hidden = true;
    calendarMore.hidden = visible <= calendarLimit;
    calendarMore.textContent = `Ver más fechas (${Math.max(0, visible - calendarLimit)} restantes)`;
    calendarCount.textContent = visible === 1 ? '1 fecha próxima' :
        (visible > calendarLimit ? `Mostrando ${calendarLimit} de ${visible} fechas próximas` : `${visible} fechas próximas`);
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
        ? 'Instituto, ciudad o código' : 'Institución o ciudad';
});
if (showInstitutes.checked) calendarSearch.placeholder = 'Instituto, ciudad o código';

calendarMore.addEventListener('click', () => {
    const firstNew = calendarLimit;
    calendarLimit += calendarPageSize;
    updateCalendar();
    const card = calendarEvents.querySelectorAll('.event:not([hidden])')[firstNew];
    if (card) {
        card.tabIndex = -1;
        card.focus();
    }
});
function resetCalendar() {
    calendarLimit = calendarPageSize;
    updateCalendar();
}
controls.addEventListener('change', event => {
    if (event.target !== calendarSearch) resetCalendar();
});
calendarSearch.addEventListener('input', resetCalendar);
controls.hidden = false;
updateCalendar();
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateCalendar();
});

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
        entry.hidden = !inRegion || !matchesSearch(query, entry.dataset.siglas, searchable(entry.textContent));
        if (!entry.hidden) matches++;
    }
    count.textContent = matches === 1 ? '1 universidad' : `${matches} universidades`;
    noResults.hidden = matches !== 0;
}

search.addEventListener('input', updateDirectory);
region.addEventListener('change', updateDirectory);
document.getElementById('directory-filter').hidden = false;
updateDirectory();
