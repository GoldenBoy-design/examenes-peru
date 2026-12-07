"""
Genera la portada con las convocatorias cotejadas con fuentes oficiales.

Los scripts de búsqueda guardan sus hallazgos en universidades.json. Las fechas
públicas proceden de cronogramas-verificados.json y se incorporan tras revisar
el aviso de la institución y la modalidad que le corresponde.
"""

import json
from datetime import date, datetime, timedelta, timezone
from html import escape
from pathlib import Path
from unicodedata import combining, normalize
from urllib.parse import urlsplit

from componentes import (
    ADSENSE, ANALYTICS, FAVICONS_HTML, FONTS_HTML, GUIAS_DESTACADAS,
    HISTORIALES_PROPIOS, render_footer, render_header,
)

RAIZ = Path(__file__).resolve().parents[1]
MESES = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]


def ahora_lima():
    return datetime.now(timezone(timedelta(hours=-5)))


def cargar_padron() -> dict:
    return json.loads((RAIZ / "data/padron-sunedu.json").read_text(encoding="utf-8"))


def cargar_historial() -> dict:
    return json.loads((RAIZ / "data/historial-admision.json").read_text(encoding="utf-8"))


def cargar_simulacros() -> dict:
    return json.loads((RAIZ / "data/simulacros.json").read_text(encoding="utf-8"))


def cargar_noticias() -> list:
    return json.loads((RAIZ / "data/noticias-admision.json").read_text(encoding="utf-8"))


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
    else:
        plazo = "Consulta el plazo en la fuente"

    fuente = enlace_oficial(evento["fuente"], "Ver convocatoria oficial", siglas)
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
    abierta = apertura and cierre and apertura <= hoy and not vencida and not pasada
    estado_inscripcion = (
        "Inscripciones abiertas" if abierta else "Plazo vencido" if vencida else
        "Inscripción próxima" if apertura > hoy else ""
    )
    estado = f'<span class="event-state{" is-past" if pasada else ""}"{"" if estado_fecha else " hidden"}>{estado_fecha}</span>'
    registro = f'<p class="registration-state{" is-open" if abierta else ""}"{"" if estado_inscripcion else " hidden"}>{estado_inscripcion}</p>'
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


def ficha_directorio(institucion: dict, historial: dict, simulacros: set) -> str:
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
    return f"""
            <li class="{clase_item}" id="universidad-{institucion_id}" data-region="{region}">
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
        if "primera_jornada" in noticia:
            inicio = date.fromisoformat(noticia["primera_jornada"])
            dias = f"{inicio.day}–{examen.day}" if inicio.month == examen.month else f"{inicio.day} {MESES[inicio.month - 1][:3]} – {examen.day}"
        identificador = f'noticia-{noticia["slug"]}'
        oculto = " hidden" if posicion else ""
        foto = foto_noticia(noticia, "front-photo", "(max-width: 700px) 94vw, (max-width: 1240px) 92vw, 1144px", not posicion)
        miniatura = escape(imagen_noticia(noticia, miniatura=True))
        modalidad = escape(noticia["modalidad"])
        paneles.append(f"""                    <article class="front-slide" id="{identificador}" data-exam="{examen.isoformat()}" data-institucion="{codigo}"{oculto}>
                        {foto}
                        <div class="story-ticket">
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
                            <span class="edition-label"><b>{siglas}</b><time datetime="{examen.isoformat()}">{dias} {mes[:3]}.</time></span>
                        </a>
                    </li>""")
    return "\n".join(paneles), "\n".join(indice)


def formatear_fecha_tabla(fecha: date) -> str:
    return f"{fecha.day:02d} de {MESES[fecha.month - 1]}, {fecha.year}"


def formatear_inscripcion_tabla(inscripcion: dict, hoy_iso: str, hora_actual: str) -> str:
    inicio = inscripcion.get("inicio")
    fin = inscripcion.get("fin")
    apertura = inicio or inscripcion.get("abierta_al", "")
    hora_cierre = inscripcion.get("hora_cierre", "")

    if inicio and fin:
        di = date.fromisoformat(inicio)
        df = date.fromisoformat(fin)
        texto = f"{di.day:02d} {MESES[di.month - 1][:3]} - {df.day:02d} {MESES[df.month - 1][:3]}"
    elif fin:
        df = date.fromisoformat(fin)
        texto = f"Hasta {df.day:02d} {MESES[df.month - 1][:3]}"
    else:
        return "Ver portal oficial"

    vencida = bool(fin and (fin < hoy_iso or (fin == hoy_iso and hora_cierre and hora_cierre <= hora_actual)))
    abierta = bool(apertura and fin and apertura <= hoy_iso and not vencida)
    if abierta:
        return f'{escape(texto)}<br><span class="inscripcion-open">Abierta</span>'
    return escape(texto)


def fila_tabla_portada(evento: dict, institucion: dict, ahora: datetime) -> str:
    inst_id = institucion["id"]
    siglas = institucion["siglas"]
    nombre = institucion["nombre"]
    provincia = institucion["departamento"]
    proceso = evento["proceso"]
    fecha = date.fromisoformat(evento["fecha"])
    fecha_txt = formatear_fecha_tabla(fecha)
    inscripcion_html = formatear_inscripcion_tabla(
        evento.get("inscripcion", {}),
        ahora.date().isoformat(),
        ahora.strftime("%H:%M"),
    )

    logo_path = f"/logos/{inst_id}.png"
    if (RAIZ / logo_path.lstrip("/")).is_file():
        logo_inner = f'<img src="{escape(logo_path)}" alt="Logo {escape(siglas)}" width="34" height="34" loading="lazy" decoding="async">'
    else:
        logo_inner = escape(siglas)

    pagina_propia = HISTORIALES_PROPIOS.get(inst_id)
    if pagina_propia:
        enlace = escape(pagina_propia)
        texto_boton = "Ver fechas y requisitos"
        target = ""
    else:
        enlace = escape(evento["fuente"])
        texto_boton = "Más Info"
        target = ' target="_blank" rel="noopener"'

    return f"""<tr data-siglas="{escape(siglas)}">
    <td class="universidad"><span class="logo-box">{logo_inner}</span><span class="uni-name">{escape(nombre)} ({escape(siglas)})</span></td>
    <td class="provincia">{escape(provincia)}</td>
    <td><span class="modalidad">{escape(proceso)}</span></td>
    <td class="fecha" data-iso="{fecha.isoformat()}">{fecha_txt}</td>
    <td>{inscripcion_html}</td>
    <td><a href="{enlace}"{target} class="btn-info">{texto_boton}</a></td>
</tr>"""


def main(ahora=None):
    ahora = ahora or ahora_lima()
    hoy = ahora.date().isoformat()
    datos = json.loads((RAIZ / "data/cronogramas-verificados.json").read_text(encoding="utf-8"))
    registro = cargar_padron()
    instituciones = {item["id"]: item for item in registro["universidades"]}
    plantilla = (RAIZ / "templates/index.template.html").read_text(encoding="utf-8")

    def orden_institucion(institucion):
        return institucion["tipo"] != "publica", institucion["siglas"]

    eventos_vigentes = sorted(
        (ev for ev in datos["eventos"] if ev["fecha"] >= hoy),
        key=lambda evento: (evento["fecha"], orden_institucion(instituciones[evento["institucion"]])),
    )
    filas = [fila_tabla_portada(ev, instituciones[ev["institucion"]], ahora) for ev in eventos_vigentes]

    html = (
        plantilla
        .replace("{{ADSENSE}}", ADSENSE)
        .replace("{{ANALYTICS}}", ANALYTICS)
        .replace("{{FAVICONS}}", FAVICONS_HTML)
        .replace("{{FECHA_ACTUALIZACION}}", formatear_fecha_tabla(ahora.date()))
        .replace("{{TOTAL_FILAS}}", str(len(filas)))
        .replace("{{FILAS_UNIVERSIDADES}}", "\n".join(filas))
    )
    (RAIZ / "index.html").write_text(html, encoding="utf-8", newline="\n")
    print(f"Portada generada (formato tabla ganadora) con {len(filas)} exámenes próximos verificados.")


if __name__ == "__main__":
    main()
