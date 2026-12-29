(() => {
    // Medición de sesiones independiente de las cuentas de postulantes.
    if (/^https?:$/.test(location.protocol) && !location.pathname.startsWith('/admin/')) {
        import('/presencia.js').catch(() => {});
    }

    // 1. Responsive mobile menu toggle (progressive enhancement)
    const toggle = document.querySelector('[data-nav-toggle]');
    const nav = document.getElementById('site-nav');
    if (toggle && nav) {
        toggle.dataset.ready = 'true';
        nav.dataset.collapsible = 'true';

        function setOpen(open) {
            nav.classList.toggle('is-open', open);
            toggle.setAttribute('aria-expanded', String(open));
        }

        toggle.addEventListener('click', () => {
            setOpen(!nav.classList.contains('is-open'));
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && nav.classList.contains('is-open')) {
                setOpen(false);
                toggle.focus();
            }
        });

        nav.addEventListener('click', (event) => {
            if (event.target.closest('a') && nav.classList.contains('is-open')) {
                setOpen(false);
            }
        });
    }

    // 2. Copy contact email helper
    for (const button of document.querySelectorAll('[data-copy-email]')) {
        button.addEventListener('click', async () => {
            const email = button.dataset.copyEmail;
            const label = button.querySelector('[data-copy-label]') || button;
            const original = label.textContent;
            try {
                await navigator.clipboard.writeText(email);
                label.textContent = 'Correo copiado';
                button.classList.add('is-copied');
            } catch {
                label.textContent = email;
            }
            setTimeout(() => {
                label.textContent = original;
                button.classList.remove('is-copied');
            }, 2400);
        });
    }

    // 3. Active section highlight for sticky Table of Contents (.editorial-toc)
    const tocLinks = Array.from(document.querySelectorAll('.editorial-toc a[href^="#"]'));
    if (tocLinks.length && 'IntersectionObserver' in window) {
        const map = new Map();
        for (const link of tocLinks) {
            const target = document.getElementById(link.getAttribute('href').slice(1));
            if (target) map.set(target, link);
        }
        const observer = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                if (entry.isIntersecting) {
                    for (const link of tocLinks) link.classList.remove('is-active');
                    const active = map.get(entry.target);
                    if (active) active.classList.add('is-active');
                }
            }
        }, { rootMargin: '-18% 0px -65% 0px', threshold: 0 });
        for (const section of map.keys()) observer.observe(section);
    }
    // 4. Sync header auth button with active user session preview
    function syncAuthNav() {
        const link = document.querySelector('[data-auth-nav]');
        if (!link) return;
        let preview = null;
        try {
            const raw = localStorage.getItem('ep_session_preview');
            preview = raw ? JSON.parse(raw) : null;
        } catch {
            preview = null;
        }
        if (preview && preview.email) {
            const first = (preview.nombre || preview.email.split('@')[0]).trim();
            const initials = (first[0] + ((preview.apellido || first)[0] || '')).toUpperCase();
            link.href = '/mi-cuenta/';
            const avatar = document.createElement('span');
            avatar.className = 'nav-avatar';
            avatar.setAttribute('aria-hidden', 'true');
            avatar.textContent = initials;
            const name = document.createElement('span');
            name.textContent = first.slice(0, 12);
            link.replaceChildren(avatar, name);
            link.setAttribute('aria-label', `Abrir mi panel de postulante (${first})`);
        } else {
            link.href = '/acceso/';
            link.textContent = 'Ingresar';
            link.setAttribute('aria-label', 'Iniciar sesión o crear cuenta');
        }
    }

    syncAuthNav();
    window.addEventListener('ep-auth-changed', syncAuthNav);
    window.addEventListener('storage', (e) => {
        if (e.key === 'ep_session_preview') syncAuthNav();
    });
})();
