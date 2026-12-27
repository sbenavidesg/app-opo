"""Extrae de los PDF oficiales el programa y los dos cuestionarios de 2026.

Uso: python3 scripts/extraer_oficiales.py <carpeta con los PDF> <carpeta de salida>
Necesita pdftotext (poppler). Se detiene si algo no cuadra: nunca rellena huecos.
"""
import hashlib, json, pathlib, re, subprocess, sys

fuentes, salida = map(pathlib.Path, sys.argv[1:3])
NORMAS = "GACE_L_Normas_Especificas_2026.pdf"
EXAMENES = [
    ("2026-05", "Mayo de 2026", "Cuestionario GACE-L 1ej.pdf", "Plantilla respuestas GACE-L_DEFINITIVA.pdf"),
    ("2026-07", "Julio de 2026 (extraordinario)", "cuestionario_GACE-L_ext1ej_KPY9EHK646_154AB89SD658.pdf",
     "Plantilla respuestas GACE-L extra -DEFINITIVA.pdf"),
]
BLOQUES = {"I": 11, "II": 6, "III": 10, "IV": 13, "V": 10, "VI": 8}


def texto(nombre):
    return subprocess.run(["pdftotext", "-layout", str(fuentes / nombre), "-"], check=True, capture_output=True, text=True).stdout.replace("\f", "\n")


def limpio(s):
    return re.sub(r"\s+", " ", s).strip()


def programa():
    t = texto(NORMAS)
    t = t[t.index("4.   Programa."):]
    t = re.sub(r"\n +\d+\s*\n+ +SECRETARÍA DE ESTADO\n.*?\n.*?\n +Y DE LA FUNCIÓN PÚBLICA\n", "\n", t)
    t = re.sub(r"\n +66\s*$", "", t.rstrip())
    cortes = [(m.group(1), m.start(), m.end(), limpio(m.group(2))) for m in re.finditer(r"\n {10,}(I|II|III|IV|V|VI)\. +(\S.*)", t)]
    bloques, temas = [], []
    for i, (rom, _, fin, nombre) in enumerate(cortes):
        cuerpo = t[fin: cortes[i + 1][1] if i + 1 < len(cortes) else len(t)]
        partes = re.split(r"\n +(\d+)\. +", cuerpo)[1:]
        nums = [int(n) for n in partes[::2]]
        assert nums == list(range(1, BLOQUES[rom] + 1)), (rom, nums)
        bloques.append({"id": rom, "titulo": nombre})
        temas += [{"id": f"{rom}-{n:02d}", "bloque": rom, "numero": n, "titulo": limpio(p)} for n, p in zip(nums, partes[1::2])]
    assert [b["id"] for b in bloques] == list(BLOQUES) and len(temas) == 58
    return {"bloques": bloques, "temas": temas}


def plantilla(nombre):
    principal, reserva = texto(nombre).split("Preguntas de reserva")
    lee = lambda s: {int(n): (r if r != "ANULADA" else None) for n, r in re.findall(r"(\d+)\.\s+([abcd]|ANULADA)\b", s)}
    p, r = lee(principal), lee(reserva)
    assert sorted(p) == list(range(1, 101)) and sorted(r) == list(range(1, 6))
    return p, r


def preguntas(s, total):
    s = "\n".join(l for l in s.split("\n") if not re.search(r"GACE-L.*Página \d+ de", l))
    inicios, pos = [], 0
    for i in range(1, total + 1):
        m = re.compile(rf"^\s*{i}\.\s+(?=\S)", re.M).search(s, pos)
        assert m, f"no encuentro la pregunta {i}"
        inicios.append((m.start(), m.end()))
        pos = m.end()
    for i, (_, a) in enumerate(inicios):
        trozo = s[a: inicios[i + 1][0] if i + 1 < total else len(s)]
        partes = re.split(r"^\s*([a-d])\)\s+", trozo, flags=re.M)
        assert partes[1::2] == list("abcd"), (i + 1, partes[1::2])
        yield i + 1, limpio(partes[0]), [limpio(p) for p in partes[2::2]]


def examen(id_, titulo, cuestionario, plant):
    principal, reserva = texto(cuestionario).split("Preguntas de reserva")
    rp, rr = plantilla(plant)
    ps, orden, reservas = [], [], []
    for pref, cuerpo, total, resp, lista in (("", principal, 100, rp, orden), ("R", reserva, 5, rr, reservas)):
        for n, enun, ops in preguntas(cuerpo, total):
            pid = f"of-{id_}-{pref}{n:0{3 if not pref else 1}d}"
            lista.append(pid)
            ps.append({"id": pid, "enunciado": enun, "opciones": ops, "respuesta": resp[n]})
    return {"id": id_, "titulo": titulo, "orden": orden, "reservas": reservas,
            "anuladas": [p["id"] for p in ps if p["respuesta"] is None]}, ps


def escribe(ruta, datos):
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_text(json.dumps(datos, ensure_ascii=False, indent=1) + "\n")


escribe(salida / "temario.json", programa())
for e in EXAMENES:
    ex, ps = examen(*e)
    escribe(salida / "examenes" / f"{ex['id']}.json", ex)
    escribe(salida / "bruto" / f"{ex['id']}.json", ps)
    print(ex["titulo"], len(ex["orden"]), "+", len(ex["reservas"]), "anuladas:", ex["anuladas"])
escribe(salida / "fuentes.json", [{"archivo": p.name, "sha256": hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted(fuentes.glob("*.pdf"))])
