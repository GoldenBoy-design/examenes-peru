"""
Genera la portada con las convocatorias cotejadas con fuentes oficiales.

Los scripts de búsqueda guardan sus hallazgos en universidades.json. Las fechas
públicas proceden de cronogramas-verificados.json y se incorporan tras revisar
el aviso de la institución y la modalidad que le corresponde.
"""

import json
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from html import escape
from pathlib import Path
from unicodedata import combining, normalize
from urllib.parse import urlsplit

from componentes import (
    ADSENSE, ANALYTICS, DOMINIO, FAVICONS_HTML, FONTS_HTML, GUIAS_DESTACADAS,
    HISTORIALES_PROPIOS, render_footer, render_header,
)

RAIZ = Path(__file__).resolve().parents[1]
MESES = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]


def ahora_lima():
    return datetime.now(timezone(timedelta(hours=-5)))


def cargar_calendario() -> dict:
    return json.loads((RAIZ / "data/cronogramas-verificados.json").read_text(encoding="utf-8"))


def agendas_mensuales(eventos: list) -> dict:
    """Conservar el archivo desde la primera agenda y evitar páginas de una sola universidad."""
    grupos = defaultdict(list)
    for evento in sorted(eventos, key=lambda e: e["fecha"]):
        mes = evento["fecha"][:7]
        if mes >= "2026-12":
            grupos[mes].append(evento)
    return {
        mes: grupo for mes, grupo in grupos.items()
        if len({e["institucion"] for e in grupo}) >= 2
    }


def nombre_mes(mes: str) -> str:
    anio, numero = mes.split("-")
    return f"{MESES[int(numero) - 1]} {anio}"


def ruta_mes(mes: str) -> str:
    return f'/calendario/{nombre_mes(mes).replace(" ", "-")}/'


def datos_calendario(ruta: str, titulo: str, descripcion: str, enlaces: list) -> str:
    """Las listas del marcado reproducen los enlaces visibles a meses o días."""
    sitio = {"@type": "WebSite", "@id": DOMINIO + "/#sitio", "url": DOMINIO + "/",
             "name": "Exámenes Perú", "inLanguage": "es-PE"}
    pagina = {
        "@type": "CollectionPage", "url": DOMINIO + ruta, "name": titulo,
        "description": descripcion, "inLanguage": "es-PE", "isPartOf": {"@id": sitio["@id"]},
    }
    if enlaces:
        pagina["mainEntity"] = {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": i, "name": nombre, "url": DOMINIO + destino}
            for i, (nombre, destino) in enumerate(enlaces, 1)
        ]}
    if ruta != "/":
        pagina["breadcrumb"] = {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Inicio", "item": DOMINIO + "/"},
            {"@type": "ListItem", "position": 2, "name": titulo, "item": DOMINIO + ruta},
        ]}
    grafo = {"@context": "https://schema.org", "@graph": [sitio, pagina]}
    contenido = json.dumps(grafo, ensure_ascii=False).replace("<", "\\u003c")
    return f'    <script type="application/ld+json">{contenido}</script>'


def resumen_fechas(eventos: list, instituciones: dict) -> str:
    # El HTML sin JavaScript solo menciona fechas absolutas para que no caduque «hoy».
    if not eventos:
        return "No hay nuevas fechas registradas. Revisa los portales del directorio de universidades."
    dias = list(dict.fromkeys(e["fecha"] for e in eventos))[:2]
    lineas = []
    for dia in dias:
        siglas = dict.fromkeys(instituciones[e["institucion"]]["siglas"] for e in eventos if e["fecha"] == dia)
        lineas.append(f'<strong>{fecha_html(dia)}</strong> · {escape(", ".join(siglas))}')
    return "<br>".join(lineas)


def cargar_padron() -> dict:
    return json.loads((RAIZ / "data/padron-sunedu.json").read_text(encoding="utf-8"))


def cargar_historial() -> dict:
    return json.loads((RAIZ / "data/historial-admision.json").read_text(encoding="utf-8"))


def cargar_simulacros() -> dict:
    return json.loads((RAIZ / "data/simulacros.json").read_text(encoding="utf-8"))


def cargar_noticias() -> list:
    return json.loads((RAIZ / "data/noticias-admision.json").read_text(encoding="utf-8"))


def cargar_puntajes() -> dict:
    fichas = json.loads((RAIZ / "data/puntajes-portada.json").read_text(encoding="utf-8"))
    return {ficha["institucion"]: ficha for ficha in fichas}


def ruta_noticia(noticia: dict) -> str:
    return f'/noticias/{noticia["slug"]}/'


def imagen_noticia(noticia: dict, miniatura: bool = False) -> str:
    sufijo = "-640" if miniatura else ""
    ruta = f'/imagenes/noticias/{noticia["imagen"]}{sufijo}.webp'
    if not (RAIZ / ruta.lstrip("/")).is_file():
        raise FileNotFoundError(f"Falta la imagen de {noticia['slug']}: {ruta}")
    return ruta


def foto_noticia(noticia: dict, clase: str, tamanos: str, prioritaria: bool = False) -> str:
    amplia, pequena = (escape(imagen_noticia(noticia, miniatura)) for miniatura in (False, True))
    carga = 'fetchpriority="high"' if prioritaria else 'loading="lazy"'
    return (
        f'<img class="{clase}" src="{amplia}" srcset="{pequena} 640w, {amplia} 1440w" '
        f'sizes="{tamanos}" alt="" width="1440" height="960" {carga} decoding="async">'
    )


def ruta_historial(institucion_id: str, historial: dict) -> str:
    return HISTORIALES_PROPIOS.get(institucion_id, f"/historial/#{institucion_id}" if institucion_id in historial else "")


def fecha_html(valor: str) -> str:
    fecha = date.fromisoformat(valor)
    texto = f"{fecha.day} de {MESES[fecha.month - 1]} de {fecha.year}"
    return f'<time datetime="{fecha.isoformat()}">{texto}</time>'


def fecha_calendario_html(fecha: date) -> str:
    mes = MESES[fecha.month - 1]
    return (
        f'<time datetime="{fecha.isoformat()}">'
        f'<span class="event-day">{fecha.day}</span> '
        f'<span class="event-month">{mes} {fecha.year}</span></time>'
    )


def logo_html(institucion: dict) -> str:
    logo = f'/logos/{institucion["id"]}.png'
    if (RAIZ / logo.lstrip("/")).is_file():
        return (
            '<span class="institution-logo">'
            f'<img src="{escape(logo)}" alt="" width="52" height="52" loading="lazy" decoding="async">'
            '</span>'
        )
    return f'<span class="institution-logo logo-text" aria-hidden="true">{escape(institucion["siglas"])}</span>'


def enlace_oficial(url: str, texto: str, contexto: str) -> str:
    destino = urlsplit(url)
    if destino.scheme != "https" or not destino.hostname:
        raise ValueError(f"Se requiere un enlace HTTPS institucional: {url}")
    etiqueta = escape(f"{texto} de {contexto}")
    return f'<a class="official-link" href="{escape(url)}" aria-label="{etiqueta}">{escape(texto)}</a>'


def guias_destacadas_html() -> str:
    tarjetas = []
    for guia in GUIAS_DESTACADAS:
        tarjetas.append(f"""                    <a class="guide-card" href="{escape(guia['ruta'])}">
                        <div class="guide-card-top">
                            <span class="guide-card-logo"><img src="/logos/{escape(guia['id'])}.png" alt="" width="44" height="44" loading="lazy" decoding="async"></span>
                            <div>
                                <span class="guide-card-siglas">{escape(guia['siglas'])}</span>
                                <span class="guide-card-city">{escape(guia['ciudad'])}</span>
                            </div>
                        </div>
                        <p class="guide-card-desc">{escape(guia['resumen'])}</p>
                        <span class="guide-card-cta">Ver guía completa <span aria-hidden="true">→</span></span>
                    </a>""")
    return "\n".join(tarjetas)


def ficha_evento(evento: dict, instituciones: dict, historial: dict, ahora: datetime) -> str:
    institucion = instituciones[evento["institucion"]]
    siglas = institucion["siglas"]
    proceso = escape(evento["proceso"])
    ubicacion = escape(evento.get("ubicacion", institucion["sede"]))
    archivo = ruta_historial(institucion["id"], historial)
    titulo = f'<a href="{archivo}">{escape(siglas)}</a>' if archivo else escape(siglas)
    inscripcion = evento.get("inscripcion", {})
    inicio = inscripcion.get("inicio")
    fin = inscripcion.get("fin")
    # "abierta_al" documenta una inscripción activa sin inventar su fecha de inicio.
    apertura = inicio or inscripcion.get("abierta_al", "")

    if inicio and fin:
        if date.fromisoformat(inicio) > date.fromisoformat(fin):
            raise ValueError(f"Fechas de inscripción invertidas: {proceso}")
        plazo = f"Del {fecha_html(inicio)} al {fecha_html(fin)}"
    elif fin:
        plazo = f"Hasta el {fecha_html(fin)}"
    elif inscripcion.get("abierta_al"):
        plazo = f'Abierta al {fecha_html(inscripcion["abierta_al"])}. Cierre por confirmar.'
    else:
        plazo = "Consulta el plazo en la fuente"

    etiqueta_fuente = evento.get("etiqueta_fuente", "Ver convocatoria oficial")
    if urlsplit(evento["fuente"]).hostname in {"es.scribd.com", "diarioahora.pe"}:
        etiqueta_fuente = "Ver fuente publicada"
    fuente = enlace_oficial(evento["fuente"], etiqueta_fuente, siglas)
    if evento.get("cronograma"):
        fuente += "\n                    " + enlace_oficial(evento["cronograma"], "Ver plazos de inscripción", siglas)
    if evento.get("resultados"):
        fuente += "\n                    " + enlace_oficial(evento["resultados"], "Ver resultados de esta jornada", siglas)
    fecha = date.fromisoformat(evento["fecha"])
    cierre = date.fromisoformat(fin).isoformat() if fin else ""
    hora_cierre = escape(inscripcion.get("hora_cierre", ""))
    nota = f'\n                    <p class="event-note">{escape(evento["nota"])}</p>' if evento.get("nota") else ""
    hoy = ahora.date().isoformat()
    pasada = fecha < ahora.date()
    estado_fecha = "Fecha pasada" if pasada else "Hoy" if fecha == ahora.date() else ""
    vencida = cierre and (cierre < hoy or (cierre == hoy and hora_cierre and hora_cierre <= ahora.strftime("%H:%M")))
    abierta = apertura and (cierre or inscripcion.get("abierta_al") == hoy) and apertura <= hoy and not vencida and not pasada
    estado_inscripcion = (
        "Inscripciones abiertas" if abierta else "Plazo vencido" if vencida else
        "Inscripción próxima" if apertura > hoy else ""
    )
    estado = f'<span data-nosnippet class="event-state{" is-past" if pasada else ""}"{"" if estado_fecha else " hidden"}>{estado_fecha}</span>'
    registro = f'<p class="registration-state{" is-open" if abierta else ""}"{"" if estado_inscripcion else " hidden"}><span data-nosnippet>{estado_inscripcion}</span></p>'
    return f"""
            <li class="event" data-fecha="{fecha.isoformat()}" data-tipo="{escape(institucion["tipo"])}"
                data-nombre="{escape(institucion["nombre"])}" data-region="{escape(institucion["departamento"])}"
                data-apertura="{escape(apertura)}" data-cierre="{cierre}" data-hora-cierre="{hora_cierre}">
                <div class="event-date">{fecha_calendario_html(fecha)}{estado}</div>
                <div class="event-detail">
                    {logo_html(institucion)}
                    <div>
                        <h3>{titulo}</h3>
                        <p class="event-process">{proceso}</p>{nota}
                    </div>
                </div>
                <div class="event-location">
                    <p class="deadline-label">Ubicación</p>
                    <p>{ubicacion}</p>
                </div>
                <div class="event-deadline">
                    <p class="deadline-label">Inscripción</p>
                    <p>{plazo}</p>
                    {registro}
                    {fuente}
                </div>
            </li>"""


def ficha_directorio(institucion: dict, historial: dict, simulacros: set, puntajes: dict) -> str:
    institucion_id = institucion["id"]
    siglas = escape(institucion["siglas"])
    nombre = escape(institucion["nombre"])
    sede = escape(institucion["sede"])
    region = escape(institucion["departamento"])
    tipo = "Nacional" if institucion["tipo"] == "publica" else "Privada"
    tiene_guia = institucion_id in HISTORIALES_PROPIOS
    archivo = ruta_historial(institucion_id, historial)
    enlace = escape(archivo or institucion["portal"])
    if tiene_guia:
        etiqueta = "Ver guía completa"
        clase_primaria = "directory-primary directory-primary--guide"
    elif archivo:
        etiqueta = "Historial de admisión"
        clase_primaria = "directory-primary"
    else:
        etiqueta = institucion["etiqueta"]
        clase_primaria = "directory-primary"

    insignia_guia = ' <span class="guide-pill">Guía detallada</span>' if tiene_guia else ""
    clase_item = "directory-item has-guide" if tiene_guia else "directory-item"
    portal = f'\n                    {enlace_oficial(institucion["portal"], institucion["etiqueta"], institucion["siglas"])}' if archivo else ""
    licencia = enlace_oficial(institucion["licencia"], "Licencia SUNEDU", institucion["siglas"])
    practica = ""
    if institucion_id in simulacros:
        practica = f'\n                    <a class="directory-primary" href="/simulacros/#institucion-{institucion_id}" aria-label="Simulacros de {siglas}">Simulacros</a>'
    if institucion_id in puntajes:
        practica += f'\n                    <a class="directory-primary" href="/puntajes/#{institucion_id}">Puntajes de {siglas}</a>'
    return f"""
            <li class="{clase_item}" id="universidad-{institucion_id}" data-region="{region}" data-siglas="{siglas}">
                <div class="directory-heading">
                    {logo_html(institucion)}
                    <div>
                        <p class="directory-code">{siglas} <span>{tipo}</span>{insignia_guia}</p>
                        <p class="directory-location">{sede}</p>
                    </div>
                </div>
                <h3 class="directory-name"><a href="{enlace}">{nombre}</a></h3>
                <div class="directory-actions">
                    <a class="{clase_primaria}" href="{enlace}" aria-label="{escape(etiqueta)} de {siglas}">{escape(etiqueta)}</a>{portal}
                    {licencia}{practica}
                </div>
            </li>"""


def portada_noticias(noticias: list, instituciones: dict) -> tuple[str, str]:
    paneles, indice = [], []
    for posicion, noticia in enumerate(noticias):
        codigo = noticia["institucion"]
        institucion = instituciones[codigo]
        siglas = escape(institucion["siglas"])
        titulo = escape(noticia["titulo"])
        ruta = escape(ruta_noticia(noticia))
        examen = date.fromisoformat(noticia["fecha_examen"])
        mes = MESES[examen.month - 1]
        dias = str(examen.day)
        if noticia.get("jornadas"):
            jornadas = [date.fromisoformat(dia) for dia in noticia["jornadas"]]
            mismo_mes = all(dia.month == examen.month for dia in jornadas)
            partes = [str(dia.day) if mismo_mes else f"{dia.day} {MESES[dia.month - 1][:3]}." for dia in jornadas]
            dias = ", ".join(partes[:-1]) + " y " + partes[-1]
            if not mismo_mes:
                mes = ""
        elif "primera_jornada" in noticia:
            inicio = date.fromisoformat(noticia["primera_jornada"])
            dias = f"{inicio.day}–{examen.day}" if inicio.month == examen.month else f"{inicio.day} {MESES[inicio.month - 1][:3]} – {examen.day}"
        identificador = f'noticia-{noticia["slug"]}'
        oculto = " hidden" if posicion else ""
        foto = foto_noticia(noticia, "front-photo", "(max-width: 700px) 94vw, (max-width: 1240px) 92vw, 1144px")
        miniatura = escape(imagen_noticia(noticia, miniatura=True))
        modalidad = escape(noticia["modalidad"])
        clase_fecha = " story-ticket--multiple" if len(dias) > 5 else ""
        fecha_corta = f"{dias} {mes[:3]}." if mes else dias
        paneles.append(f"""                    <article class="front-slide" id="{identificador}" data-exam="{examen.isoformat()}" data-institucion="{codigo}"{oculto}>
                        {foto}
                        <div class="story-ticket{clase_fecha}">
                            <span>Examen</span>
                            <time datetime="{examen.isoformat()}"><strong>{dias}</strong><span>{mes} {examen.year}</span></time>
                        </div>
                        <div class="front-story">
                            <div class="front-story-meta">
                                {logo_html(institucion)}
                                <div><p>{siglas} · {escape(noticia["lugar"])}</p><p>{modalidad}</p></div>
                            </div>
                            <h3><a href="{ruta}">{titulo}</a></h3>
                            <p class="story-summary">{escape(noticia["resumen"])}</p>
                            <a class="story-link" href="{ruta}" aria-label="Leer noticia de {siglas}"><span>Leer noticia</span><span aria-hidden="true">→</span></a>
                        </div>
                    </article>""")
        indice.append(f"""                    <li>
                        <a class="edition-link" href="{ruta}" data-story-select="{identificador}">
                            <img src="{miniatura}" alt="" width="640" height="427" loading="lazy" decoding="async">
                            <span class="edition-label"><b>{siglas}</b><time datetime="{examen.isoformat()}">{fecha_corta}</time></span>
                        </a>
                    </li>""")
    return "\n".join(paneles), "\n".join(indice)


def mostrar_puntaje(valor: str) -> str:
    decimal = Decimal(valor)
    return f"{decimal:.3f}".rstrip("0").rstrip(".").replace(".", ",")


def portada_puntajes(instituciones: dict, fichas: dict) -> str:
    paneles = []
    for posicion, ficha in enumerate(fichas.values()):
        institucion = instituciones[ficha["institucion"]]
        nombre = escape(ficha["nombre"])
        proceso = escape(ficha["proceso"])
        oculto = " hidden" if posicion else ""
        filas = "\n".join(
            f'                                    <tr><th scope="row">{escape(carrera["nombre"])}</th>'
            f'<td>{mostrar_puntaje(carrera["maximo"])}</td><td>{mostrar_puntaje(carrera["minimo"])}</td></tr>'
            for carrera in ficha["carreras"]
        )
        fuente = enlace_oficial(ficha["fuente"], "Ver resultados oficiales", ficha["nombre"])
        paneles.append(f"""                        <article class="score-slide"{oculto}>
                            <header class="score-university">
                                {logo_html(institucion)}
                                <div><h3>{nombre}</h3><p>{proceso}</p></div>
                            </header>
                            <table class="score-table">
                                <caption class="sr-only">Puntajes históricos de ingreso en {nombre}</caption>
                                <thead><tr><th scope="col">Carrera</th><th scope="col">Máx.</th><th scope="col">Mín.</th></tr></thead>
                                <tbody>
{filas}
                                </tbody>
                            </table>
                            <footer class="score-source">
                                <a href="/puntajes/#{institucion['id']}">Puntajes por carrera de {escape(institucion['siglas'])}</a>
                                {fuente}
                            </footer>
                        </article>""")
    return "\n".join(paneles)


def main(ahora=None):
    ahora = ahora or ahora_lima()
    hoy = ahora.date().isoformat()
    datos = cargar_calendario()
    puntajes = cargar_puntajes()
    registro = cargar_padron()
    instituciones = {item["id"]: item for item in registro["universidades"]}
    historial = cargar_historial()
    simulacros = {simulacro.get("institucion", codigo) for codigo, simulacro in cargar_simulacros().items()}
    plantilla = (RAIZ / "templates/index.template.html").read_text(encoding="utf-8")

    def orden_institucion(institucion):
        return institucion["tipo"] != "publica", institucion["siglas"]

    eventos = sorted(datos["eventos"], key=lambda evento: (evento["fecha"], orden_institucion(instituciones[evento["institucion"]])))
    futuros = [evento for evento in eventos if evento["fecha"] >= hoy]
    anios = sorted({evento["fecha"][:4] for evento in futuros})
    periodo = "–".join(anios if len(anios) <= 2 else [anios[0], anios[-1]])
    titulo = "Próximos exámenes de admisión en Perú | Fechas" + (f" {periodo}" if periodo else "")
    descripcion = (
        "¿Qué examen de admisión hay hoy? Consulta el calendario de universidades nacionales y la PUCP. "
        "Compara fechas, sedes y plazos de inscripción en Perú."
    )
    agendas = agendas_mensuales(eventos)
    meses_visibles = [mes for mes in agendas if mes >= hoy[:7]] or list(agendas)[-3:]
    meses = [(nombre_mes(m).capitalize(), ruta_mes(m)) for m in meses_visibles]
    enlaces_meses = "".join(f'<a href="{ruta}">{nombre}</a>' for nombre, ruta in meses)
    directorio = sorted(
        instituciones.values(),
        key=lambda u: (u["id"] != "unmsm", u["id"] not in HISTORIALES_PROPIOS, orden_institucion(u)),
    )
    regiones = sorted(
        {u["departamento"] for u in directorio},
        key=lambda region: "".join(letra for letra in normalize("NFD", region) if not combining(letra)),
    )
    opciones = "\n".join(f'                            <option value="{escape(region)}">{escape(region)}</option>' for region in regiones)
    nacionales = sum(u["tipo"] == "publica" for u in directorio)
    vigentes = sorted(
        (noticia for noticia in cargar_noticias() if noticia["fecha_examen"] >= hoy),
        key=lambda noticia: (-date.fromisoformat(noticia["publicado"]).toordinal(), noticia["fecha_examen"]),
    )
    noticias, indice_noticias = portada_noticias(vigentes, instituciones)
    proximos, archivo = [], []
    for evento in eventos:
        destino = proximos if evento["fecha"] >= hoy else archivo
        destino.append(ficha_evento(evento, instituciones, historial, ahora))

    html = (
        plantilla
        .replace("{{TITULO_BUSQUEDA}}", escape(titulo))
        .replace("{{DESCRIPCION}}", escape(descripcion))
        .replace("{{ESTRUCTURADOS}}", datos_calendario("/", titulo, descripcion, meses))
        .replace("{{MESES}}", enlaces_meses)
        .replace("{{RESUMEN_FECHAS}}", resumen_fechas(futuros, instituciones))
        .replace("{{ADSENSE}}", ADSENSE)
        .replace("{{ANALYTICS}}", ANALYTICS)
        .replace("{{FAVICONS}}", FAVICONS_HTML)
        .replace("{{FONTS}}", FONTS_HTML)
        .replace("{{HEADER}}", render_header(activa="inicio", skip_target="#portada"))
        .replace("{{FOOTER}}", render_footer())
        .replace("{{GUIAS_UNIVERSIDADES}}", guias_destacadas_html())
        .replace("{{PROXIMOS_COUNT}}", str(len(proximos)))
        .replace("{{FECHA_REVISION}}", fecha_html(datos["revision"]))
        .replace("{{NOTICIAS}}", noticias)
        .replace("{{PUNTAJES}}", portada_puntajes(instituciones, puntajes))
        .replace("{{INDICE_NOTICIAS}}", indice_noticias)
        .replace("{{OCULTAR_PORTADA}}", "" if vigentes else " hidden")
        .replace("{{OCULTAR_SIN_NOTICIAS}}", " hidden" if vigentes else "")
        .replace("{{EVENTOS}}", "\n".join(proximos))
        .replace("{{EVENTOS_PASADOS}}", "\n".join(reversed(archivo)))
        .replace("{{OCULTAR_ARCHIVO}}", "" if archivo else " hidden")
        .replace("{{OCULTAR_SIN_EVENTOS}}", " hidden" if proximos else "")
        .replace("{{DIRECTORIO}}", "\n".join(ficha_directorio(entrada, historial, simulacros, puntajes) for entrada in directorio))
        .replace("{{REGIONES}}", opciones)
        .replace("{{NACIONALES}}", str(nacionales))
        .replace("{{TOTAL_DIRECTORIO}}", str(len(directorio)))
        .replace("{{FUENTE_SUNEDU}}", escape(registro["fuente"]))
    )
    (RAIZ / "index.html").write_text(html, encoding="utf-8", newline="\n")
    print(f"Portada generada con {len(eventos)} fechas cotejadas y {len(directorio)} portales de admisión.")


if __name__ == "__main__":
    main()
