"""Genera los historiales, simulacros, noticias y el sitemap público."""

import json
from collections import defaultdict
from datetime import date
from html import escape
from xml.etree import ElementTree as ET

from generar_html import (
    RAIZ, ahora_lima, cargar_historial, cargar_noticias, cargar_padron, cargar_simulacros,
    enlace_oficial, fecha_html, foto_noticia, imagen_noticia, logo_html, ruta_noticia,
)

DOMINIO = "https://examenesperu.netlify.app"
RUTA_DICIEMBRE = "/calendario/diciembre-2026/"
RUTAS = (
    "/",
    "/acerca-de/",
    RUTA_DICIEMBRE,
    "/guia-preparacion-examen-admision-peru/",
    "/historial/",
    "/practica-admision/",
    "/privacidad/",
    "/san-marcos/",
    "/uni/",
)


def guardar_pagina(ruta: str, plantilla: str, campos: dict):
    html = (RAIZ / "templates" / plantilla).read_text(encoding="utf-8")
    for nombre, valor in campos.items():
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
                            <p class="archive-source">{portal}</p>
                        </div>
                    </details>'''


def ficha_ciclo_marcos(ciclo: dict, primero: bool) -> str:
    jornadas = len(ciclo["jornadas"])
    total = f"{jornadas} jornadas" if jornadas > 1 else "1 jornada"
    abierto = " open" if primero else ""
    return f'''
                        <details class="archive-item" id="ciclo-{escape(ciclo["periodo"].lower())}"{abierto}>
                            <summary class="archive-summary">
                                <span class="archive-identity"><strong>Admisión {escape(ciclo["periodo"])}</strong></span>
                                <span class="archive-period-count">{total}</span>
                                <span class="archive-toggle" aria-hidden="true"></span>
                            </summary>
                            <div class="archive-panel">{contenido_ciclo(ciclo, "UNMSM")}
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


def generar_historiales():
    padron = cargar_padron()
    historial = cargar_historial()
    archivos = [
        (universidad, historial[universidad["id"]])
        for universidad in sorted(padron["universidades"], key=lambda u: u["siglas"])
        if universidad["id"] in historial and universidad["id"] != "unmsm"
    ]
    guardar_pagina("/historial/", "historial.template.html", {
        "ARCHIVOS": "\n".join(tarjeta_archivo(universidad, ciclos) for universidad, ciclos in archivos),
        "CANTIDAD_ARCHIVOS": len(archivos),
    })

    datos = json.loads((RAIZ / "data/puntajes-san-marcos.json").read_text(encoding="utf-8"))
    escuelas = datos["escuelas"]
    ejemplo = {escuela["escuela"]: escuela for escuela in escuelas}
    guardar_pagina("/san-marcos/", "san-marcos.template.html", {
        "CONVOCATORIAS": "\n".join(ficha_ciclo_marcos(ciclo, i == 0) for i, ciclo in enumerate(historial["unmsm"])),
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


def contenido_simulacro(simulacro: dict, siglas: str) -> str:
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
    return f'''
            <section aria-labelledby="instrucciones">
                <h2 id="instrucciones">{escape(simulacro["enfoque"])}</h2>
{instrucciones}
                <p>Marca una alternativa por pregunta. Al terminar, compara tus aciertos por bloque y abre las soluciones para repasar el procedimiento.</p>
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
                <p><a href="/simulacros/">Ver los simulacros de otras universidades</a></p>
            </section>'''


def generar_simulacros() -> tuple:
    instituciones = {item["id"]: item for item in cargar_padron()["universidades"]}
    rutas = ["/simulacros/"]
    tarjetas = {}
    simulacros = cargar_simulacros()
    for codigo, simulacro in sorted(simulacros.items(), key=lambda entrada: entrada[1].get("institucion", entrada[0])):
        institucion = instituciones[simulacro.get("institucion", codigo)]
        ruta = f"/simulacros/{codigo}/"
        rutas.append(ruta)
        titulo = simulacro.get("titulo", f'Simulacro de admisión {institucion["siglas"]}')
        enfoque = escape(simulacro["enfoque"])
        nombre = escape(institucion["nombre"])
        if simulacro.get("formato") == "cuadernillo":
            descripcion = f"{nombre} · Cuadernillo digitalizado con alternativas, corrección y soluciones explicadas."
        else:
            descripcion = f"{nombre} · Práctica original con corrección y soluciones explicadas."
        tipo = "Selección histórica" if simulacro.get("formato") == "cuadernillo" else "Práctica original"
        cantidad = sum(len(bloque["preguntas"]) for bloque in simulacro["bloques"])
        tarjeta = f'<li><strong><a href="{ruta}">{escape(titulo)}</a></strong><br>{tipo} · {cantidad} preguntas<br>{enfoque}</li>'
        tarjetas.setdefault(institucion["id"], []).append(tarjeta)
        guardar_pagina(ruta, "simulacros.template.html", {
            "TITULO": escape(titulo),
            "TITULO_BUSQUEDA": escape(titulo + " | Preguntas resueltas"),
            "CANONICAL": DOMINIO + ruta,
            "DESCRIPCION": descripcion,
            "SCRIPT": '    <script src="/practica-admision/practica.js" defer></script>',
            "MIGAS": f'<a href="/">Inicio</a> / <a href="/simulacros/">Simulacros</a> / {escape(institucion["siglas"])}',
            "CONTENIDO": contenido_simulacro(simulacro, institucion["siglas"]),
        })
    catalogo = "\n".join(
        f'            <section id="institucion-{codigo}"><h2>{escape(instituciones[codigo]["nombre"])}</h2>'
        f'<ul class="links">{"".join(fichas)}</ul></section>'
        for codigo, fichas in tarjetas.items()
    )
    guardar_pagina(rutas[0], "simulacros.template.html", {
        "TITULO": "Simulacros de admisión por universidad",
        "TITULO_BUSQUEDA": "Simulacros de admisión resueltos | UNI, San Marcos y más",
        "CANONICAL": DOMINIO + rutas[0],
        "DESCRIPCION": "Practica para la UNI, San Marcos, la UNAC y Cajamarca. Resuelve ejercicios de Exámenes Perú y revisa tus resultados por tema.",
        "SCRIPT": "",
        "MIGAS": '<a href="/">Inicio</a> / Simulacros',
        "CONTENIDO": catalogo,
    })
    return tuple(rutas)


def estado_noticia(noticia: dict, hoy: str) -> str:
    if noticia["fecha_examen"] < hoy:
        return "Convocatoria pasada"
    inscripcion = noticia.get("inscripcion")
    if not inscripcion:
        return "Examen programado"
    if inscripcion["fin"] < hoy:
        return "Inscripción cerrada"
    if inscripcion["inicio"] and inscripcion["inicio"] > hoy:
        return "Inscripción próxima"
    if inscripcion["fin"] == hoy:
        return "Último día de inscripción"
    return "Inscripción abierta"


def generar_noticias(hoy=None) -> tuple:
    hoy = hoy or ahora_lima().date().isoformat()
    ruta_indice = "/noticias/"
    titulo_indice = "Noticias de admisión universitaria"
    bajada_indice = "Fechas, modalidades y avisos de inscripción, con enlaces a las universidades que los publican."
    noticias = cargar_noticias()
    instituciones = {item["id"]: item for item in cargar_padron()["universidades"]}
    rutas, proximas, anteriores = [ruta_indice], [], []
    noticias.sort(key=lambda item: (item["fecha_examen"] < hoy, item.get("primera_jornada", item["fecha_examen"])))
    for noticia in noticias:
        institucion = instituciones[noticia["institucion"]]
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
        pasada = noticia["fecha_examen"] < hoy
        clase_estado = " is-archive" if pasada else ""
        marcado = {
            "@context": "https://schema.org", "@type": "NewsArticle",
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
        if noticia["fecha_examen"].startswith("2026-12-"):
            guia = f'                    <p><a href="{RUTA_DICIEMBRE}">Comparar los exámenes de diciembre de 2026</a></p>'
        relacionados = "\n".join(
            f"""                <li>
                    <a href="{escape(ruta_noticia(otra))}">
                        <img src="{escape(imagen_noticia(otra, miniatura=True))}" alt="" width="640" height="427" loading="lazy" decoding="async">
                        <span>{escape(otra["titulo"])}</span>
                    </a>
                </li>"""
            for otra in [otra for otra in noticias if otra["slug"] != noticia["slug"]][:2]
        )
        contenido = f"""        <article class="news-article">
          <div class="news-lead-grid">
            <header class="news-article-header">
                <div class="news-article-label">
                    {logo_html(institucion)}
                    <div><p>{siglas} · {lugar}</p><p>{modalidad}</p></div>
                    <p class="news-status{clase_estado}">{estado}</p>
                </div>
                <h1>{titulo}</h1>
                <p class="news-article-lead">{resumen}</p>
                <div class="news-byline">
                    <span class="brand-mark" aria-hidden="true">EP</span>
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
            "TITULO_BUSQUEDA": titulo_busqueda, "DESCRIPCION": descripcion, "CANONICAL": f"{DOMINIO}{ruta}",
            "TIPO": "article", "NAV_ACTIVA": "", "CONTENIDO": contenido,
            "ESTRUCTURADOS": f'    <script type="application/ld+json">{datos_articulo}</script>',
            "OG_IMAGEN": f'    <meta property="og:image" content="{DOMINIO}{escape(imagen_noticia(noticia))}">',
            "MIGAS": '<a href="/">Inicio</a> / <a href="/noticias/">Noticias</a>',
        })
        tarjetas = anteriores if pasada else proximas
        tarjetas.append(f"""            <article class="news-card">
                <img src="{escape(imagen_noticia(noticia, miniatura=True))}" alt="" width="640" height="427" loading="lazy" decoding="async">
                <div>
                    <p class="story-kicker">{siglas} · {lugar}</p>
                    <p class="news-status{clase_estado}">{estado}</p>
                    <h3><a href="{escape(ruta)}">{titulo}</a></h3>
                    <p class="news-card-date">Publicado el {publicado}</p>
                    <p class="story-summary">{resumen}</p>
                </div>
            </article>""")

    grupos = [
        f'<section class="news-edition"><h2>{titulo}</h2><div class="news-index">' + "\n".join(tarjetas) + "</div></section>"
        for titulo, tarjetas in (("Próximos exámenes", proximas), ("Archivo de convocatorias", anteriores))
        if tarjetas
    ]
    contenido_indice = f"""        <header class="news-index-hero">
            <h1>{titulo_indice}</h1>
            <p>{bajada_indice}</p>
        </header>
        {''.join(grupos)}"""
    guardar_pagina(ruta_indice, "noticias.template.html", {
        "TITULO_BUSQUEDA": titulo_indice + " | Exámenes Perú", "DESCRIPCION": bajada_indice, "CANONICAL": f"{DOMINIO}{ruta_indice}",
        "TIPO": "website", "NAV_ACTIVA": ' aria-current="page"', "CONTENIDO": contenido_indice,
        "OG_IMAGEN": "", "ESTRUCTURADOS": "",
        "MIGAS": '<a href="/">Inicio</a> / <span aria-current="page">Noticias</span>',
    })
    return tuple(rutas)


def generar_agenda_diciembre():
    calendario = json.loads((RAIZ / "data/cronogramas-verificados.json").read_text(encoding="utf-8"))
    universidades = {u["id"]: u for u in cargar_padron()["universidades"]}
    jornadas = defaultdict(list)
    for evento in calendario["eventos"]:
        if evento["fecha"].startswith("2026-12-"):
            jornadas[evento["fecha"]].append(evento)

    dias, saltos = [], []
    for dia, eventos in sorted(jornadas.items()):
        numero = date.fromisoformat(dia).day
        saltos.append(f'<a href="#dia-{numero}">{numero} dic.</a>')
        filas = []
        for evento in sorted(eventos, key=lambda e: universidades[e["institucion"]]["siglas"]):
            universidad = universidades[evento["institucion"]]
            cierre = evento.get("inscripcion", {}).get("fin")
            plazo = f"Cierre de inscripción el {fecha_html(cierre)}." if cierre else "Consulta el plazo de inscripción en la convocatoria."
            ubicacion = escape(evento.get("ubicacion", universidad["sede"]))
            fuente = enlace_oficial(evento["fuente"], "Convocatoria oficial", universidad["siglas"])
            filas.append(f"""                <li>{logo_html(universidad)}<div>
                    <h3>{escape(universidad["siglas"])} · {escape(universidad["nombre"])}</h3>
                    <p>{escape(evento["proceso"])}</p><p class="month-place">{ubicacion}</p>
                    <p>{plazo} {fuente}</p></div></li>""")
        lista = "\n".join(filas)
        dias.append(f"""            <section class="month-day" id="dia-{numero}">
                <h2><time datetime="{dia}">{numero} de diciembre</time></h2>
                <ul>
{lista}
                </ul>
            </section>""")

    listado = "\n".join(dias)
    notas = [n for n in cargar_noticias() if n["fecha_examen"].startswith("2026-12-")]
    lecturas = "".join(f'<li><a href="{ruta_noticia(n)}">{escape(n["titulo"])}</a></li>' for n in notas)
    titulo = "Exámenes de admisión en Perú en diciembre de 2026"
    descripcion = "Compara las fechas de la UNI, la UNAC, la UNSAAC y otras universidades. Revisa las modalidades, los plazos de inscripción y la convocatoria oficial por día."
    contenido = f"""        <header class="month-cover">
            <h1>{titulo}</h1><p>{descripcion}</p>
            <nav aria-label="Saltar al día del examen">{''.join(saltos)}</nav>
        </header>
        <div class="month-layout">
            <div>
{listado}
            </div>
            <aside class="month-advice">
                <h2>Antes de elegir la fecha</h2>
                <p>El 13 de diciembre coinciden el examen escolar de la UNI y la evaluación del Centro Pre y otras modalidades de la UNAC. Si piensas presentarte a ambos, comprueba la sede y la hora de ingreso antes de pagar.</p>
                <p>Para el examen general de la UNAC, el 20 de diciembre, el pago cierra el 16 y la inscripción el 17. Guarda ambos plazos.</p>
                <h2>Guías por universidad</h2><ul>{lecturas}</ul>
                <a href="/#calendario">Consultar otros meses</a>
            </aside>
        </div>"""
    guardar_pagina(RUTA_DICIEMBRE, "noticias.template.html", {
        "TITULO_BUSQUEDA": "Exámenes de admisión en diciembre 2026 | Perú",
        "DESCRIPCION": descripcion, "CANONICAL": DOMINIO + RUTA_DICIEMBRE,
        "TIPO": "website", "NAV_ACTIVA": "", "OG_IMAGEN": "", "ESTRUCTURADOS": "",
        "CONTENIDO": contenido, "MIGAS": '<a href="/">Inicio</a> / Calendario de diciembre',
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
    generar_agenda_diciembre()
    generar_sitemap(RUTAS + generar_simulacros() + generar_noticias())
