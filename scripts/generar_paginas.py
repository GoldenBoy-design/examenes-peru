"""Genera los historiales, guías universitarias, simulacros, noticias y el sitemap público."""

import json
from collections import defaultdict
from datetime import date
from html import escape
from xml.etree import ElementTree as ET
from datos_portada import convocatorias_nacionales

from componentes import (
    ADSENSE, ANALYTICS, DOMINIO, FAVICONS_HTML, FONTS_HTML,
    GUIAS_DESTACADAS, HISTORIALES_PROPIOS, render_footer, render_header,
)
from generar_html import (
    MESES, RAIZ, agendas_mensuales, ahora_lima, cargar_calendario, cargar_historial, cargar_noticias, cargar_padron,
    cargar_simulacros, cargar_puntajes, enlace_oficial, fecha_html, foto_noticia, imagen_noticia,
    datos_calendario, logo_html, nombre_mes, ruta_mes, ruta_noticia,
)

RUTAS = (
    "/",
    "/acceso/",
    "/acerca-de/",
    "/contacto/",
    "/guia-preparacion-examen-admision-peru/",
    "/historial/",
    "/institutos/",
    "/senati/",
    "/puntajes/",
    "/practica-admision/",
    "/privacidad/",
    "/san-marcos/",
    "/uni/",
)


def guardar_pagina(ruta: str, plantilla: str, campos: dict):
    html = (RAIZ / "templates" / plantilla).read_text(encoding="utf-8")
    comunes = {
        "ADSENSE": ADSENSE,
        "ANALYTICS": ANALYTICS,
        "FAVICONS": FAVICONS_HTML,
        "FONTS": FONTS_HTML,
        "FOOTER": render_footer(),
        "RECURSOS": "",
    }
    combinados = {**comunes, **campos}
    for nombre, valor in combinados.items():
        html = html.replace("{{" + nombre + "}}", str(valor))
    carpeta = RAIZ / ruta.strip("/")
    carpeta.mkdir(parents=True, exist_ok=True)
    (carpeta / "index.html").write_text(html, encoding="utf-8", newline="\n")


def contenido_ciclo(ciclo: dict, siglas: str) -> str:
    jornadas = "".join(
        f'<li>{fecha_html(jornada["fecha"])}<span>{escape(jornada["detalle"])}</span></li>'
        for jornada in sorted(ciclo["jornadas"], key=lambda jornada: jornada["fecha"])
    )
    recursos = "".join(
        f'<li>{enlace_oficial(recurso["url"], recurso["titulo"], siglas)}</li>'
        for recurso in ciclo["recursos"]
    )
    fechas = (
        f'<div><p class="archive-label">Jornadas de examen</p><ol class="archive-dates">{jornadas}</ol></div>'
        if jornadas else ""
    )
    return f'''
                            <p>{escape(ciclo["descripcion"])}</p>
                            <div class="archive-documents">{fechas}
                                <div><p class="archive-label">Fuentes y documentos</p><ul class="archive-links">{recursos}</ul></div>
                            </div>'''


def tarjeta_archivo(universidad: dict, ciclos: list) -> str:
    siglas = universidad["siglas"]
    periodos = "\n".join(
        f'<section class="archive-cycle"><h3>{escape(ciclo["periodo"])}</h3>{contenido_ciclo(ciclo, siglas)}</section>'
        for ciclo in ciclos
    )
    portal = enlace_oficial(universidad["portal"], universidad["etiqueta"], siglas)
    guia = HISTORIALES_PROPIOS.get(universidad["id"])
    enlace_guia = (
        f' · <a href="{escape(guia)}"><strong>Abrir guía completa de {escape(siglas)} →</strong></a>'
        if guia else ""
    )
    total = f"{len(ciclos)} ciclos" if len(ciclos) > 1 else "1 ciclo o archivo"
    return f'''
                    <details class="archive-item" id="{escape(universidad["id"])}">
                        <summary class="archive-summary">
                            {logo_html(universidad)}
                            <span class="archive-identity"><strong>{escape(universidad["nombre"])}</strong>
                            <span>{escape(siglas)} · {escape(universidad["sede"])}</span></span>
                            <span class="archive-period-count">{total}</span>
                            <span class="archive-toggle" aria-hidden="true"></span>
                        </summary>
                        <div class="archive-panel">{periodos}
                            <p class="archive-source">{portal}{enlace_guia}</p>
                        </div>
                    </details>'''


def ficha_ciclo(ciclo: dict, siglas: str, primero: bool) -> str:
    jornadas = len(ciclo["jornadas"])
    total = f"{jornadas} jornadas" if jornadas > 1 else ("1 jornada" if jornadas == 1 else "Archivo oficial")
    abierto = " open" if primero else ""
    slug_id = escape(ciclo["periodo"].lower().replace(" ", "-").replace("·", "").strip("-"))
    return f'''
                        <details class="archive-item" id="ciclo-{slug_id}"{abierto}>
                            <summary class="archive-summary">
                                <span class="archive-identity"><strong>Admisión {escape(ciclo["periodo"])}</strong></span>
                                <span class="archive-period-count">{total}</span>
                                <span class="archive-toggle" aria-hidden="true"></span>
                            </summary>
                            <div class="archive-panel">{contenido_ciclo(ciclo, siglas)}
                            </div>
                        </details>'''


def fila_puntajes(escuela: dict) -> str:
    nombre = escape(escuela["escuela"])
    intervalo = []
    for limite in ("minimo", "maximo"):
        valor = escuela[limite]
        texto = escape(valor.replace(".", ",")) if valor is not None else "—"
        intervalo.append(f'<td data-score="{escape(valor or "")}">{texto}</td>')
    conteo = escuela["puntajes"]
    cantidad = f"{conteo} puntajes" if conteo != 1 else "1 puntaje"
    return (
        f'                                <tr><th scope="row"><a href="{escape(escuela["fuente"])}">{nombre}</a>'
        f'<span>{cantidad} con vacante</span></th>{"".join(intervalo)}</tr>'
    )


def tarjetas_destacadas_historial() -> str:
    tarjetas = []
    for guia in GUIAS_DESTACADAS:
        extra = ""
        if guia["id"] == "unmsm":
            extra = " archive-feature--marcos"
        elif guia["id"] == "uni":
            extra = " archive-feature--uni"
        tarjetas.append(f'''                    <a class="archive-feature{extra}" href="{escape(guia['ruta'])}">
                        <img src="/logos/{escape(guia['id'])}.png" alt="" width="58" height="58" loading="lazy">
                        <div><h3>{escape(guia['siglas'])}</h3><p>{escape(guia['resumen'])}</p></div>
                        <span aria-hidden="true">→</span>
                    </a>''')
    return "\n".join(tarjetas)


def generar_historiales():
    padron = cargar_padron()
    historial = cargar_historial()
    archivos = [
        (universidad, historial[universidad["id"]])
        for universidad in sorted(padron["universidades"], key=lambda u: u["siglas"])
        if universidad["id"] in historial and universidad["id"] != "unmsm"
    ]
    guardar_pagina("/historial/", "historial.template.html", {
        "HEADER": render_header(activa="historial"),
        "GUIAS_DESTACADAS": tarjetas_destacadas_historial(),
        "ARCHIVOS": "\n".join(tarjeta_archivo(universidad, ciclos) for universidad, ciclos in archivos),
        "CANTIDAD_ARCHIVOS": len(archivos),
    })

    datos = json.loads((RAIZ / "data/puntajes-san-marcos.json").read_text(encoding="utf-8"))
    escuelas = datos["escuelas"]
    ejemplo = {escuela["escuela"]: escuela for escuela in escuelas}
    titulo = f'Puntajes San Marcos {datos["ciclo"]} | Mínimos y máximos por carrera'
    descripcion = (f'Consulta los puntajes mínimos y máximos de los ingresantes a la UNMSM {datos["ciclo"]}. '
                   f'Compara tu puntaje con {len(escuelas)} opciones de carrera y sede.')
    guardar_pagina("/san-marcos/", "san-marcos.template.html", {
        "HEADER": render_header(activa="universidades"),
        "TITULO": escape(titulo), "DESCRIPCION": escape(descripcion),
        "ESTRUCTURADOS": datos_calendario("/san-marcos/", titulo, descripcion, [
            ("Puntajes por carrera y sede", "/san-marcos/#puntajes"),
            ("Convocatorias y actas", "/san-marcos/#convocatorias"),
            ("Temarios y solucionarios", "/san-marcos/#materiales"),
        ]),
        "CONVOCATORIAS": "\n".join(ficha_ciclo(ciclo, "UNMSM", i == 0) for i, ciclo in enumerate(historial["unmsm"])),
        "CICLO": escape(datos["ciclo"]),
        "ESCUELAS": len(escuelas),
        "PUNTAJES": format(sum(escuela["puntajes"] for escuela in escuelas), ",").replace(",", "&nbsp;"),
        "FILAS_PUNTAJES": "\n".join(fila_puntajes(escuela) for escuela in escuelas),
        "EJEMPLO_PUNTAJES": "\n".join(
            f'<tr><th scope="row"><a href="{escape(ejemplo[nombre]["fuente"])}">{etiqueta}</a></th>'
            f'<td>{ejemplo[nombre]["puntajes"]}</td><td>{escape(ejemplo[nombre]["minimo"].replace(".", ","))}</td>'
            f'<td>{escape(ejemplo[nombre]["maximo"].replace(".", ","))}</td></tr>'
            for nombre, etiqueta in (("ADMINISTRACIÓN", "Administración"), ("ADMINISTRACIÓN - S.J.L", "Administración · S. J. L."))
        ),
        "FUENTE_PUNTAJES": escape(datos["fuente"]),
        "REVISION_PUNTAJES": fecha_html(datos["revision"]),
    })


def generar_fichas_universidades(hoy=None) -> tuple:
    """Genera páginas detalladas tipo San Marcos para 8 universidades principales adicionales."""
    hoy = hoy or ahora_lima().date().isoformat()
    fichas = json.loads((RAIZ / "data/fichas-universidades.json").read_text(encoding="utf-8"))
    instituciones = {u["id"]: u for u in cargar_padron()["universidades"]}
    calendario = cargar_calendario()
    agendas = agendas_mensuales(calendario["eventos"])
    historial = cargar_historial()
    noticias = cargar_noticias()
    simulacros = cargar_simulacros()
    mapa_guias = {g["ruta"].strip("/"): g for g in GUIAS_DESTACADAS}
    puntajes = cargar_puntajes()

    rutas = []
    for ficha in fichas:
        uid = ficha["id"]
        inst = instituciones[uid]
        slug = ficha["slug"]
        ruta = f"/{slug}/"
        rutas.append(ruta)
        siglas = inst["siglas"]
        nombre = inst["nombre"]
        tipo = "Universidad Nacional" if inst["tipo"] == "publica" else "Universidad Privada"

        eventos_uni = sorted(
            [e for e in calendario["eventos"] if e["institucion"] == uid],
            key=lambda e: e["fecha"],
        )
        proximos = [e for e in eventos_uni if e["fecha"] >= hoy]
        pasados = [e for e in eventos_uni if e["fecha"] < hoy]

        if proximos:
            f_prox = date.fromisoformat(proximos[0]["fecha"])
            proxima_fecha = f"{f_prox.day} {MESES[f_prox.month - 1][:3]}. {f_prox.year}"
            proxima_nota = proximos[0]["proceso"][:48] + ("…" if len(proximos[0]["proceso"]) > 48 else "")
        elif pasados:
            f_ult = date.fromisoformat(pasados[-1]["fecha"])
            proxima_fecha = f"{f_ult.day} {MESES[f_ult.month - 1][:3]}. {f_ult.year}"
            proxima_nota = "Consulta nueva convocatoria oficial"
        else:
            proxima_fecha = "Según convocatoria"
            proxima_nota = "Ver portal oficial de admisión"

        def render_eventos_cards(lista, es_pasado=False):
            tarjetas = []
            for ev in lista:
                f = date.fromisoformat(ev["fecha"])
                mes = MESES[f.month - 1]
                insc = ev.get("inscripcion", {})
                ini, fin = insc.get("inicio"), insc.get("fin")
                if ini and fin:
                    plazo = f"Inscripción: del {fecha_html(ini)} al {fecha_html(fin)}."
                elif fin:
                    plazo = f"Inscripción: hasta el {fecha_html(fin)}."
                elif insc.get("abierta_al"):
                    plazo = f'Inscripción abierta al {fecha_html(insc["abierta_al"])}. Cierre por confirmar.'
                else:
                    plazo = "Consulta el plazo de inscripción en la convocatoria oficial."
                apertura = ini or insc.get("abierta_al")
                estado = "Fecha pasada" if es_pasado else (
                    "Inscripción cerrada" if fin and fin < hoy else
                    "Inscripción abierta" if apertura and apertura <= hoy and (fin or insc.get("abierta_al") == hoy) else
                    ("Inscripción próxima" if (ini and ini > hoy) else "Programado")
                )
                clase_badge = "uni-event-badge is-closed" if (es_pasado or (fin and fin < hoy)) else "uni-event-badge"
                nota = "".join(
                    f'\n                                <p class="uni-event-meta">{escape(ev[campo])}</p>'
                    for campo in ("ubicacion", "nota") if ev.get(campo)
                )
                resultados_html = (
                    " · " + enlace_oficial(ev["resultados"], "Ver resultados", siglas)
                    if ev.get("resultados") else ""
                )
                tarjetas.append(f'''                        <li class="uni-event-card">
                            <div class="uni-event-date">
                                <time datetime="{f.isoformat()}"><strong>{f.day}</strong><span>{mes} {f.year}</span></time>
                            </div>
                            <div class="uni-event-body">
                                <h3>{escape(ev["proceso"])}</h3>
                                <p class="uni-event-meta"><span class="{clase_badge}">{estado}</span> {plazo}</p>{nota}
                                <p>{enlace_oficial(ev["fuente"], "Ver convocatoria oficial", siglas)}{resultados_html}</p>
                            </div>
                        </li>''')
            return "\n".join(tarjetas)

        bloques_fechas = []
        if proximos:
            bloques_fechas.append(f'                    <ul class="uni-events">\n{render_eventos_cards(proximos, False)}\n                    </ul>')
            for mes in dict.fromkeys(e["fecha"][:7] for e in proximos):
                if mes in agendas:
                    bloques_fechas.append(f'                    <p><a href="{ruta_mes(mes)}">Comparar exámenes de {nombre_mes(mes)}</a></p>')
        if pasados:
            if proximos:
                bloques_fechas.append(
                    f'                    <details class="calendar-archive"><summary>Ver fechas pasadas registradas de {escape(siglas)}</summary>'
                    f'<div data-nosnippet><ul class="uni-events">\n{render_eventos_cards(list(reversed(pasados)), True)}\n</ul></div></details>'
                )
            else:
                bloques_fechas.append(
                    f'                    <p class="notice">No hay nuevas fechas futuras publicadas al momento de la última revisión. Estas son las jornadas más recientes verificadas de {escape(siglas)}:</p>'
                    f'                    <ul class="uni-events">\n{render_eventos_cards(list(reversed(pasados)), True)}\n                    </ul>'
                )
        if not bloques_fechas:
            bloques_fechas.append(
                f'                    <p class="notice">Aún no se ha publicado una nueva fecha oficial para el siguiente ciclo de {escape(siglas)}. '
                f'Revisa el historial verificado más abajo y el <a href="{escape(inst["portal"])}" target="_blank" rel="noopener noreferrer">{escape(inst["etiqueta"].lower())}</a>.</p>'
            )

        if uid in puntajes:
            bloques_fechas.append(
                f'<p><a href="/puntajes/#{uid}">Puntajes mínimos y máximos de {escape(siglas)} por carrera</a>'
                f' · {escape(puntajes[uid]["proceso"])}</p>'
            )
        ciclos = historial.get(uid, [])
        if ciclos:
            toc_historial = '                <a href="#historial">Historial y documentos</a>'
            ciclos_html = "\n".join(ficha_ciclo(c, siglas, i == 0) for i, c in enumerate(ciclos))
            seccion_historial = f'''                <section id="historial" aria-labelledby="historial-title">
                    <h2 id="historial-title">Historial de ciclos y documentos oficiales</h2>
                    <p>Revisa cómo organizó {escape(siglas)} sus convocatorias anteriores junto con enlaces directos a cronogramas, reglamentos, temarios o resultados.</p>
                    <div class="marcos-intakes">
{ciclos_html}
                    </div>
                </section>'''
        else:
            toc_historial = ""
            seccion_historial = ""

        modalidades_html = "\n".join(
            f'''                        <article class="info-card">
                            <h3>{escape(item["titulo"])}</h3>
                            <p>{escape(item["texto"])}</p>
                        </article>'''
            for item in ficha["enfoque_modalidades"]
        )

        ejercicios_html = "\n".join(
            f'''                    <div class="study-note">
                        <h3>{escape(ej["tema"])}</h3>
                        <p>{escape(ej["enunciado"])}</p>
                        <details>
                            <summary>Ver solución paso a paso</summary>
                            <ol>{"".join(f"<li>{escape(paso)}</li>" for paso in ej["pasos"])}</ol>
                        </details>
                    </div>'''
            for ej in ficha["ejercicios"]
        )

        sim_slug = ficha.get("simulacro_slug")
        if sim_slug and sim_slug in simulacros:
            sim = simulacros[sim_slug]
            cant = sum(len(b["preguntas"]) for b in sim["bloques"])
            boton_sim_hero = f'                    <a class="hero-btn hero-btn--ghost" href="/simulacros/{escape(sim_slug)}/">Simulacro {escape(siglas)} ({cant} preguntas) →</a>'
            bloque_sim = (
                f'                    <p class="callout"><strong>Sigue practicando:</strong> resuelve el '
                f'<a href="/simulacros/{escape(sim_slug)}/">{escape(sim.get("titulo", "Simulacro " + siglas))}</a> '
                f'({cant} preguntas originales con cronómetro, corrección automática y explicaciones por bloque).</p>'
            )
            kpi_rec = f"Simulacro + {len(ficha['ejercicios'])} ejercicios"
            kpi_rec_sub = f"{cant} preguntas con corrección"
        else:
            boton_sim_hero = '                    <a class="hero-btn hero-btn--ghost" href="/practica-admision/">Prueba diagnóstica gratis →</a>'
            bloque_sim = (
                '                    <p class="callout"><strong>Continúa entrenando:</strong> pon a prueba tu nivel en nuestra '
                '<a href="/practica-admision/">prueba diagnóstica de 10 preguntas</a> o explora los '
                '<a href="/simulacros/">simulacros completos por universidad</a>.</p>'
            )
            kpi_rec = f"{len(ficha['ejercicios'])} ejercicios + guía"
            kpi_rec_sub = f"{len(ciclos)} ciclo(s) en archivo" if ciclos else "Práctica diagnóstica disponible"

        checklist_html = "\n".join(f"                        <li>{escape(paso)}</li>" for paso in ficha["checklist"])

        noticias_uni = [n for n in noticias if n["institucion"] == uid]
        if noticias_uni:
            items_not = "\n".join(
                f'                        <li><strong><a href="{escape(ruta_noticia(n))}">{escape(n["titulo"])}</a></strong><br>{escape(n["resumen"])}</li>'
                for n in noticias_uni
            )
            seccion_noticias = f'''                <section id="noticias" aria-labelledby="noticias-uni-title">
                    <h2 id="noticias-uni-title">Noticias y análisis de {escape(siglas)}</h2>
                    <ul class="links">
{items_not}
                    </ul>
                </section>'''
        else:
            seccion_noticias = ""

        faqs_html = "\n".join(
            f'''                        <details class="faq-item">
                            <summary>{escape(f_item["pregunta"])}</summary>
                            <p>{escape(f_item["respuesta"])}</p>
                        </details>'''
            for f_item in ficha["preguntas_frecuentes"]
        )

        relacionadas_html = "\n".join(
            f'''                        <li><a href="{escape(mapa_guias[rel]["ruta"])}"><img src="/logos/{escape(mapa_guias[rel]["id"])}.png" alt="" width="34" height="34" loading="lazy"><span>{escape(mapa_guias[rel]["siglas"])}<small>{escape(mapa_guias[rel]["ciudad"])}</small></span></a></li>'''
            for rel in ficha["relacionadas"]
            if rel in mapa_guias
        )

        # Structured data (WebPage + BreadcrumbList + FAQPage)
        schema_graph = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "WebPage",
                    "name": ficha["titulo_busqueda"],
                    "description": ficha["descripcion"],
                    "url": DOMINIO + ruta,
                    "inLanguage": "es-PE",
                    "publisher": {"@type": "Organization", "name": "Exámenes Perú", "url": DOMINIO + "/"},
                },
                {
                    "@type": "BreadcrumbList",
                    "itemListElement": [
                        {"@type": "ListItem", "position": 1, "name": "Inicio", "item": DOMINIO + "/"},
                        {"@type": "ListItem", "position": 2, "name": "Universidades", "item": DOMINIO + "/historial/"},
                        {"@type": "ListItem", "position": 3, "name": siglas, "item": DOMINIO + ruta},
                    ],
                },
                {
                    "@type": "FAQPage",
                    "mainEntity": [
                        {
                            "@type": "Question",
                            "name": faq["pregunta"],
                            "acceptedAnswer": {"@type": "Answer", "text": faq["respuesta"]},
                        }
                        for faq in ficha["preguntas_frecuentes"]
                    ],
                },
            ],
        }
        json_ld = (
            '    <script type="application/ld+json">'
            + json.dumps(schema_graph, ensure_ascii=False).replace("<", "\\u003c")
            + "</script>"
        )

        guardar_pagina(ruta, "ficha-universidad.template.html", {
            "HEADER": render_header(activa="universidades"),
            "TITULO_BUSQUEDA": escape(ficha["titulo_busqueda"]),
            "DESCRIPCION": escape(ficha["descripcion"]),
            "CANONICAL": DOMINIO + ruta,
            "JSON_LD": json_ld,
            "ID": escape(uid),
            "SIGLAS": escape(siglas),
            "NOMBRE_COMPLETO": escape(nombre),
            "SEDE": escape(inst["sede"]),
            "DEPARTAMENTO": escape(inst["departamento"]),
            "TIPO": tipo,
            "TITULO_H1": escape(ficha["titulo_h1"]),
            "BAJADA": escape(ficha["bajada"]),
            "PORTAL_OFICIAL": escape(inst["portal"]),
            "ETIQUETA_PORTAL": escape(inst["etiqueta"]),
            "LICENCIA_SUNEDU": escape(inst["licencia"]),
            "BOTON_SIMULACRO_HERO": boton_sim_hero,
            "ETIQUETA_FECHA": "Próxima fecha" if proximos else "Última fecha" if pasados else "Fecha de examen",
            "PROXIMA_FECHA": escape(proxima_fecha),
            "PROXIMA_NOTA": escape(proxima_nota),
            "KPI_RECURSOS": escape(kpi_rec),
            "KPI_RECURSOS_SUB": escape(kpi_rec_sub),
            "TOC_HISTORIAL": toc_historial,
            "BLOQUE_FECHAS": "\n".join(bloques_fechas),
            "SECCION_HISTORIAL": seccion_historial,
            "TARJETAS_MODALIDADES": modalidades_html,
            "EJERCICIOS": ejercicios_html,
            "BLOQUE_SIMULACRO": bloque_sim,
            "CHECKLIST": checklist_html,
            "SECCION_NOTICIAS": seccion_noticias,
            "FAQS": faqs_html,
            "RELACIONADAS": relacionadas_html,
        })
    print(f"Generadas {len(rutas)} guías universitarias detalladas.")
    return tuple(rutas)


def material_pregunta(pregunta: dict) -> str:
    contenido = []
    if pregunta.get("datos"):
        datos = "".join(f"<li>{escape(dato)}</li>" for dato in pregunta["datos"])
        contenido.append(f'                    <ul class="datos-pregunta">{datos}</ul>')
    if pregunta.get("figura") == "cuadrados-superpuestos":
        contenido.append('''                    <div class="cuadrados-superpuestos" role="img"
                         aria-label="Dos cuadrados superpuestos. El cuadrado girado tiene P en el vértice superior y Q en el inferior.">
                        <span class="rotulo-p" aria-hidden="true">P</span>
                        <span class="rotulo-q" aria-hidden="true">Q</span>
                    </div>''')
    return "\n".join(contenido)


def pregunta_simulacro(pregunta: dict, numero: int) -> str:
    letras = "abcde"
    correcta = pregunta["correcta"]
    identificador = pregunta.get("numero", numero)
    etiquetas = [
        f"{letra.upper()}. {escape(opcion)}"
        for letra, opcion in zip(letras, pregunta["opciones"], strict=True)
    ]
    opciones = "\n".join(
        f'                        <label><input type="radio" name="p{numero}" value="{letra}"> {etiqueta}</label>'
        for letra, etiqueta in zip(letras, etiquetas, strict=True)
    )
    return f'''
                <fieldset class="pregunta" data-correcta="{letras[correcta]}">
                    <legend>{identificador}. {escape(pregunta["enunciado"])}</legend>
{material_pregunta(pregunta)}
                    <div class="opciones">
{opciones}
                    </div>
                    <details>
                        <summary>Ver solución de la pregunta {identificador}</summary>
                        <p><strong>{etiquetas[correcta]}</strong></p>
                        <p>{escape(pregunta["solucion"])}</p>
                    </details>
                </fieldset>'''


def preguntas_para_revision(preguntas: list) -> str:
    if not preguntas:
        return ""
    ejercicios = []
    for pregunta in preguntas:
        opciones = "".join(f"<li>{escape(opcion)}</li>" for opcion in pregunta["opciones"])
        ejercicios.append(f'''
                    <article class="pregunta-revision">
                        <p><strong>{pregunta["numero"]}. {escape(pregunta["enunciado"])}</strong></p>
{material_pregunta(pregunta)}
                        <ol type="A">{opciones}</ol>
                        <p>{escape(pregunta["solucion"])}</p>
                    </article>''')
    return f'''
                <details class="revision-cuadernillo">
                    <summary>Preguntas para revisión sin puntuación</summary>
{"".join(ejercicios)}
                </details>'''


def contenido_simulacro(simulacro: dict, siglas: str, institucion_id: str) -> str:
    numero = 1
    secciones = []
    resultados = []
    enlaces_secciones = []
    for indice, bloque in enumerate(simulacro["bloques"], start=1):
        area = f"bloque-{indice}"
        nombre = escape(bloque["nombre"])
        enlaces_secciones.append(f'<a href="#{area}">{nombre}</a>')
        lectura = f'                <div class="lectura"><p>{escape(bloque["lectura"])}</p></div>' if bloque.get("lectura") else ""
        preguntas = [
            pregunta_simulacro(pregunta, n)
            for n, pregunta in enumerate(bloque["preguntas"], start=numero)
        ]
        numero += len(preguntas)
        secciones.append(f'''
            <section id="{area}" aria-labelledby="{area}-titulo">
                <h2 id="{area}-titulo">{nombre}</h2>
{lectura}
{"".join(preguntas)}
            </section>''')
        resultados.append(f'<div><dt>{nombre}</dt><dd data-area="{area}"></dd></div>')
    if simulacro.get("formato") == "cuadernillo":
        instrucciones = f'''
                <p>{numero - 1} preguntas en esta selección histórica. {escape(simulacro["alcance"])}</p>
                <p>{escape(simulacro["atribucion"])}</p>'''
        cuadernillo = enlace_oficial(simulacro["fuente_cuadernillo"], "Ver ejemplar del cuadernillo", siglas)
        instrucciones += f"\n                <p>{cuadernillo}</p>"
    else:
        instrucciones = f'''
                <p><strong>Práctica original.</strong> {numero - 1} ejercicios y soluciones de Exámenes Perú. Tiempo sugerido de {simulacro["minutos"]} minutos.</p>'''
    fuente = enlace_oficial(simulacro["fuente"], "Portal de referencia para el proceso de admisión", siglas)
    guia = HISTORIALES_PROPIOS.get(institucion_id)
    enlace_guia = f' · <a href="{escape(guia)}">Ver guía completa de {escape(siglas)}</a>' if guia else ""
    return f'''
            <section aria-labelledby="instrucciones">
                <h2 id="instrucciones">{escape(simulacro["enfoque"])}</h2>
{instrucciones}
                <p>Marca una alternativa por pregunta. Usa el cronómetro opcional si deseas entrenar con presión de tiempo y pulsa <strong>Corregir simulacro</strong> para revisar tus resultados por tema.</p>
                <nav class="simulacro-secciones" aria-label="Secciones del simulacro">
                    {" ".join(enlaces_secciones)} <a href="#revision">Revisar respuestas</a>
                </nav>
            </section>
{"".join(secciones)}
            <section aria-labelledby="revision">
                <h2 id="revision">Revisa tus respuestas</h2>
                <button type="button" id="corregir" hidden>Corregir simulacro</button>
                <div id="resultado" hidden>
                    <h3 id="titulo-resultado" tabindex="-1">Resultado</h3>
                    <p id="resumen-resultado" aria-live="polite"></p>
                    <dl>{"".join(resultados)}</dl>
                </div>
{preguntas_para_revision(simulacro.get("revision", []))}
                <p>{fuente}</p>
                <p><a href="/simulacros/">Ver los simulacros de otras universidades</a>{enlace_guia}</p>
            </section>'''


def generar_simulacros() -> tuple:
    instituciones = {item["id"]: item for item in cargar_padron()["universidades"]}
    rutas = ["/simulacros/"]
    tarjetas = {}
    simulacros = cargar_simulacros()
    for codigo, simulacro in sorted(simulacros.items(), key=lambda entrada: entrada[1].get("institucion", entrada[0])):
        inst_id = simulacro.get("institucion", codigo)
        institucion = instituciones[inst_id]
        ruta = f"/simulacros/{codigo}/"
        rutas.append(ruta)
        titulo = simulacro.get("titulo", f'Simulacro de admisión {institucion["siglas"]}')
        enfoque = escape(simulacro["enfoque"])
        minutos = simulacro.get("minutos", 20)
        tipo = "Selección histórica" if simulacro.get("formato") == "cuadernillo" else "Práctica original"
        cantidad = sum(len(bloque["preguntas"]) for bloque in simulacro["bloques"])
        preguntas = "1 pregunta" if cantidad == 1 else f"{cantidad} preguntas"
        titulo_busqueda = simulacro.get("titulo_busqueda", f"{titulo} gratis | {preguntas}")
        descripcion = (
            f'Practica gratis con {preguntas} en {minutos} minutos. '
            f'{enfoque}. Revisa tu puntaje y las respuestas explicadas.'
        )
        tarjeta = f'''                        <li class="sim-item">
                            <a href="{ruta}">{escape(titulo)}</a>
                            <div class="sim-item-meta">
                                <span class="sim-pill">{cantidad} preguntas</span>
                                <span>{minutos} min sugeridos</span>
                                <span>{tipo}</span>
                            </div>
                            <p class="sim-item-enfoque">{enfoque}</p>
                        </li>'''
        tarjetas.setdefault(institucion["id"], []).append(tarjeta)
        guardar_pagina(ruta, "simulacros.template.html", {
            "HEADER": render_header(activa="simulacros"),
            "TITULO": escape(titulo),
            "TITULO_BUSQUEDA": escape(titulo_busqueda),
            "CANONICAL": DOMINIO + ruta,
            "DESCRIPCION": descripcion,
            "SCRIPT": '    <script src="/practica-admision/practica.js" defer></script>',
            "MAIN_CLASE": "",
            "DATA_MINUTOS": f' data-minutos="{minutos}"',
            "MIGAS": f'<a href="/">Inicio</a> / <a href="/simulacros/">Simulacros</a> / {escape(institucion["siglas"])}',
            "CONTENIDO": contenido_simulacro(simulacro, institucion["siglas"], inst_id),
        })

    tarjetas_uni = []
    for codigo, fichas in tarjetas.items():
        inst = instituciones[codigo]
        guia = HISTORIALES_PROPIOS.get(codigo)
        extra = " sim-uni-card--featured" if codigo in ("unmsm", "uni") else ""
        pie = (
            f'<div class="sim-uni-footer"><a href="{escape(guia)}">Ver guía completa de {escape(inst["siglas"])} →</a></div>'
            if guia else ""
        )
        tarjetas_uni.append(f'''                <article class="sim-uni-card{extra}" id="institucion-{codigo}">
                    <div class="sim-uni-head">
                        <img src="/logos/{escape(codigo)}.png" alt="" width="52" height="52" loading="lazy">
                        <div>
                            <h2>{escape(inst["nombre"])}</h2>
                            <p>{escape(inst["siglas"])} · {escape(inst["sede"])}</p>
                        </div>
                    </div>
                    <ul class="sim-list">
{"".join(fichas)}
                    </ul>
                    {pie}
                </article>''')

    catalogo = f'''            <section aria-labelledby="catalogo-title">
                <h2 id="catalogo-title">Elige tu universidad y empieza a practicar</h2>
                <p>Todas las prácticas son gratuitas, incluyen cronómetro opcional, corrección inmediata por área y explicaciones paso a paso elaboradas por Exámenes Perú.</p>
                <div class="sim-catalog-grid">
{"".join(tarjetas_uni)}
                </div>
            </section>
            <section aria-labelledby="diagnostico-title">
                <h2 id="diagnostico-title">¿Aún no eliges universidad?</h2>
                <p>Empieza con nuestra <a href="/practica-admision/">prueba diagnóstica general de 10 preguntas</a> (razonamiento matemático, lógica y comprensión lectora) y organiza tu repaso con la <a href="/guia-preparacion-examen-admision-peru/">guía de estudio de 6 semanas</a>.</p>
            </section>'''

    guardar_pagina(rutas[0], "simulacros.template.html", {
        "HEADER": render_header(activa="simulacros"),
        "TITULO": "Simulacros de admisión por universidad",
        "TITULO_BUSQUEDA": "Simulacros de admisión gratis | UNI, San Marcos, UNAC y UNC",
        "CANONICAL": DOMINIO + rutas[0],
        "DESCRIPCION": "Elige un simulacro de la UNI, San Marcos, la UNAC o la UNC. Practica en línea con cronómetro y revisa tu puntaje y la explicación de cada respuesta.",
        "SCRIPT": "",
        "MAIN_CLASE": " editorial-main--wide",
        "DATA_MINUTOS": "",
        "MIGAS": '<a href="/">Inicio</a> / Simulacros',
        "CONTENIDO": catalogo,
    })
    return tuple(rutas)


def estado_noticia(noticia: dict, hoy: str) -> str:
    if noticia.get("resultados"):
        return "Resultados publicados"
    if noticia["fecha_examen"] < hoy:
        return "Convocatoria pasada"
    inscripcion = noticia.get("inscripcion")
    if not inscripcion:
        return "Examen programado"
    if inscripcion["fin"] < hoy:
        return "Inscripción cerrada"
    if inscripcion.get("inicio") and inscripcion["inicio"] > hoy:
        return "Inscripción próxima"
    if inscripcion["fin"] == hoy:
        return "Último día de inscripción"
    if not inscripcion.get("inicio") and not inscripcion.get("abierta_al"):
        return "Cierre de inscripción anunciado"
    return "Inscripción abierta"


def generar_noticias(hoy=None) -> tuple:
    hoy = hoy or ahora_lima().date().isoformat()
    agendas = agendas_mensuales(cargar_calendario()["eventos"])
    ruta_indice = "/noticias/"
    puntajes = cargar_puntajes()
    titulo_indice = "Noticias de admisión universitaria"
    bajada_indice = "Revisa fechas de examen, inscripciones y resultados de las universidades del Perú. Cada noticia incluye el cronograma y sus fuentes oficiales."
    noticias = cargar_noticias()
    instituciones = {item["id"]: item for item in cargar_padron()["universidades"]}
    rutas, proximas, anteriores = [ruta_indice], [], []
    noticias.sort(key=lambda item: (
        item["fecha_examen"] < hoy, -date.fromisoformat(item["publicado"]).toordinal(),
        item.get("primera_jornada", item["fecha_examen"]),
    ))
    for noticia in noticias:
        inst_id = noticia["institucion"]
        institucion = instituciones[inst_id]
        siglas = escape(institucion["siglas"])
        ruta = ruta_noticia(noticia)
        rutas.append(ruta)
        titulo, resumen = escape(noticia["titulo"]), escape(noticia["resumen"])
        titulo_busqueda = escape(noticia.get("titulo_busqueda", noticia["titulo"]))
        descripcion = escape(noticia.get("descripcion_busqueda", noticia["resumen"]))
        lugar = escape(noticia["lugar"])
        entrada = escape(noticia["entrada"])
        pie_foto = escape(noticia["pie_foto"])
        foto = foto_noticia(noticia, "news-article-photo", "(max-width: 780px) 94vw, (max-width: 1200px) 43vw, 520px", True)
        modalidad = escape(noticia["modalidad"])
        fechas = "\n".join(
            f"                        <dt>{escape(etiqueta)}</dt><dd>{fecha_html(dia)}</dd>"
            for etiqueta, dia in noticia["fechas"]
        )
        secciones = "\n".join(
            f'                    <section class="news-section" id="tema-{indice}"><h2>{escape(encabezado)}</h2>'
            + "".join(f"<p>{escape(parrafo)}</p>" for parrafo in parrafos)
            + "</section>"
            for indice, (encabezado, *parrafos) in enumerate(noticia["secciones"], 1)
        )
        indice_temas = "".join(
            f'<li><a href="#tema-{indice}">{escape(seccion[0])}</a></li>'
            for indice, seccion in enumerate(noticia["secciones"], 1)
        )
        fuentes = "\n".join(
            f"                            <li>{enlace_oficial(url, nombre, institucion['siglas'])}</li>"
            for nombre, url in noticia["fuentes"]
        )
        publicado = fecha_html(noticia["publicado"])
        actualizado = fecha_html(noticia["actualizado"]) if noticia.get("actualizado") else ""
        revision = f"<p>Actualizado el {actualizado}</p>" if actualizado else ""
        estado = estado_noticia(noticia, hoy)
        resultados = ""
        if noticia.get("resultados"):
            enlace = enlace_oficial(noticia["resultados"], "Ver resultados oficiales", institucion["siglas"])
            resultados = f"<p>{enlace}</p>"
        pasada = noticia["fecha_examen"] < hoy
        clase_estado = " is-archive" if pasada else ""
        inscripcion = noticia.get("inscripcion") or {}
        estado_html = (
            f'<div class="news-status{clase_estado}" data-exam="{noticia["fecha_examen"]}" '
            f'data-start="{inscripcion.get("inicio") or ""}" data-end="{inscripcion.get("fin") or ""}" '
            f'data-results="{int(bool(noticia.get("resultados")))}" data-nosnippet>{estado}</div>'
        )
        marcado = {
            "@context": "https://schema.org", "@type": "NewsArticle",
            "url": DOMINIO + ruta, "articleSection": "Admisión universitaria",
            "citation": [url for _, url in noticia["fuentes"]],
            "mainEntityOfPage": DOMINIO + ruta, "headline": noticia["titulo"],
            "description": noticia["resumen"], "image": [DOMINIO + imagen_noticia(noticia)],
            "datePublished": noticia["publicado"], "inLanguage": "es-PE",
            "author": {"@type": "Organization", "name": "Redacción de Exámenes Perú", "url": DOMINIO + "/acerca-de/"},
            "publisher": {"@type": "Organization", "name": "Exámenes Perú", "url": DOMINIO + "/"},
        }
        if actualizado:
            marcado["dateModified"] = noticia["actualizado"]
        datos_articulo = json.dumps(marcado, ensure_ascii=False).replace("<", "\\u003c")
        guia = ""
        for mes in meses_noticia(noticia):
            if mes in agendas:
                guia += f'<p><a href="{ruta_mes(mes)}">Comparar los exámenes de {nombre_mes(mes)}</a></p>'
        if inst_id in puntajes:
            guia += f'<p><a href="/puntajes/#{inst_id}">Puntajes históricos de {siglas} por carrera</a></p>'
        ruta_uni = HISTORIALES_PROPIOS.get(inst_id)
        cta_uni = (
            f'                    <a class="news-uni-callout" href="{escape(ruta_uni)}">Ver guía completa de {siglas} →</a>'
            if ruta_uni else ""
        )
        relacionados = "\n".join(
            f"""                <li>
                    <a href="{escape(ruta_noticia(otra))}">
                        <img src="{escape(imagen_noticia(otra, miniatura=True))}" alt="" width="640" height="427" loading="lazy" decoding="async">
                        <span>{escape(otra["titulo"])}</span>
                    </a>
                </li>"""
            for otra in sorted((n for n in noticias if n["slug"] != noticia["slug"]),
                               key=lambda n: (n["institucion"] != inst_id, n["fecha_examen"][:7] != noticia["fecha_examen"][:7]))[:2]
        )
        contenido = f"""        <article class="news-article">
          <div class="news-lead-grid">
            <header class="news-article-header">
                <div class="news-article-label">
                    {logo_html(institucion)}
                    <div><p>{siglas} · {lugar}</p><p>{modalidad}</p></div>
                    {estado_html}
                </div>
                <h1>{titulo}</h1>
                <p class="news-article-lead">{resumen}</p>{resultados}
                <div class="news-byline">
                    <img class="brand-badge" src="/logos/logo.svg" alt="" width="38" height="38">
                    <div><p><strong>Redacción de Exámenes Perú</strong></p><p>Publicado el {publicado}</p>{revision}</div>
                </div>
            </header>
            <figure class="news-figure">
                {foto}
                <figcaption><span>{pie_foto}</span><span>Ilustración generada con IA</span></figcaption>
            </figure>
          </div>
            <div class="news-article-grid">
                <aside class="news-keydates" aria-labelledby="news-dates-title">
                    <h2 id="news-dates-title">{"Fechas de la convocatoria" if pasada else "Agenda del postulante"}</h2>
                    <dl>
{fechas}
                    </dl>
{guia}
{cta_uni}
                    <nav class="news-topics" aria-label="Temas de la noticia"><ul>{indice_temas}</ul></nav>
                </aside>
                <div class="news-article-text">
                    <p class="news-opening">{entrada}</p>
{secciones}
                    <section class="news-section news-sources">
                        <h2>Fuentes oficiales</h2>
                        <ul>
{fuentes}
                        </ul>
                    </section>
                </div>
            </div>
        </article>
        <section class="news-related" aria-labelledby="news-related-title">
            <h2 id="news-related-title">Más noticias de admisión</h2>
            <ul>
{relacionados}
            </ul>
        </section>"""
        guardar_pagina(ruta, "noticias.template.html", {
            "HEADER": render_header(activa="noticias"),
            "TITULO_BUSQUEDA": titulo_busqueda, "DESCRIPCION": descripcion, "CANONICAL": f"{DOMINIO}{ruta}",
            "TIPO": "article", "CONTENIDO": contenido,
            "RECURSOS": '    <script src="/noticias/estado.js" defer></script>',
            "ESTRUCTURADOS": f'    <script type="application/ld+json">{datos_articulo}</script>',
            "OG_IMAGEN": f'    <meta property="og:image" content="{DOMINIO}{escape(imagen_noticia(noticia))}">',
            "MIGAS": '<a href="/">Inicio</a> / <a href="/noticias/">Noticias</a>',
        })
        tarjetas = anteriores if pasada else proximas
        tarjetas.append(f"""            <article class="news-card">
                <img src="{escape(imagen_noticia(noticia, miniatura=True))}" alt="" width="640" height="427" loading="lazy" decoding="async">
                <div>
                    <p class="story-kicker">{siglas} · {lugar}</p>
                    {estado_html}
                    <h3><a href="{escape(ruta)}">{titulo}</a></h3>
                    <p class="news-card-date">{"Actualizado el " + actualizado if actualizado else "Publicado el " + publicado}</p>
                    <p class="story-summary">{resumen}</p>
                </div>
            </article>""")

    grupos = [
        f'<section id="{clave}" class="news-edition"{"" if tarjetas else " hidden"}><h2>{titulo}</h2><div class="news-index">' + "\n".join(tarjetas) + "</div></section>"
        for clave, titulo, tarjetas in (("proximas", "Próximos exámenes", proximas), ("archivo", "Archivo de convocatorias", anteriores))
    ]
    contenido_indice = f"""        <header class="news-index-hero">
            <h1>{titulo_indice}</h1>
            <p>{bajada_indice}</p>
        </header>
        {''.join(grupos)}"""
    guardar_pagina(ruta_indice, "noticias.template.html", {
        "HEADER": render_header(activa="noticias"),
        "TITULO_BUSQUEDA": titulo_indice + " | Exámenes Perú", "DESCRIPCION": bajada_indice, "CANONICAL": f"{DOMINIO}{ruta_indice}",
        "TIPO": "website", "CONTENIDO": contenido_indice,
        "RECURSOS": '    <script src="/noticias/estado.js" defer></script>',
        "OG_IMAGEN": f'    <meta property="og:image" content="{DOMINIO}/logos/og-cover.png">',
        "ESTRUCTURADOS": datos_calendario(ruta_indice, titulo_indice, bajada_indice,
                                         [(n["titulo"], ruta_noticia(n)) for n in noticias]),
        "MIGAS": '<a href="/">Inicio</a> / <span aria-current="page">Noticias</span>',
    })
    return tuple(rutas)


def meses_noticia(noticia):
    dias = noticia.get("jornadas") or [noticia.get("primera_jornada"), noticia["fecha_examen"]]
    return list(dict.fromkeys(dia[:7] for dia in dias if dia))


def generar_agendas() -> tuple:
    agendas = agendas_mensuales(cargar_calendario()["eventos"])
    universidades = {u["id"]: u for u in cargar_padron()["universidades"]}
    noticias = cargar_noticias()
    for mes, eventos in agendas.items():
        generar_agenda(mes, eventos, universidades, agendas, noticias)
    return tuple(ruta_mes(mes) for mes in agendas)


def generar_agenda(mes, eventos_mes, universidades, agendas, noticias):
    ruta = ruta_mes(mes)
    nombre, anio = nombre_mes(mes).split()
    jornadas = defaultdict(list)
    for evento in eventos_mes:
        jornadas[evento["fecha"]].append(evento)

    dias, saltos, enlaces, coincidencias = [], [], [], []
    for dia, eventos in sorted(jornadas.items()):
        numero = date.fromisoformat(dia).day
        saltos.append(f'<a href="#dia-{numero}">{numero} {nombre[:3]}.</a>')
        siglas = sorted({universidades[e["institucion"]]["siglas"] for e in eventos})
        grupo = ", ".join(siglas)
        enlaces.append((f"{numero} de {nombre} · {grupo}", f"{ruta}#dia-{numero}"))
        if len(siglas) > 1:
            coincidencias.append(f'<li><a href="#dia-{numero}">{numero} de {nombre}</a> · {escape(grupo)}</li>')
        filas = []
        for evento in sorted(eventos, key=lambda e: universidades[e["institucion"]]["siglas"]):
            uid = evento["institucion"]
            universidad = universidades[uid]
            inscripcion = evento.get("inscripcion", {})
            inicio, cierre = inscripcion.get("inicio"), inscripcion.get("fin")
            if inicio and cierre:
                plazo = f"Inscripción del {fecha_html(inicio)} al {fecha_html(cierre)}."
            elif cierre:
                plazo = f"Inscripción hasta el {fecha_html(cierre)}."
            elif inscripcion.get("abierta_al"):
                plazo = f'Inscripción abierta al {fecha_html(inscripcion["abierta_al"])}. Cierre por confirmar.'
            else:
                plazo = "Consulta el plazo de inscripción en la convocatoria."
            if inscripcion.get("hora_cierre"):
                plazo += f' El registro cierra a las {escape(inscripcion["hora_cierre"])}.'
            nota = f'<p>{escape(evento["nota"])}</p>' if evento.get("nota") else ""
            ubicacion = escape(evento.get("ubicacion", universidad["sede"]))
            fuente = enlace_oficial(evento["fuente"], evento.get("etiqueta_fuente", "Ver fuente"), universidad["siglas"])
            if evento.get("cronograma"):
                fuente += " · " + enlace_oficial(evento["cronograma"], "Ver plazos de inscripción", universidad["siglas"])
            if evento.get("resultados"):
                fuente += " · " + enlace_oficial(evento["resultados"], "Ver resultados", universidad["siglas"])
            guia = HISTORIALES_PROPIOS.get(uid)
            titulo_uni = f'{escape(universidad["siglas"])} · {escape(universidad["nombre"])}'
            if guia:
                titulo_uni = f'<a href="{escape(guia)}">{titulo_uni}</a>'
            filas.append(f"""                <li>{logo_html(universidad)}<div>
                    <h3>{titulo_uni}</h3>
                    <p>{escape(evento["proceso"])}</p><p class="month-place">{ubicacion}</p>
                    <p>{plazo}</p>{nota}<p>{fuente}</p></div></li>""")
        lista = "\n".join(filas)
        dias.append(f"""            <section class="month-day" id="dia-{numero}">
                <h2><time datetime="{dia}">{numero} de {nombre}</time></h2>
                <ul>
{lista}
                </ul>
            </section>""")

    listado = "\n".join(dias)
    notas = [n for n in noticias if mes in meses_noticia(n)]
    lecturas = "".join(f'<li><a href="{ruta_noticia(n)}">{escape(n["titulo"])}</a></li>' for n in notas)
    otros = "".join(
        f'<li><a href="{ruta_mes(m)}">{nombre_mes(m).capitalize()}</a></li>' for m in agendas if m != mes
    )
    cantidad = len({e["institucion"] for e in eventos_mes})
    titulo = f"Exámenes de admisión en {nombre} de {anio}"
    universidades_mes = "1 universidad" if cantidad == 1 else f"{cantidad} universidades"
    titulo_busqueda = f"Exámenes de admisión en {nombre} {anio} | {universidades_mes}"
    evaluaciones = "1 evaluación" if len(eventos_mes) == 1 else f"{len(eventos_mes)} evaluaciones"
    descripcion = (
        f"Consulta {evaluaciones} de {universidades_mes} del Perú en {nombre} de {anio}. "
        "Compara sedes, modalidades y plazos de inscripción por día."
    )
    cruces = ""
    if coincidencias:
        cruces = f'<h2>Exámenes que coinciden</h2><ul>{"".join(coincidencias)}</ul>'
    if lecturas:
        lecturas = f'<h2>Noticias del proceso</h2><ul>{lecturas}</ul>'
    if otros:
        otros = f'<h2>Otros meses</h2><ul>{otros}</ul>'
    contenido = f"""        <header class="month-cover">
            <h1>{titulo}</h1><p>{descripcion}</p>
            <nav aria-label="Saltar al día del examen">{''.join(saltos)}</nav>
        </header>
        <div class="month-layout">
            <div>
{listado}
            </div>
            <aside class="month-advice">
                {cruces}{lecturas}{otros}
                <p><a href="/#calendario">Ver próximos exámenes de admisión →</a></p>
            </aside>
        </div>"""
    guardar_pagina(ruta, "noticias.template.html", {
        "HEADER": render_header(activa="calendario"),
        "TITULO_BUSQUEDA": titulo_busqueda,
        "DESCRIPCION": descripcion, "CANONICAL": DOMINIO + ruta,
        "TIPO": "website",
        "OG_IMAGEN": f'    <meta property="og:image" content="{DOMINIO}/logos/og-cover.png">',
        "ESTRUCTURADOS": datos_calendario(ruta, titulo_busqueda, descripcion, enlaces),
        "CONTENIDO": contenido, "MIGAS": f'<a href="/">Inicio</a> / <span aria-current="page">{nombre_mes(mes).capitalize()}</span>',
    })


def generar_puntajes():
    ruta = "/puntajes/"
    titulo = "Puntajes mínimos y máximos de ingreso por carrera en Perú"
    descripcion = ("Consulta puntajes de ingreso por carrera de San Marcos, UNI, UNFV, UNSAAC y UNSA. "
                   "Revisa mínimos, máximos, ingresantes y resultados oficiales por modalidad.")
    universidades = {u["id"]: u for u in cargar_padron()["universidades"]}
    notas = {
        "unmsm": "La selección corresponde al examen general EBR y EBA en Lima. Si la carrera se dicta en varias sedes, consulta la fila de tu sede en la tabla completa.",
        "uni": "Estos resultados corresponden al Ingreso Escolar Nacional de Lima y Callao. En Ciencia de la Computación hubo un solo ingresante, de ahí que ambos puntajes coincidan.",
        "unfv": "La resolución de la Villarreal reúne varias modalidades. Para comprobar estos valores, busca tu carrera en el grupo de ingreso ordinario.",
        "unsaac": "La tabla recoge el examen ordinario de Cusco. El CEPRU y Primera Oportunidad tienen sus propios resultados.",
        "unsa": "La UNSA publicó este cuadro para el CPU Quintos. Para evaluar el examen ordinario, consulta el reporte específico de esa modalidad.",
    }
    enlaces, saltos, tablas = [], [], []
    for uid, ficha in cargar_puntajes().items():
        inst = universidades[uid]
        siglas = escape(inst["siglas"])
        proceso = escape(ficha["proceso"])
        enlaces.append((inst["siglas"] + " · " + ficha["proceso"], ruta + "#" + uid))
        saltos.append(f'<a href="#{uid}">{siglas}</a>')
        filas = []
        for carrera in ficha["carreras"]:
            nombre = escape(carrera["nombre"])
            if carrera.get("fuente"):
                nombre = enlace_oficial(carrera["fuente"], carrera["nombre"], inst["siglas"])
            minimo, maximo = (escape(carrera[k].replace(".", ",")) for k in ("minimo", "maximo"))
            filas.append(f'<tr><th scope="row">{nombre}</th><td data-label="Mínimo">{minimo}</td>'
                         f'<td data-label="Máximo">{maximo}</td>'
                         f'<td data-label="Ingresantes">{carrera["ingresantes"]}</td></tr>')
        fuente = enlace_oficial(ficha["fuente"], "Resultados oficiales", inst["siglas"])
        if uid == "unmsm":
            fuente += ' · <a href="/san-marcos/#puntajes">Todas las carreras y sedes de San Marcos</a>'
        elif uid in HISTORIALES_PROPIOS:
            fuente += f' · <a href="{HISTORIALES_PROPIOS[uid]}">Guía de admisión {siglas}</a>'
        tablas.append(f'''            <section class="ranges" id="{uid}">
                <header>{logo_html(inst)}<div><h2>Puntajes {siglas}</h2><p>{escape(inst["nombre"])}</p></div></header>
                <div class="ranges-table" tabindex="0" role="region" aria-label="Puntajes de {siglas}">
                    <table>
                        <caption>{proceso}</caption>
                        <thead><tr><th scope="col">Carrera</th><th scope="col">Mínimo</th>
                        <th scope="col">Máximo</th><th scope="col">Ingresantes</th></tr></thead>
                        <tbody>{"".join(filas)}</tbody>
                    </table>
                </div>
                <p>{escape(notas[uid])}</p><p>{fuente}</p>
            </section>''')
    contenido = f'''        <header class="month-cover">
            <h1>{titulo}</h1>
            <p>Busca tu carrera y comprueba qué puntajes obtuvieron quienes alcanzaron una vacante. Cada tabla indica el ciclo, la modalidad y la cantidad de ingresantes.</p>
            <nav aria-label="Ir a los puntajes de una universidad">{"".join(saltos)}</nav>
        </header>
        <div class="month-layout">
            <div>
                <div id="ranges-filter" hidden>
                    <label for="ranges-query">Buscar carrera o universidad</label>
                    <input type="search" id="ranges-query" placeholder="Ej. Medicina, Sistemas o UNI">
                    <p role="status" id="ranges-count"></p>
                </div>
                {"".join(tablas)}
            </div>
            <aside class="month-advice">
                <h2>¿Qué indica el mínimo?</h2>
                <p>Es el puntaje más bajo entre quienes ingresaron a esa carrera en ese proceso. El máximo corresponde al ingresante con la nota más alta.</p>
                <p>Una misma nota puede tener distinto valor según la escala de la universidad. Compara tu simulacro con la misma carrera, sede y modalidad. Las vacantes y los resultados cambian en cada ciclo.</p>
                <p>Estas tablas conservan los decimales de los reportes. La portada redondea a tres decimales.</p>
                <p><a href="/san-marcos/#puntajes">Buscar por sede en San Marcos</a></p>
                <p><a href="/simulacros/">Practicar con un simulacro</a></p>
                <p><a href="/#calendario">Ver próximos exámenes</a></p>
            </aside>
        </div>'''
    guardar_pagina(ruta, "noticias.template.html", {
        "HEADER": render_header(), "TITULO_BUSQUEDA": titulo, "DESCRIPCION": descripcion,
        "CANONICAL": DOMINIO + ruta, "TIPO": "website", "CONTENIDO": contenido,
        "OG_IMAGEN": f'    <meta property="og:image" content="{DOMINIO}/logos/og-cover.png">',
        "RECURSOS": '    <link rel="stylesheet" href="/puntajes/puntajes.css">\n    <script src="/puntajes/puntajes.js" defer></script>',
        "ESTRUCTURADOS": datos_calendario(ruta, titulo, descripcion, enlaces),
        "MIGAS": '<a href="/">Inicio</a> / <span aria-current="page">Puntajes por carrera</span>',
    })


def generar_senati(senati):
    catalogo = json.loads((RAIZ / "data/carreras-senati.json").read_text(encoding="utf-8"))
    ruta = senati["guia"]
    titulo = "Admisión SENATI 2027 | Carreras, sedes e inscripciones"
    descripcion = ("¿Hay examen de admisión en SENATI? Revisa el ingreso directo 2027-10, "
                   "busca carreras por duración y consulta requisitos, pensiones y plazos por sede.")
    grupos = []
    cantidad = 0
    for area, carreras in catalogo["areas"].items():
        filas = []
        for carrera in carreras:
            url = "https://www.senati.edu.pe/especialidades/" + carrera["ruta"]
            semestres = carrera["semestres"]
            filas.append(f'<li data-semestres="{semestres}"><a href="{escape(url)}">{escape(carrera["nombre"])}</a>'
                         f'<span>{semestres} semestres</span></li>')
        cantidad += len(filas)
        grupos.append(f'<details class="sen-area"><summary>{escape(area)} <span>{len(filas)}</span></summary>'
                      f'<ul>{"".join(filas)}</ul></details>')
    sedes = "".join(f'<div><dt>{escape(region)}</dt><dd>{escape(locales)}</dd></div>'
                    for region, locales in senati["sedes"].items())
    contenido = (RAIZ / "templates/senati.contenido.html").read_text(encoding="utf-8")
    secciones = [("Carreras", "carreras"), ("Sedes", "sedes"), ("Inscripción", "inscripcion"),
                 ("Costos", "costos"), ("Requisitos", "requisitos")]
    enlaces = [(nombre, ruta + "#" + ancla) for nombre, ancla in secciones]
    guardar_pagina(ruta, "noticias.template.html", {
        "HEADER": render_header(activa="institutos"), "TITULO_BUSQUEDA": titulo,
        "DESCRIPCION": descripcion, "CANONICAL": DOMINIO + ruta, "TIPO": "website",
        "OG_IMAGEN": f'    <meta property="og:image" content="{DOMINIO}/logos/og-cover.png">',
        "RECURSOS": '    <link rel="stylesheet" href="/senati/guia.css">\n    <script src="/senati/guia.js" defer></script>',
        "ESTRUCTURADOS": datos_calendario(ruta, titulo, descripcion, enlaces),
        "MIGAS": '<a href="/">Inicio</a> / <a href="/institutos/">Institutos</a> / <span aria-current="page">SENATI</span>',
        "CONTENIDO": contenido,
        "INDICE": "".join(f'<a href="#{ancla}">{nombre}</a>' for nombre, ancla in secciones),
        "CARRERAS": "\n".join(grupos), "CANTIDAD": cantidad, "SEDES": sedes,
        "REVISION": fecha_html(catalogo["revision"]), "CATALOGO": escape(catalogo["fuente"]),
        "ADMISION": escape(senati["fuente"]), "POSTULAR": escape(senati["postulacion"]),
        "ESCUELA": escape(senati["escuela"]),
    })


def generar_institutos():
    ruta = "/institutos/"
    titulo = "Admisión 2027 en institutos públicos, SENCICO y SENATI"
    descripcion = ("Consulta fechas de examen e inscripción de institutos públicos y SENCICO en Perú. "
                   "Busca por departamento y revisa cómo postular a SENATI.")
    padron = json.loads((RAIZ / "data/institutos-publicos.json").read_text(encoding="utf-8"))
    datos = json.loads((RAIZ / "data/admision-institutos.json").read_text(encoding="utf-8"))
    registros = {fila["codigo"]: fila for fila in padron["institutos"]}
    fichas = []
    for codigo, aviso in datos["convocatorias"].items():
        instituto = registros[codigo]
        if "2027" not in aviso.get("proceso", ""):
            continue
        lugar = ", ".join(dict.fromkeys(instituto[k] for k in ("distrito", "provincia", "departamento")))
        fichas.append({**instituto, "ubicacion": lugar, **aviso})
    generar_senati(datos["senati"])
    fichas.extend(convocatorias_nacionales(datos))
    fichas.sort(key=lambda f: (f.get("fecha", "9999"), f["nombre"]))
    enlaces, tarjetas = [], []
    for ficha in fichas:
        codigo = ficha["codigo"]
        nombre = ficha["nombre"]
        fecha = ficha.get("fecha", "")
        if len(fecha) == 10:
            periodo = fecha_html(fecha)
        elif fecha:
            periodo = f'<time datetime="{fecha}">{nombre_mes(fecha).capitalize()}</time> · Día por confirmar'
        else:
            periodo = escape(ficha.get("periodo", "Por confirmar"))
        fuente = enlace_oficial(ficha["fuente"], ficha.get("etiqueta", "Ver convocatoria oficial"), nombre)
        if ficha.get("guia"):
            fuente = f'<a class="official-link" href="{escape(ficha["guia"])}">Ver carreras y requisitos</a>' + fuente
        enlaces.append((nombre, ruta + "#instituto-" + codigo))
        notas = "".join(f'<p class="event-note">{escape(nota)}</p>'
                        for nota in [ficha.get("nota"), *ficha.get("plazos", [])] if nota)
        if cierre := ficha.get("inscripcion", {}).get("fin"):
            notas = f'<p class="event-note">Cierre de inscripción el {fecha_html(cierre)}.</p>' + notas
        tarjetas.append(f'''<li id="instituto-{codigo}" class="event institute-event">
                    <div class="event-date"><span class="event-period">{periodo}</span></div>
                    <div class="event-detail"><div><h3>{escape(nombre)}</h3>
                    <p class="event-process">{escape(ficha["proceso"])}</p>{notas}</div></div>
                    <div class="event-location">{escape(ficha["ubicacion"])}</div>
                    <div class="event-deadline">{fuente}</div>
                </li>''')
    total = len(registros)
    contenido = f'''        <header class="calendar-heading">
            <h1>{titulo}</h1>
            <p class="section-copy">Si el instituto solo anunció el mes del examen, el día figura por confirmar. En ingreso directo revisa el plazo de matrícula y los requisitos de tu carrera.</p>
            <p class="review-date">Consulta {total} institutos del <a href="{escape(padron["fuente"])}">padrón de ESCALE</a>, las convocatorias de SENCICO y la <a href="/senati/">guía de carreras e inscripciones de SENATI</a>. También puedes consultar el <a href="/#calendario">calendario de universidades</a>.</p>
        </header>
        <section id="calendar-institutes" aria-labelledby="institute-title">
            <h2 id="institute-title">Fechas y modalidades de admisión</h2>
            <div id="institute-controls" class="calendar-filters" hidden>
                <div class="calendar-search-wrap"><label class="sr-only" for="calendar-search">Instituto, ciudad o código</label>
                    <input type="search" id="calendar-search" placeholder="Busca por instituto, ciudad o código"></div>
                <label class="calendar-controls calendar-order">Orden
                    <select id="date-order"><option value="asc">Más próxima primero</option><option value="desc">Más lejana primero</option></select></label>
                <label class="calendar-controls calendar-order">Departamento
                    <select id="institute-region"><option value="">Todos</option></select></label>
                <label class="calendar-controls calendar-order">Formación
                    <select id="institute-kind"><option value="">Todas</option><option>Tecnológica</option>
                    <option>Pedagógica</option><option>Artística</option></select></label>
            </div>
            <p id="institute-status" class="calendar-count" role="status">{len(fichas)} fichas de admisión</p>
            <ul class="events" id="institute-events" role="list">{"".join(tarjetas)}</ul>
            <button type="button" class="calendar-controls institute-more" id="institute-more" hidden>Ver más institutos</button>
        </section>'''
    guardar_pagina(ruta, "noticias.template.html", {
        "HEADER": render_header(activa="institutos"), "TITULO_BUSQUEDA": titulo,
        "DESCRIPCION": descripcion, "CANONICAL": DOMINIO + ruta, "TIPO": "website",
        "OG_IMAGEN": f'    <meta property="og:image" content="{DOMINIO}/logos/og-cover.png">',
        "RECURSOS": '    <script src="/calendario-institutos.js" defer></script>',
        "ESTRUCTURADOS": datos_calendario(ruta, titulo, descripcion, enlaces),
        "CONTENIDO": contenido, "MIGAS": '<a href="/">Inicio</a> / <span aria-current="page">Institutos</span>',
    })


def generar_sitemap(rutas):
    mapa = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for ruta in rutas:
        pagina = RAIZ / ruta.strip("/") / "index.html"
        if not pagina.is_file():
            raise FileNotFoundError(f"Falta el HTML para la ruta pública {ruta}")
        url = ET.SubElement(mapa, "url")
        ET.SubElement(url, "loc").text = f"{DOMINIO}{ruta}"

    ET.indent(mapa, space="  ")
    with (RAIZ / "sitemap.xml").open("w", encoding="utf-8", newline="\n") as archivo:
        ET.ElementTree(mapa).write(archivo, encoding="unicode", xml_declaration=True)
    print(f"Sitemap generado con {len(rutas)} rutas editoriales.")


if __name__ == "__main__":
    generar_historiales()
    generar_puntajes()
    generar_institutos()
    rutas_guias = generar_fichas_universidades()
    generar_sitemap(RUTAS + generar_agendas() + rutas_guias + generar_simulacros() + generar_noticias())
