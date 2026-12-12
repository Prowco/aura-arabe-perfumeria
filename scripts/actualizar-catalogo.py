#!/usr/bin/env python3
"""
Aura Árabe Perfumería — Extractor y Sincronizador Automático de Catálogo
========================================================================
Extrae el 100% del catálogo desde la tienda de referencia, mantiene los precios
regulares actualizados (SIN copiar ofertas ni descuentos de terceros), descarga
y optimiza las imágenes localmente en formato WebP, y genera un reporte de cambios.

Uso:
  python scripts/actualizar-catalogo.py                # Sincronización completa (100% catálogo)
  python scripts/actualizar-catalogo.py --limit 60     # Prueba rápida con límite de imágenes
  python scripts/actualizar-catalogo.py --sin-imagenes # Solo actualizar precios (muy rápido)
"""

import argparse
import concurrent.futures
import html as html_lib
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

try:
    from PIL import Image
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

BASE_URL = "https://essenzaperfumes.cr"
# Ajuste competitivo por rango de precio regular de referencia:
#   - Más de ₡20.000  -> rebaja de ₡3.000
#   - ₡20.000 o menos -> rebaja de ₡1.500
UMBRAL_PRECIO_CRC = 20000
DESCUENTO_ALTO_CRC = 3000
DESCUENTO_BAJO_CRC = 1500
PRECIO_MINIMO_CRC = 1000

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept-Language": "es-CR,es;q=0.9,en;q=0.8",
}

# Categorías a recorrer (se omite 'outlet' intencionalmente para NO copiar ofertas de terceros)
CATEGORIAS_FUENTE = [
    ("arabes", "Árabes"),
    ("perfumes-de-hombre", "Hombre"),
    ("perfumes-de-mujer", "Mujer"),
    ("unisex", "Unisex"),
    ("estuches", "Estuches"),
    ("perfumes-200ml", "200ml"),
]

# Casas perfumeras árabes conocidas para clasificación precisa
MARCAS_ARABES = {
    "afnan", "al haramain", "al wataniah", "amaran", "anfar", "arabiyat", "armaf",
    "asaala", "asdaaf", "barakkat", "bharara", "camara", "dumont", "emper",
    "fragrance world", "french avenue", "grandeur", "jannah", "khadlaj", "lattafa",
    "maison alhambra", "mast perfume", "milestone", "orientica", "paris corner",
    "pendora", "rasasi", "riiffs", "rue broca", "swiss arabian", "zakat", "zimaya",
    "al rehab", "ard al zaafaran", "nabeel", "ajmal", "ahmed al maghribi", "ibrahim al qurashi",
    "gissah", "khalis", "nusuk", "risala", "volare", "north stag", "rayhaan",
}

PROJECT_ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = PROJECT_ROOT / "public"
IMAGES_DIR = PUBLIC_DIR / "images" / "productos"
PRODUCTOS_JSON = PUBLIC_DIR / "productos.json"
OFERTAS_JSON = PUBLIC_DIR / "ofertas.json"
SYNC_STATUS_JSON = PUBLIC_DIR / "sync-status.json"


def fetch_url(url: str, ajax: bool = False, retries: int = 3, timeout: int = 20) -> bytes:
    headers = dict(HEADERS)
    if ajax:
        headers["X-Requested-With"] = "XMLHttpRequest"
        headers["Accept"] = "application/json, text/javascript, */*; q=0.01"
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except Exception as exc:
            last_err = exc
            if attempt < retries - 1:
                time.sleep(0.8 * (attempt + 1))
    raise last_err


def fetch_brands() -> list[str]:
    """Obtiene la lista oficial de marcas/casas perfumeras para clasificación exacta."""
    known_special = {
        "dolce-gabbana": "Dolce & Gabbana",
        "yves-saint-laurent": "Yves Saint Laurent",
        "jean-paul-gaultier": "Jean Paul Gaultier",
        "carolina-herrera": "Carolina Herrera",
        "al-haramain": "Al Haramain",
        "al-wataniah": "Al Wataniah",
        "maison-alhambra": "Maison Alhambra",
        "french-avenue": "French Avenue",
        "paris-corner": "Paris Corner",
        "fragrance-world": "Fragrance World",
        "swiss-arabian": "Swiss Arabian",
        "calvin-klein": "Calvin Klein",
        "paco-rabanne": "Paco Rabanne",
        "giorgio-armani": "Giorgio Armani",
        "tom-ford": "Tom Ford",
        "hugo-boss": "Hugo Boss",
        "ralph-lauren": "Ralph Lauren",
        "tommy-hilfiger": "Tommy Hilfiger",
        "victoria-s-secret": "Victoria's Secret",
        "bath-body-works": "Bath & Body Works",
        "viktor-rolf": "Viktor & Rolf",
        "abercrombie-fitch": "Abercrombie & Fitch",
        "agatha-ruiz-de-la-prada": "Agatha Ruiz de la Prada",
        "antonio-banderas": "Antonio Banderas",
        "ariana-grande": "Ariana Grande",
        "billie-eilish": "Billie Eilish",
        "britney-spears": "Britney Spears",
        "thierry-mugler": "Thierry Mugler",
        "tiziana-terenzi": "Tiziana Terenzi",
        "salvatore-ferragamo": "Salvatore Ferragamo",
        "perry-ellis": "Perry Ellis",
        "narciso-rodriguez": "Narciso Rodriguez",
        "mont-blanc": "Montblanc",
        "marc-jacobs": "Marc Jacobs",
        "michael-kors": "Michael Kors",
        "elizabeth-arden": "Elizabeth Arden",
        "christian-dior": "Dior",
        "dior": "Dior",
        "lattafa": "Lattafa",
        "afnan": "Afnan",
        "armaf": "Armaf",
        "rasasi": "Rasasi",
        "bharara": "Bharara",
        "orientica": "Orientica",
        "xerjoff": "Xerjoff",
        "creed": "Creed",
        "versace": "Versace",
        "chanel": "Chanel",
        "valentino": "Valentino",
        "prada": "Prada",
        "gucci": "Gucci",
        "givenchy": "Givenchy",
        "burberry": "Burberry",
        "bvlgari": "Bvlgari",
        "lacoste": "Lacoste",
        "moschino": "Moschino",
        "lancome": "Lancôme",
        "azzaro": "Azzaro",
        "khadlaj": "Khadlaj",
        "zimaya": "Zimaya",
        "dumont": "Dumont",
        "emper": "Emper",
        "riiffs": "Riiffs",
    }
    brands = list(dict.fromkeys(known_special.values()))
    seen = {b.lower() for b in brands}
    try:
        raw = fetch_url(f"{BASE_URL}/").decode("utf-8", errors="ignore")
        slugs = set(re.findall(r'marca\.php\?slug=([a-z0-9\-]+)', raw, re.IGNORECASE))
        for slug in slugs:
            if slug.lower() in known_special:
                name = known_special[slug.lower()]
            else:
                name = " ".join(w.capitalize() for w in slug.split("-") if w and not re.match(r"^[0-9a-f]{5}$", w))
            if name and len(name) >= 2 and name.lower() not in seen:
                seen.add(name.lower())
                brands.append(name)
        brands.sort(key=lambda b: len(b), reverse=True)
        return brands
    except Exception as exc:
        print(f"[AVISO] No se pudo obtener lista remota de marcas ({exc}). Usando lista base.")
        brands.sort(key=lambda b: len(b), reverse=True)
        return brands


def parse_price_colones(text: str) -> int:
    """Convierte '₡26000.00' o '₡ 26.000' a entero 26000."""
    if not text:
        return 0
    cleaned = re.sub(r"[^\d.,]", "", text)
    # Si termina en .00 o ,00 quitar decimales
    cleaned = re.sub(r"[.,]00$", "", cleaned)
    digits = re.sub(r"[^\d]", "", cleaned)
    return int(digits) if digits else 0


def parse_cards_from_html(chunk_html: str) -> list[dict]:
    """Extrae productos de las tarjetas <article class="product-card">."""
    cards = re.findall(
        r'<article[^>]*class="[^"]*product-card[^"]*"[^>]*>[\s\S]*?</article>',
        chunk_html,
    )
    results = []
    for card in cards:
        # ID y slug
        m_link = re.search(r'producto\.php\?id=(\d+)(?:&amp;|&)slug=([^"\'\s<>]+)', card)
        if not m_link:
            continue
        prod_id = int(m_link.group(1))
        slug = m_link.group(2).strip()

        # Nombre
        m_title = re.search(r'<h3[^>]*class="[^"]*product-card-title[^"]*"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)</a>', card)
        if not m_title:
            continue
        nombre = html_lib.unescape(re.sub(r"<[^>]+>", "", m_title.group(1))).strip()
        nombre = re.sub(r"\s+", " ", nombre)
        # Asegurar que nunca aparezca el nombre de la tienda de referencia
        nombre = re.sub(r"essenza\s*perfumes?", "", nombre, flags=re.IGNORECASE).strip()

        # Imagen principal
        img_url = ""
        m_img = re.search(r'<img[^>]+src="([^"]+)"', card)
        if m_img:
            img_url = html_lib.unescape(m_img.group(1)).strip()

        # Precios: REGLA DE NEGOCIO -> NO copiar ofertas ni descuentos de la tienda de referencia.
        # Si existe price-old (precio regular antes del descuento de ellos), usamos price-old.
        # Si NO existe price-old, usamos price-current (precio regular).
        m_price_block = re.search(r'<div[^>]*class="[^"]*product-card-price[^"]*"[^>]*>([\s\S]*?)</div>', card)
        precio_regular = 0
        if m_price_block:
            pb = m_price_block.group(1)
            m_old = re.search(r'class="[^"]*price-old[^"]*"[^>]*>([^<]+)<', pb)
            m_cur = re.search(r'class="[^"]*price-current[^"]*"[^>]*>([^<]+)<', pb)
            if m_old:
                precio_regular = parse_price_colones(m_old.group(1))
            elif m_cur:
                precio_regular = parse_price_colones(m_cur.group(1))
            else:
                precio_regular = parse_price_colones(re.sub(r"<[^>]+>", " ", pb))

        if precio_regular <= 0:
            continue

        # Aplicar rebaja competitiva escalonada sobre el precio regular
        descuento = DESCUENTO_ALTO_CRC if precio_regular > UMBRAL_PRECIO_CRC else DESCUENTO_BAJO_CRC
        precio_aura = max(PRECIO_MINIMO_CRC, precio_regular - descuento)

        results.append({
            "id": prod_id,
            "slug": slug,
            "nombre": nombre,
            "precio": precio_aura,
            "imagen_remota": img_url,
        })
    return results


def fetch_category_all(slug: str, label: str) -> list[dict]:
    """Recorre todas las páginas AJAX de una categoría hasta completar el 100%."""
    collected = []
    offset = 0
    seen_ids = set()
    page_count = 0

    while True:
        url = f"{BASE_URL}/categoria.php?slug={urllib.parse.quote(slug)}&ajax=1&offset={offset}"
        try:
            raw = fetch_url(url, ajax=True).decode("utf-8", errors="ignore")
            data = json.loads(raw)
        except Exception as exc:
            print(f"  [!] Error en {slug} offset={offset}: {exc}")
            break

        chunk_html = data.get("html", "")
        items = parse_cards_from_html(chunk_html)
        if not items:
            break

        new_in_page = 0
        for item in items:
            if item["id"] not in seen_ids:
                seen_ids.add(item["id"])
                collected.append(item)
                new_in_page += 1

        page_count += 1
        has_more = bool(data.get("has_more"))
        next_offset = data.get("next_offset")

        if not has_more or next_offset is None or int(next_offset) <= offset or new_in_page == 0:
            break
        offset = int(next_offset)

    print(f"  [OK] {label:12s} ({slug}): {len(collected)} productos en {page_count} lotes")
    return collected


def detect_brand(nombre: str, brands: list[str]) -> str:
    low = f" {nombre.lower()} "
    for b in brands:
        bl = b.lower()
        # Coincidencia al final o como palabra completa
        if re.search(rf'(?:^|[\s\-/]){re.escape(bl)}(?:$|[\s\-/])', low):
            return b
    # Fallback: última palabra capitalizada si parece marca
    parts = nombre.split()
    if len(parts) >= 2:
        last = parts[-1]
        if last.lower() not in {"edp", "edt", "parfum", "ml", "100ml", "200ml", "50ml", "hombre", "mujer", "unisex", "extrait", "cologne"}:
            return last
    return "Casa Perfumera"


def extract_presentation(nombre: str) -> tuple[str, str]:
    """Extrae tamaño (ej. 100ml) y concentración (ej. Eau de Parfum)."""
    m_ml = re.search(r'(\d+(?:\.\d+)?)\s*ml\b', nombre, re.IGNORECASE)
    tamano = f"{m_ml.group(1)} ml" if m_ml else "Estándar"

    low = nombre.lower()
    if "extrait" in low:
        conc = "Extrait de Parfum"
    elif re.search(r'\b(edp|eau de parfum)\b', low):
        conc = "Eau de Parfum (EDP)"
    elif re.search(r'\b(edt|eau de toilette)\b', low):
        conc = "Eau de Toilette (EDT)"
    elif re.search(r'\b(edc|cologne)\b', low):
        conc = "Eau de Cologne (EDC)"
    elif "parfum" in low or "perfum" in low:
        conc = "Parfum"
    elif "elixir" in low:
        conc = "Elixir"
    elif "estuche" in low or "set" in low:
        conc = "Estuche de Regalo"
    else:
        conc = "Fragancia Original"
    return tamano, conc


def build_description(nombre: str, marca: str, categorias: list[str], tamano: str, conc: str) -> str:
    estilo = "perfumería árabe de alta fijación y estela envolvente" if "Árabes" in categorias else "perfumería de diseñador 100% original"
    genero = "Unisex"
    if "Hombre" in categorias and "Mujer" not in categorias:
        genero = "para Hombre"
    elif "Mujer" in categorias and "Hombre" not in categorias:
        genero = "para Mujer"
    else:
        genero = "Unisex"
    return (
        f"{nombre} de {marca}. Presentación {tamano} en concentración {conc}. "
        f"Fragancia {genero} perteneciente a nuestra colección de {estilo}, "
        f"disponible en Aura Árabe Perfumería Costa Rica con entrega garantizada."
    )


def format_crc(amount: int) -> str:
    return "₡" + f"{amount:,}".replace(",", ".")


def download_and_optimize_image(prod: dict, force: bool = False) -> tuple[int, str, bool]:
    """Descarga y convierte la imagen del producto a WebP optimizado localmente."""
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    safe_slug = re.sub(r"[^a-z0-9\-]", "", prod["slug"].lower())[:60] or f"perfume-{prod['id']}"
    filename = f"{prod['id']}-{safe_slug}.webp"
    dest_path = IMAGES_DIR / filename
    rel_web_path = f"images/productos/{filename}"

    if dest_path.exists() and dest_path.stat().st_size > 1024 and not force:
        return prod["id"], rel_web_path, True

    img_url = prod.get("imagen_remota", "")
    if not img_url:
        return prod["id"], "", False

    try:
        raw_bytes = fetch_url(img_url, retries=2, timeout=15)
        if HAS_PIL:
            with Image.open(io.BytesIO(raw_bytes)) as im:
                # Mantener transparencia si existe, o convertir a RGB limpio
                if im.mode not in ("RGB", "RGBA"):
                    im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
                im.thumbnail((520, 520), Image.Resampling.LANCZOS)
                im.save(dest_path, format="WEBP", quality=80, method=4)
            return prod["id"], rel_web_path, True
        else:
            # Fallback sin Pillow: guardar original
            ext = os.path.splitext(urllib.parse.urlparse(img_url).path)[1] or ".jpg"
            alt_name = f"{prod['id']}-{safe_slug}{ext}"
            alt_path = IMAGES_DIR / alt_name
            alt_path.write_bytes(raw_bytes)
            return prod["id"], f"images/productos/{alt_name}", True
    except Exception:
        return prod["id"], "", False


def ensure_default_ofertas():
    """Crea ofertas.json inicial solo si no existe (NUNCA sobrescribe ofertas del admin)."""
    if not OFERTAS_JSON.exists():
        OFERTAS_JSON.parent.mkdir(parents=True, exist_ok=True)
        OFERTAS_JSON.write_text(
            json.dumps(
                {
                    "actualizado": datetime.now(timezone.utc).isoformat(),
                    "ofertas": {},
                },
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )


def main():
    parser = argparse.ArgumentParser(description="Sincronizar catálogo de Aura Árabe Perfumería")
    parser.add_argument("--limit", type=int, default=0, help="Limitar cantidad de imágenes nuevas a descargar (0 = todas)")
    parser.add_argument("--sin-imagenes", action="store_true", help="Solo sincronizar precios y datos sin descargar imágenes")
    parser.add_argument("--workers", type=int, default=12, help="Hilos paralelos para descarga de imágenes")
    parser.add_argument("--forzar-imagenes", action="store_true", help="Re-descargar todas las imágenes existentes")
    args = parser.parse_args()

    t0 = time.time()
    print("=" * 68)
    print("  AURA ÁRABE PERFUMERÍA — Sincronizador Automático de Catálogo")
    print("=" * 68)
    print(f"  Pillow (WebP): {'SI' if HAS_PIL else 'NO (instale Pillow para WebP)'}")
    print("  Regla de precios: Solo precios regulares (SIN copiar descuentos externos)")
    print("-" * 68)

    # 1. Cargar catálogo previo para detectar cambios de precio
    prev_by_id = {}
    if PRODUCTOS_JSON.exists():
        try:
            prev_data = json.loads(PRODUCTOS_JSON.read_text(encoding="utf-8"))
            for p in prev_data.get("productos", []):
                prev_by_id[int(p["id"])] = p
        except Exception:
            pass

    # 2. Obtener marcas
    print("[1/4] Obteniendo casas perfumeras...")
    brands = fetch_brands()
    print(f"  [OK] {len(brands)} marcas cargadas.")

    # 3. Extraer categorías en paralelo
    print("[2/4] Extrayendo catálogo completo por categorías...")
    merged: dict[int, dict] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        fut_map = {
            pool.submit(fetch_category_all, slug, label): (slug, label)
            for slug, label in CATEGORIAS_FUENTE
        }
        for fut in concurrent.futures.as_completed(fut_map):
            slug, label = fut_map[fut]
            items = fut.result()
            for item in items:
                pid = item["id"]
                if pid not in merged:
                    merged[pid] = {
                        **item,
                        "categorias_set": {label},
                    }
                else:
                    merged[pid]["categorias_set"].add(label)
                    # Conservar el precio regular más alto si difiere entre listados
                    if item["precio"] > merged[pid]["precio"]:
                        merged[pid]["precio"] = item["precio"]
                    if not merged[pid]["imagen_remota"] and item["imagen_remota"]:
                        merged[pid]["imagen_remota"] = item["imagen_remota"]

    print(f"  [TOTAL] {len(merged)} perfumes únicos encontrados.")

    # 4. Estructurar productos y detectar cambios
    print("[3/4] Estructurando base de datos y detectando cambios de precio...")
    productos_finales = []
    nuevos = []
    cambios_precio = []

    for pid, item in sorted(merged.items(), key=lambda kv: kv[1]["nombre"].lower()):
        cats = set(item["categorias_set"])
        marca = detect_brand(item["nombre"], brands)
        low_name = item["nombre"].lower()

        # Inferir género si faltó
        if "hombre" in low_name or " pour homme" in low_name or " men " in f" {low_name} ":
            cats.add("Hombre")
        if "mujer" in low_name or " pour femme" in low_name or " women " in f" {low_name} ":
            cats.add("Mujer")
        if "unisex" in low_name:
            cats.add("Unisex")

        # Clasificar Árabes vs Diseñador
        if marca.lower() in MARCAS_ARABES:
            cats.add("Árabes")
        if "Árabes" not in cats:
            cats.add("Diseñador")

        # Género principal
        if "Unisex" in cats:
            genero = "Unisex"
        elif "Hombre" in cats and "Mujer" not in cats:
            genero = "Hombre"
        elif "Mujer" in cats and "Hombre" not in cats:
            genero = "Mujer"
        else:
            genero = "Unisex"

        # Orden bonito de categorías
        orden = ["Árabes", "Diseñador", "Hombre", "Mujer", "Unisex", "Estuches", "200ml"]
        cats_list = [c for c in orden if c in cats]

        tamano, conc = extract_presentation(item["nombre"])
        descripcion = build_description(item["nombre"], marca, cats_list, tamano, conc)

        # Conservar imagen local previa si ya existe
        prev = prev_by_id.get(pid)
        img_local = prev.get("imagen", "") if prev else ""

        if prev is None:
            nuevos.append({"id": pid, "nombre": item["nombre"], "precio": item["precio"]})
        elif int(prev.get("precio", 0)) != item["precio"]:
            cambios_precio.append({
                "id": pid,
                "nombre": item["nombre"],
                "precio_anterior": int(prev.get("precio", 0)),
                "precio_nuevo": item["precio"],
            })

        productos_finales.append({
            "id": pid,
            "slug": item["slug"],
            "nombre": item["nombre"],
            "marca": marca,
            "categorias": cats_list,
            "genero": genero,
            "es_arabe": "Árabes" in cats_list,
            "presentacion": tamano,
            "concentracion": conc,
            "precio": item["precio"],
            "precio_formateado": format_crc(item["precio"]),
            "descripcion": descripcion,
            "imagen": img_local,
            "imagen_remota": item["imagen_remota"],
            "disponible": True,
        })

    # Detectar eliminados
    current_ids = {p["id"] for p in productos_finales}
    eliminados = [
        {"id": pid, "nombre": p["nombre"]}
        for pid, p in prev_by_id.items()
        if pid not in current_ids
    ]

    # 5. Descargar y optimizar imágenes localmente
    ok_imgs = 0
    fail_imgs = 0
    if not args.sin_imagenes:
        to_process = productos_finales
        if args.limit > 0:
            to_process = productos_finales[: args.limit]
        print(f"[4/4] Descargando y optimizando {len(to_process)} imágenes a WebP ({args.workers} hilos)...")
        by_id = {p["id"]: p for p in productos_finales}
        done_count = 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
            futs = [pool.submit(download_and_optimize_image, p, args.forzar_imagenes) for p in to_process]
            for fut in concurrent.futures.as_completed(futs):
                pid, rel_path, success = fut.result()
                done_count += 1
                if success and rel_path:
                    by_id[pid]["imagen"] = rel_path
                    ok_imgs += 1
                else:
                    fail_imgs += 1
                if done_count % 250 == 0 or done_count == len(to_process):
                    print(f"  ... {done_count}/{len(to_process)} procesadas (OK: {ok_imgs}, fallos: {fail_imgs})")
    else:
        print("[4/4] Modo --sin-imagenes: se omitió la descarga de imágenes.")

    # Limpiar campo imagen_remota del JSON público solo si ya tenemos imagen local?
    # Lo conservamos como fallback silencioso o solo usamos imagen local. Para cero hotlinking,
    # solo guardamos 'imagen' local cuando existe!
    productos_publicos = []
    for p in productos_finales:
        p_out = {k: v for k, v in p.items() if k != "imagen_remota"}
        if not p_out["imagen"]:
            p_out["imagen"] = "images/brand/logo.webp"
        productos_publicos.append(p_out)

    # Guardar productos.json y sync-status.json SOLO si hubo cambios reales
    # (evita commits/deploys innecesarios que consumen créditos en Netlify)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    ensure_default_ofertas()

    hubo_cambios = bool(nuevos or cambios_precio or eliminados or not PRODUCTOS_JSON.exists())
    now_iso = datetime.now(timezone.utc).isoformat()

    if hubo_cambios:
        payload = {
            "marca_tienda": "Aura Árabe Perfumería",
            "moneda": "CRC",
            "simbolo": "₡",
            "actualizado": now_iso,
            "total": len(productos_publicos),
            "productos": productos_publicos,
        }
        PRODUCTOS_JSON.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

        report = {
            "ultima_sincronizacion": now_iso,
            "duracion_segundos": round(time.time() - t0, 1),
            "total_productos": len(productos_publicos),
            "imagenes_locales_ok": ok_imgs,
            "imagenes_fallidas": fail_imgs,
            "nuevos": len(nuevos),
            "cambios_precio": len(cambios_precio),
            "eliminados": len(eliminados),
            "detalle_cambios_precio": cambios_precio[:50],
        }
        SYNC_STATUS_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        report = {
            "duracion_segundos": round(time.time() - t0, 1),
            "total_productos": len(productos_publicos),
            "nuevos": 0,
            "cambios_precio": 0,
            "eliminados": 0,
        }
        print("  [AHORRO] Sin cambios en precios ni productos: no se modifica JSON ni se dispara deploy.")

    print("-" * 68)
    print(f"  LISTO en {report['duracion_segundos']}s!")
    print(f"  Total productos : {report['total_productos']}")
    print(f"  Nuevos          : {report['nuevos']}")
    print(f"  Cambios precio  : {report['cambios_precio']}")
    print(f"  Eliminados      : {report['eliminados']}")
    print(f"  Imágenes WebP   : {ok_imgs} OK / {fail_imgs} fallos")
    print(f"  Guardado en     : {PRODUCTOS_JSON}")
    print("=" * 68)


if __name__ == "__main__":
    main()
