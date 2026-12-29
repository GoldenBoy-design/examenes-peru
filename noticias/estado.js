// Mantener los plazos en hora peruana entre dos publicaciones del sitio.
(() => {
    const peru = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima' });
    function refresh() {
        const today = peru.format(new Date());
        for (const label of document.querySelectorAll('.news-status[data-exam]')) {
            const { exam, start, end, results } = label.dataset;
            const past = exam < today;
            label.classList.toggle('is-archive', past);
            if (results === '1') continue;
            if (past) {
                label.textContent = 'Convocatoria pasada';
                const card = label.closest('#proximas .news-card');
                if (card) document.querySelector('#archivo .news-index').prepend(card);
            } else if (end && end < today) label.textContent = 'Inscripción cerrada';
            else if (end === today) label.textContent = 'Último día de inscripción';
            else if (start && start <= today && end) label.textContent = 'Inscripción abierta';
        }
        for (const group of document.querySelectorAll('.news-edition')) {
            group.hidden = !group.querySelector('.news-card');
        }
    }
    refresh();
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) refresh();
    });
})();
