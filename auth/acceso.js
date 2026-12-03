(() => {
    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    const panelLogin = document.getElementById('panel-login');
    const panelRegister = document.getElementById('panel-register');
    const alertBox = document.getElementById('auth-alert');
    const modeBadge = document.getElementById('auth-mode-badge');

    const formLogin = document.getElementById('form-login');
    const formRegister = document.getElementById('form-register');
    const googleBtns = document.querySelectorAll('[data-google-auth]');
    const forgotBtn = document.getElementById('btn-forgot');
    const regPassword = document.getElementById('reg-password');
    const pwBar = document.getElementById('pw-strength-fill');

    const googleModal = document.getElementById('google-demo-modal');
    const googleModalForm = document.getElementById('google-demo-form');
    const googleModalClose = document.getElementById('google-demo-close');

    function showAlert(type, message) {
        alertBox.className = `auth-alert auth-alert--${type}`;
        alertBox.textContent = message;
        alertBox.hidden = false;
    }

    function clearAlert() {
        alertBox.hidden = true;
    }

    function switchTab(mode) {
        clearAlert();
        const isRegister = mode === 'register';
        tabLogin.setAttribute('aria-selected', String(!isRegister));
        tabRegister.setAttribute('aria-selected', String(isRegister));
        panelLogin.hidden = isRegister;
        panelRegister.hidden = !isRegister;
    }

    tabLogin.addEventListener('click', () => switchTab('login'));
    tabRegister.addEventListener('click', () => switchTab('register'));

    if (location.hash === '#registro' || new URLSearchParams(location.search).get('modo') === 'registro') {
        switchTab('register');
    }

    // Show/hide password buttons
    for (const btn of document.querySelectorAll('[data-toggle-pw]')) {
        btn.addEventListener('click', () => {
            const input = document.getElementById(btn.dataset.togglePw);
            if (!input) return;
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            btn.textContent = show ? 'Ocultar' : 'Ver';
        });
    }

    // Password strength indicator
    if (regPassword && pwBar) {
        regPassword.addEventListener('input', () => {
            const val = regPassword.value;
            let score = 0;
            if (val.length >= 8) score += 35;
            if (/[A-Z]/.test(val)) score += 20;
            if (/[0-9]/.test(val)) score += 20;
            if (/[^A-Za-z0-9]/.test(val)) score += 25;
            pwBar.style.width = `${Math.min(100, score)}%`;
            pwBar.style.backgroundColor = score >= 75 ? '#146c43' : score >= 45 ? '#d49a3a' : '#b02532';
        });
    }

    function goDashboard() {
        const next = new URLSearchParams(location.search).get('next');
        if (next && next.startsWith('/') && !next.startsWith('//')) {
            location.href = next;
        } else {
            location.href = '/mi-cuenta/';
        }
    }

    // Login submit
    formLogin.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAlert();
        const btn = formLogin.querySelector('button[type="submit"]');
        btn.disabled = true;
        try {
            await window.EPAuth.loginEmail({
                email: document.getElementById('login-email').value,
                password: document.getElementById('login-password').value,
            });
            showAlert('success', '¡Bienvenido de vuelta! Abriendo tu panel de postulante…');
            setTimeout(goDashboard, 350);
        } catch (err) {
            showAlert('error', err.message || 'No se pudo iniciar sesión.');
            btn.disabled = false;
        }
    });

    // Registration submit (datos personales + Gmail como username + contraseña)
    formRegister.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAlert();
        const pw = document.getElementById('reg-password').value;
        const pw2 = document.getElementById('reg-password2').value;
        if (pw !== pw2) {
            showAlert('error', 'Las contraseñas no coinciden. Verifica ambos campos.');
            return;
        }
        const btn = formRegister.querySelector('button[type="submit"]');
        btn.disabled = true;
        try {
            const res = await window.EPAuth.registerEmail({
                nombre: document.getElementById('reg-nombre').value,
                apellido: document.getElementById('reg-apellido').value,
                edad: document.getElementById('reg-edad').value,
                telefono: document.getElementById('reg-telefono').value,
                email: document.getElementById('reg-email').value,
                password: pw,
                carrera_interes: document.getElementById('reg-carrera').value,
            });
            if (res.needsEmailConfirm) {
                showAlert('info', `Cuenta creada para ${res.email}. Revisa tu bandeja de Gmail para confirmar tu correo e iniciar sesión.`);
                btn.disabled = false;
                return;
            }
            showAlert('success', '¡Cuenta creada con éxito! Redirigiendo a tu panel exclusivo…');
            setTimeout(goDashboard, 400);
        } catch (err) {
            showAlert('error', err.message || 'No se pudo completar el registro.');
            btn.disabled = false;
        }
    });

    // Google OAuth button
    for (const btn of googleBtns) {
        btn.addEventListener('click', async () => {
            clearAlert();
            await window.EPAuth.init();
            if (window.EPAuth.getMode() === 'supabase') {
                try {
                    await window.EPAuth.loginGoogle();
                } catch (err) {
                    showAlert('error', err.message || 'Error al iniciar con Google.');
                }
            } else {
                googleModal.hidden = false;
                document.getElementById('google-demo-email').focus();
            }
        });
    }

    if (googleModalClose) {
        googleModalClose.addEventListener('click', () => {
            googleModal.hidden = true;
        });
    }

    if (googleModalForm) {
        googleModalForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const errEl = document.getElementById('google-demo-error');
            errEl.hidden = true;
            try {
                await window.EPAuth.loginGoogle({
                    nombre: document.getElementById('google-demo-name').value,
                    email: document.getElementById('google-demo-email').value,
                });
                googleModal.hidden = true;
                showAlert('success', 'Sesión con Google iniciada. Abriendo tu panel…');
                setTimeout(goDashboard, 300);
            } catch (err) {
                errEl.textContent = err.message;
                errEl.hidden = false;
            }
        });
    }

    // Forgot password
    if (forgotBtn) {
        forgotBtn.addEventListener('click', async () => {
            clearAlert();
            const email = document.getElementById('login-email').value;
            try {
                const msg = await window.EPAuth.resetPassword(email);
                showAlert('info', msg);
            } catch (err) {
                showAlert('error', err.message);
            }
        });
    }

    // Init & redirect if already signed in
    (async () => {
        const mode = await window.EPAuth.init();
        if (modeBadge) {
            modeBadge.textContent = mode === 'supabase'
                ? '● Conectado a Supabase Cloud (PostgreSQL + Google OAuth)'
                : '● Modo local activo · Listo para enlazar Supabase Cloud';
        }
        const session = await window.EPAuth.getSession();
        if (session) {
            goDashboard();
        }
    })();
})();
