"""Prepara el calendario, los puntajes y las noticias de la portada."""

import json
import re
from html import escape
from pathlib import Path


RAIZ = Path(__file__).resolve().parents[1]


def _leer(nombre):
    return json.loads((RAIZ / "data" / f"{nombre}.json").read_text(encoding="utf-8"))


def _logo(ruta):
    ruta = ruta.lstrip("/")
    return f"/{ruta}" if (RAIZ / ruta).is_file() else ""


def _vigente(convocatoria, revision):
    fecha = convocatoria.get("fecha")
    if fecha:
        # Si solo se conoce el mes, conservarlo hasta que termine.
        return fecha >= revision[:len(fecha)]
    # Los institutos sin fecha de examen anuncian el año en el nombre del proceso.
    anios = re.findall(r"\b\d{4}\b", convocatoria.get("proceso", ""))
    return any(anio >= revision[:4] for anio in anios)


def _titulares(revision):
    vigentes = [
        noticia for noticia in _leer("noticias-admision")
        if noticia["publicado"] <= revision <= noticia["fecha_examen"]
    ]
    vigentes.sort(key=lambda noticia: noticia["publicado"], reverse=True)
    return "".join(
        f'<a class="headline" href="/noticias/{escape(noticia["slug"])}/">'
        f'<img src="/imagenes/noticias/{escape(noticia["imagen"])}-640.webp" alt="">'
        f'<span>{escape(noticia["titulo"])}</span></a>'
        for noticia in vigentes[:3]
    )


def datos_portada() -> tuple[dict, str]:
    calendario = _leer("cronogramas-verificados")
    revision = calendario["revision"]
    universidades = {u["id"]: u for u in _leer("padron-sunedu")["universidades"]}
    institutos = _leer("admision-institutos")
    padron = {i["codigo"]: i for i in _leer("institutos-publicos")["institutos"]}
    puntajes = _leer("puntajes-portada")

    eventos = []
    for evento in calendario["eventos"]:
        if evento["fecha"] < revision:
            continue
        uni = universidades[evento["institucion"]]
        eventos.append(dict(
            evento, name=uni["siglas"], full=uni["nombre"],
            city=evento.get("ubicacion", uni["sede"]), zone=uni["departamento"],
            publica=uni["tipo"] == "publica",
        ))
    eventos.sort(key=lambda evento: (evento["fecha"], evento["name"]))

    tecnicos = []
    for codigo, convocatoria in institutos["convocatorias"].items():
        if not _vigente(convocatoria, revision):
            continue
        centro = padron[codigo]
        lugar = dict.fromkeys((centro["distrito"], centro["provincia"], centro["departamento"]))
        tecnicos.append(dict(
            convocatoria, name=convocatoria["nombre"], full=centro["nombre"],
            city=convocatoria.get("ubicacion", ", ".join(lugar)), zone=centro["departamento"],
            institucion=codigo, formacion=centro["formacion"],
        ))
    senati = institutos["senati"]
    tecnicos.append(dict(
        senati, name=senati["nombre"], city=senati["ubicacion"], zone=senati["departamento"],
        institucion="senati", nota=" ".join(senati["plazos"]),
    ))
    tecnicos.sort(key=lambda centro: (not centro.get("fecha"), centro.get("fecha", "")))

    codigos = {fila["institucion"] for fila in eventos + puntajes}
    codigos.update(("uni", "unmsm", "pucp", "unalm"))
    logos = {codigo: _logo(f"logos/{codigo}.png") for codigo in sorted(codigos)}
    logos.update({
        codigo: _logo(ficha["logo"])
        for codigo, ficha in institutos["convocatorias"].items() if ficha.get("logo")
    })
    carga = {
        "universities": eventos,
        "tech": tecnicos,
        "logos": logos,
        "ranges": puntajes,
        "revision": revision,
        "schools": [
            dict(s=u["siglas"], n=u["nombre"], d=u["departamento"], url=u["portal"])
            for u in universidades.values()
        ],
    }
    return carga, _titulares(revision)
