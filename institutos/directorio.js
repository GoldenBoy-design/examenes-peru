const instituteFilters = document.getElementById('institutes-filters');
const instituteSearch = document.getElementById('institute-search');
const instituteRegion = document.getElementById('institute-region');
const instituteKind = document.getElementById('institute-kind');
const instituteCount = document.getElementById('institutes-count');
const institutesEmpty = document.getElementById('institutes-empty');

function normalizeSearch(text) {
    return text.toLocaleLowerCase('es-PE').normalize('NFD').replace(/\p{M}/gu, '');
}

const institutes = [...document.querySelectorAll('#institute-list > li')].map(
    card => ({ card, text: normalizeSearch(card.textContent) })
);

function filterInstitutes() {
    const words = normalizeSearch(instituteSearch.value.trim()).split(/\s+/);
    let matches = 0;
    for (const { card, text } of institutes) {
        const regionMatches = !instituteRegion.value || card.dataset.region === instituteRegion.value;
        const kindMatches = !instituteKind.value || card.dataset.kind === instituteKind.value;
        card.hidden = !(regionMatches && kindMatches && words.every(word => text.includes(word)));
        if (!card.hidden) matches++;
    }
    instituteCount.textContent = matches === 1 ? '1 registro' : `${matches} registros`;
    institutesEmpty.hidden = matches > 0;
}

instituteSearch.addEventListener('input', filterInstitutes);
instituteFilters.addEventListener('change', filterInstitutes);
instituteFilters.hidden = false;
filterInstitutes();
