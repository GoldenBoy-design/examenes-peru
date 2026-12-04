"""Extrae sedes principales públicas activas de un ZIP del padrón ESCALE."""

import argparse
import json
import re
from pathlib import Path
from struct import unpack_from
from zipfile import ZipFile

PADRON = "https://escale.minedu.gob.pe/listadosrie/"
NIVELES = {
    b"T0": "Tecnológica", b"S0": "Tecnológica",
    b"K0": "Pedagógica", b"P0": "Pedagógica", b"M0": "Artística",
}
REGIONES = {"Ancash": "Áncash", "Apurimac": "Apurímac", "Huanuco": "Huánuco", "Junin": "Junín", "San Martin": "San Martín"}
SALIDA = Path(__file__).resolve().parents[1] / "data/institutos-publicos.json"


def importar(archivo):
    fecha = re.fullmatch(r"Padron_web_(\d{4})(\d{2})(\d{2})\.zip", archivo.name, re.IGNORECASE)
    if not fecha:
        raise ValueError("Usa el nombre original de ESCALE: Padron_web_AAAAMMDD.zip")

    institutos = {}
    with ZipFile(archivo) as zip_file, zip_file.open("Padron_web.dbf") as tabla:
        cantidad, cabecera, longitud = unpack_from("<IHH", tabla.read(32), 4)
        encabezados = tabla.read(cabecera - 32)
        campos = {}
        posicion = 1
        for i in range(0, len(encabezados) - 1, 32):
            nombre = encabezados[i:i + 11].split(b"\0", 1)[0].decode("ascii")
            fin = posicion + encabezados[i + 16]
            campos[nombre] = slice(posicion, fin)
            posicion = fin

        for _ in range(cantidad):
            fila = tabla.read(longitud)
            if len(fila) != longitud:
                raise ValueError("El padrón terminó antes del último registro")
            nivel = fila[campos["NIV_MOD"]]
            gestion = fila[campos["GESTION"]]
            if fila[:1] != b" " or nivel not in NIVELES or gestion not in (b"1", b"2"):
                continue
            if fila[campos["ESTADO"]] != b"1" or fila[campos["ANEXO"]] != b"0":
                continue

            def leer(nombre):
                return " ".join(fila[campos[nombre]].decode("cp850").split())

            codigo = leer("COD_MOD")
            departamento = leer("D_DPTO").title()
            entrada = {
                "codigo": codigo,
                "nombre": leer("CEN_EDU").title(),
                "formacion": NIVELES[nivel],
                "departamento": REGIONES.get(departamento, departamento),
                "provincia": leer("D_PROV").title(),
                "distrito": leer("D_DIST").title(),
                "gestion": "directa" if gestion == b"1" else "privada",
            }
            if codigo in institutos and institutos[codigo] != entrada:
                raise ValueError(f"Código modular repetido con valores distintos: {codigo}")
            institutos[codigo] = entrada

    if not institutos:
        raise ValueError("El padrón no contiene servicios de educación superior con los criterios esperados")
    registros = sorted(institutos.values(), key=lambda i: (i["departamento"], i["nombre"], i["codigo"]))
    return {"fuente": PADRON, "corte": "-".join(fecha.groups()), "institutos": registros}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archivo", type=Path)
    padron = importar(parser.parse_args().archivo)
    SALIDA.write_text(json.dumps(padron, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f'{len(padron["institutos"])} servicios principales de ESCALE importados.')
