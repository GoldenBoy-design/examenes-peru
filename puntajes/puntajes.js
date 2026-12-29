(() => {
    const input = document.getElementById('ranges-query');
    const count = document.getElementById('ranges-count');
    const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    const sections = [...document.querySelectorAll('.ranges')].map(section => ({
        section,
        school: normalize(section.querySelector('header').textContent),
        rows: [...section.querySelectorAll('tbody tr')].map(row => ({
            row, name: normalize(row.cells[0].textContent)
        }))
    }));
    const acronyms = new Set(sections.map(item => item.section.id));
    function filter() {
        const words = normalize(input.value.trim()).split(/\s+/);
        let total = 0;
        for (const { section, school, rows } of sections) {
            let visible = 0;
            for (const { row, name } of rows) {
                row.hidden = !words.every(word => acronyms.has(word)
                    ? section.id === word : name.includes(word) || school.includes(word));
                if (!row.hidden) visible++;
            }
            section.hidden = !visible;
            total += visible;
        }
        count.textContent = total === 1 ? '1 resultado' : total ? total + ' resultados'
            : 'Sin coincidencias en esta selección. Prueba con otra carrera o con la sigla de la universidad.';
    }
    input.addEventListener('input', filter);
    function resetFilter() {
        input.value = '';
        filter();
    }
    document.querySelector('.month-cover nav').addEventListener('click', event => {
        if (!event.target.closest('a')) return;
        resetFilter();
    });
    window.addEventListener('hashchange', () => {
        const target = document.getElementById(location.hash.slice(1));
        if (target?.hidden && target.classList.contains('ranges')) {
            resetFilter();
            target.scrollIntoView();
        }
    });
    document.getElementById('ranges-filter').hidden = false;
    filter();
})();
