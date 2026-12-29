"""Componentes reutilizables de cabecera, pie de página y catálogo de guías."""

CONTACTO_EMAIL = "alfredbazan6@gmail.com"
DOMINIO = "https://examenesperu.netlify.app"

ADSENSE = (
    '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'
    '?client=ca-pub-4574160139184005" crossorigin="anonymous"></script>'
)

ANALYTICS = """    <script async src="https://www.googletagmanager.com/gtag/js?id=G-XVM0FBT909"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', 'G-XVM0FBT909');
    </script>"""

FAVICONS_HTML = """    <link rel="icon" type="image/svg+xml" href="/logos/favicon.svg">
    <link rel="icon" type="image/png" sizes="32x32" href="/logos/favicon-32.png">
    <link rel="icon" type="image/png" sizes="512x512" href="/logos/favicon.png">
    <link rel="apple-touch-icon" href="/logos/apple-touch-icon.png">"""

FONTS_HTML = """    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">"""

# Mapa completo de las 10 universidades con página detallada propia
HISTORIALES_PROPIOS = {
    "unmsm": "/san-marcos/",
    "uni": "/uni/",
    "unac": "/unac/",
    "unsaac": "/unsaac/",
    "unitru": "/unt/",
    "unsa": "/unsa/",
    "uncp": "/uncp/",
    "unc": "/unc/",
    "pucp": "/pucp/",
    "unap": "/unap/",
}

# Metadatos para destacar las 10 guías universitarias en portada, historial y enlaces cruzados
GUIAS_DESTACADAS = [
    {
        "id": "unmsm",
        "ruta": "/san-marcos/",
        "siglas": "San Marcos",
        "ciudad": "Lima",
        "resumen": "Puntajes 2027-I por carrera y sede, 6 ciclos y 12 solucionarios PDF.",
    },
    {
        "id": "uni",
        "ruta": "/uni/",
        "siglas": "UNI",
        "ciudad": "Lima",
        "resumen": "Examen general del 15, 17 y 19 de febrero de 2027, inscripción y 13 solucionarios PDF.",
    },
    {
        "id": "unac",
        "ruta": "/unac/",
        "siglas": "UNAC",
        "ciudad": "Callao",
        "resumen": "Examen general y Centro Pre, fechas de pago, historial y simulacro.",
    },
    {
        "id": "unsaac",
        "ruta": "/unsaac/",
        "siglas": "UNSAAC",
        "ciudad": "Cusco",
        "resumen": "Primera Oportunidad, ordinario, validación documental y temario.",
    },
    {
        "id": "unitru",
        "ruta": "/unt/",
        "siglas": "UNT",
        "ciudad": "Trujillo",
        "resumen": "Jornadas 2027-II por área (A, B, C y D), extraordinario y ejercicios.",
    },
    {
        "id": "unsa",
        "ruta": "/unsa/",
        "siglas": "UNSA",
        "ciudad": "Arequipa",
        "resumen": "Ordinario II Fase 2027, evaluación previa y matriz de evaluación.",
    },
    {
        "id": "uncp",
        "ruta": "/uncp/",
        "siglas": "UNCP",
        "ciudad": "Huancayo, Junín",
        "resumen": "Áreas I a V, filiales Tarma y Satipo, vacantes y ritmo de examen.",
    },
    {
        "id": "unc",
        "ruta": "/unc/",
        "siglas": "UNC",
        "ciudad": "Cajamarca",
        "resumen": "Sede Cajamarca y filiales, balotario oficial y simulacro gratuito.",
    },
    {
        "id": "pucp",
        "ruta": "/pucp/",
        "siglas": "PUCP",
        "ciudad": "Lima",
        "resumen": "Evaluación del Talento 2027-1, Primera Opción y ejercicios guiados.",
    },
    {
        "id": "unap",
        "ruta": "/unap/",
        "siglas": "UNAP",
        "ciudad": "Iquitos, Loreto",
        "resumen": "Primera y segunda fase en Iquitos y filiales, rezagados y resolución.",
    },
]


def render_header(activa: str = "", skip_target: str = "#contenido") -> str:
    """Genera la cabecera sticky unificada con logo SVG y navegación responsiva."""
    enlaces = [
        ("/#calendario", "Calendario", "calendario", False),
        ("/#directorio", "Universidades", "universidades", False),
        ("/institutos/", "Institutos", "institutos", False),
        ("/noticias/", "Noticias", "noticias", False),
        ("/historial/", "Historial", "historial", False),
        ("/guia-preparacion-examen-admision-peru/", "Guía", "guia", False),
        ("/contacto/", "Contacto", "contacto", False),
        ("/simulacros/", "Simulacros", "simulacros", True),
    ]
    nav_items = []
    for href, etiqueta, clave, es_cta in enlaces:
        attrs = []
        if es_cta:
            attrs.append('class="nav-cta"')
        if activa == clave:
            attrs.append('aria-current="page"')
        if activa == "inicio" and href.startswith("/#"):
            href = href[1:]
        attr_str = (" " + " ".join(attrs)) if attrs else ""
        nav_items.append(f'                <a href="{href}"{attr_str}>{etiqueta}</a>')
    auth_current = ' aria-current="page"' if activa == "acceso" else ""
    nav_items.append(f'                <a href="/acceso/" class="nav-auth" data-auth-nav{auth_current}>Ingresar</a>')

    brand_current = ' aria-current="page"' if activa == "inicio" else ""
    nav_html = "\n".join(nav_items)
    return f"""    <a class="skip-link" href="{skip_target}">Ir al contenido</a>
    <header class="site-header">
        <div class="shell masthead">
            <a class="brand" href="/"{brand_current}>
                <img class="brand-logo" src="/logos/logo.svg" alt="" width="40" height="40">
                <span class="brand-text">
                    <span class="brand-name">Exámenes Perú</span>
                    <span class="brand-tagline">Admisión Universitaria</span>
                </span>
            </a>
            <button type="button" class="nav-toggle" data-nav-toggle aria-expanded="false" aria-controls="site-nav" aria-label="Abrir menú de navegación">
                <svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
                <span>Menú</span>
            </button>
            <nav class="site-nav" id="site-nav" aria-label="Navegación principal">
{nav_html}
            </nav>
        </div>
    </header>"""


def render_footer() -> str:
    """Genera el pie de página editorial multi-columna con correo de contacto."""
    return f"""    <footer class="site-footer">
        <div class="shell footer-grid">
            <div class="footer-brand">
                <a class="brand" href="/">
                    <img class="brand-logo" src="/logos/logo.svg" alt="" width="40" height="40" loading="lazy">
                    <span class="brand-text">
                        <span class="brand-name">Exámenes Perú</span>
                        <span class="brand-tagline">Portal independiente · PSY Team</span>
                    </span>
                </a>
                <p>Calendario verificado de admisión universitaria en el Perú, puntajes históricos, guías detalladas por universidad y simulacros gratuitos con soluciones explicadas.</p>
                <a class="footer-contact-pill" href="mailto:{CONTACTO_EMAIL}">✉ {CONTACTO_EMAIL}</a>
            </div>
            <div class="footer-col">
                <h3>Explorar</h3>
                <ul>
                    <li><a href="/#calendario">Calendario de convocatorias</a></li>
                    <li><a href="/#por-mes">Exámenes por mes</a></li>
                    <li><a href="/#directorio">Directorio de universidades</a></li>
                    <li><a href="/institutos/">Admisión en institutos</a></li>
                    <li><a href="/puntajes/">Puntajes mínimos y máximos</a></li>
                    <li><a href="/historial/">Historial de admisión</a></li>
                    <li><a href="/noticias/">Noticias de admisión</a></li>
                </ul>
            </div>
            <div class="footer-col">
                <h3>Guías por universidad</h3>
                <ul>
                    <li><a href="/san-marcos/">UNMSM · San Marcos</a></li>
                    <li><a href="/uni/">UNI · Ingeniería</a></li>
                    <li><a href="/unac/">UNAC · Callao</a></li>
                    <li><a href="/unsaac/">UNSAAC · Cusco</a></li>
                    <li><a href="/unt/">UNT · Trujillo</a></li>
                    <li><a href="/unsa/">UNSA · Arequipa</a></li>
                    <li><a href="/uncp/">UNCP · Huancayo</a></li>
                    <li><a href="/unc/">UNC · Cajamarca</a></li>
                    <li><a href="/pucp/">PUCP · Católica</a></li>
                    <li><a href="/unap/">UNAP · Iquitos</a></li>
                </ul>
            </div>
            <div class="footer-col">
                <h3>Preparación y sitio</h3>
                <ul>
                    <li><a href="/acceso/">Crear cuenta / Ingresar</a></li>
                    <li><a href="/mi-cuenta/#mapa">Mapa de universidades y carreras</a></li>
                    <li><a href="/simulacros/">Simulacros por universidad</a></li>
                    <li><a href="/practica-admision/">Prueba diagnóstica (10 preguntas)</a></li>
                    <li><a href="/guia-preparacion-examen-admision-peru/">Guía y plan de 6 semanas</a></li>
                    <li><a href="/acerca-de/">Fuentes y metodología</a></li>
                    <li><a href="/contacto/">Contacto y correcciones</a></li>
                    <li><a href="/privacidad/">Política de privacidad</a></li>
                </ul>
            </div>
        </div>
        <div class="shell footer-bottom">
            <p>© 2026 Exámenes Perú · PSY Team. Proyecto informativo independiente; no gestionamos inscripciones ni pagos universitarios.</p>
            <div class="footer-legal">
                <a href="mailto:{CONTACTO_EMAIL}">{CONTACTO_EMAIL}</a>
                <a href="/acerca-de/">Metodología</a>
                <a href="/privacidad/">Privacidad</a>
                <a href="/contacto/">Contacto</a>
            </div>
        </div>
    </footer>"""
