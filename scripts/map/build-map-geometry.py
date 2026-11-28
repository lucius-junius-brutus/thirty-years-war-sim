"""Build the campaign map's 1618 territory geometry from Natural Earth.

USAGE: python3 scripts/map/build-map-geometry.py <natural-earth-geojson-dir>

Natural Earth (public domain, https://www.naturalearthdata.com) has no early-modern
borders, so each 1618 territory is assembled from modern admin-1 units that roughly
trace it (Bohemia = the Bohemian kraje, the Lower Palatinate = southern
Rhineland-Pfalz + the Heidelberg corner of Baden, and so on), with a few hand clip
polygons where one modern state held several historical ones (Bavaria / Franconia /
Upper Palatinate; Mecklenburg / Pomerania). It is a stylised campaign map, not a
historical atlas: borders are deliberately approximate.

Needs: shapely. Inputs (from nvkelso/natural-earth-vector/geojson):
  ne_10m_admin_1_states_provinces.geojson, ne_10m_admin_0_countries.geojson,
  ne_10m_rivers_lake_centerlines.geojson, ne_10m_lakes.geojson
Writes data/map/geometry.json.
"""

import json
import math
import sys
from pathlib import Path

from shapely.geometry import Polygon, box, mapping, shape
from shapely.ops import unary_union

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
OUT = Path(__file__).resolve().parents[2] / "data" / "map" / "geometry.json"

# Frame (lon/lat) and output size.
LON0, LON1, LAT0, LAT1 = 2.6, 25.2, 44.9, 57.9
K = math.cos(math.radians(51.5))
WIDTH = 1000
SCALE = WIDTH / ((LON1 - LON0) * K)
HEIGHT = round((LAT1 - LAT0) * SCALE)
FRAME = box(LON0, LAT0, LON1, LAT1)


def proj(lon, lat):
    return ((lon - LON0) * K * SCALE, (LAT1 - lat) * SCALE)


def load(name):
    return json.load(open(SRC / name))["features"]


admin1 = load("ne_10m_admin_1_states_provinces.geojson")
admin0 = load("ne_10m_admin_0_countries.geojson")


def a1(code, pred=lambda p: True):
    geoms = [
        shape(f["geometry"]).buffer(0)
        for f in admin1
        if f["properties"]["adm0_a3"] == code and pred(f["properties"])
    ]
    assert geoms, f"no admin-1 units for {code}"
    return unary_union(geoms)


def names(*ns):
    s = set(ns)
    return lambda p: p["name"] in s


def not_names(*ns):
    s = set(ns)
    return lambda p: p["name"] not in s


def region_in(*rs):
    s = set(rs)
    return lambda p: p.get("region") in s


def a0(*codes):
    return unary_union(
        [shape(f["geometry"]).buffer(0) for f in admin0 if f["properties"]["ADM0_A3"] in codes]
    )


# Hand clip polygons (lon, lat) where one modern state held several 1618 territories.
UPPER_PALATINATE_CLIP = Polygon(
    [(11.25, 49.1), (12.0, 48.92), (13.9, 48.92), (13.9, 50.0), (12.25, 49.98), (11.55, 49.75), (11.3, 49.5)]
)
FRANCONIA_CLIP = Polygon(
    [(8.9, 49.05), (11.3, 49.05), (11.3, 49.5), (11.55, 49.75), (12.25, 49.98), (12.6, 50.7), (8.9, 50.7)]
)
HEIDELBERG_CLIP = Polygon([(7.8, 49.15), (9.35, 49.15), (9.35, 49.8), (7.8, 49.8)])
RHINE_NORTH = box(5.5, 49.95, 9.0, 51.0)
MECKLENBURG_CLIP = box(10.0, 53.0, 12.75, 55.0)

bayern = a1("DEU", names("Bayern"))
rlp = a1("DEU", names("Rheinland-Pfalz"))
bw = a1("DEU", names("Baden-Württemberg"))
mv = a1("DEU", names("Mecklenburg-Vorpommern"))

HUN_ROYAL = lambda p: p.get("region") in ("Western Transdanubia", "Northern Hungary") or p["name"] in (
    "Komárom-Esztergom", "Veszprém", "Tatabánya",
)
HUN_PARTIUM = lambda p: p["name"] in ("Szabolcs-Szatmár-Bereg", "Hajdú-Bihar", "Debrecen", "Nyíregyháza")
TRANSYLVANIA = (
    "Cluj", "Alba", "Sibiu", "Brasov", "Mures", "Harghita", "Covasna", "Bistrita-Nasaud", "Salaj",
    "Hunedoara", "Bihor", "Satu Mare", "Maramures", "Arad",
)
CRO_HABSBURG = (
    "Medimurska", "Varaždinska", "Krapinsko-Zagorska", "Grad Zagreb", "Zagrebacka", "Karlovacka",
    "Koprivničko-Križevačka", "Bjelovarsko-bilogorska", "Primorsko-Goranska", "Licko-Senjska",
)
MORAVIA = ("Jihomoravský", "Olomoucký", "Zlínský", "Moravskoslezský")

# id, display name, inside the Holy Roman Empire?, geometry
REGIONS = [
    ("bohemia", "Bohemia", True, a1("CZE", not_names(*MORAVIA))),
    ("moravia", "Moravia", True, a1("CZE", names(*MORAVIA))),
    ("silesia", "Silesia", True, a1("POL", names("Lower Silesian", "Opole", "Silesian"))),
    ("upper_austria", "Upper Austria", True, a1("AUT", names("Oberösterreich"))),
    ("lower_austria", "Lower Austria", True, a1("AUT", names("Niederösterreich", "Wien", "Burgenland"))),
    ("inner_austria", "Inner Austria", True, unary_union([a1("AUT", names("Steiermark", "Kärnten")), a0("SVN")])),
    ("tyrol", "Tyrol", True, unary_union([a1("AUT", names("Tirol", "Vorarlberg")), a1("ITA", region_in("Trentino-Alto Adige"))])),
    ("salzburg", "Salzburg", True, a1("AUT", names("Salzburg"))),
    ("bavaria", "Bavaria", True, bayern.difference(UPPER_PALATINATE_CLIP).difference(FRANCONIA_CLIP)),
    ("upper_palatinate", "Upper Palatinate", True, bayern.intersection(UPPER_PALATINATE_CLIP)),
    ("franconia", "Franconia", True, bayern.intersection(FRANCONIA_CLIP)),
    ("lower_palatinate", "Lower Palatinate", True, unary_union([rlp.difference(RHINE_NORTH), bw.intersection(HEIDELBERG_CLIP), a1("DEU", names("Saarland"))])),
    ("rhine_electorates", "Mainz & Trier", True, rlp.intersection(RHINE_NORTH)),
    ("cologne_westphalia", "Cologne & Westphalia", True, a1("DEU", names("Nordrhein-Westfalen"))),
    ("hesse", "Hesse", True, a1("DEU", names("Hessen"))),
    ("wurttemberg", "Württemberg & Swabia", True, bw.difference(HEIDELBERG_CLIP)),
    ("saxony", "Electoral Saxony", True, a1("DEU", names("Sachsen"))),
    ("thuringia", "Thuringia", True, a1("DEU", names("Thüringen"))),
    ("magdeburg", "Magdeburg & Anhalt", True, a1("DEU", names("Sachsen-Anhalt"))),
    ("brandenburg", "Brandenburg", True, unary_union([a1("DEU", names("Brandenburg", "Berlin")), a1("POL", names("Lubusz"))])),
    ("lower_saxony", "Lower Saxony", True, a1("DEU", names("Niedersachsen", "Bremen", "Hamburg"))),
    ("mecklenburg", "Mecklenburg", True, mv.intersection(MECKLENBURG_CLIP)),
    ("pomerania", "Pomerania", True, unary_union([mv.difference(MECKLENBURG_CLIP), a1("POL", names("West Pomeranian"))])),
    ("holstein", "Holstein", True, a1("DEU", names("Schleswig-Holstein"))),
    ("alsace", "Alsace", True, a1("FRA", names("Bas-Rhin", "Haute-Rhin"))),
    ("lorraine", "Lorraine", True, a1("FRA", names("Moselle", "Meurthe-et-Moselle", "Meuse", "Vosges"))),
    ("franche_comte", "Franche-Comté", True, a1("FRA", names("Doubs", "Jura", "Haute-Saône", "Territoire de Belfort"))),
    ("spanish_netherlands", "Spanish Netherlands", True, unary_union([a0("BEL", "LUX"), a1("FRA", names("Nord", "Pas-de-Calais"))])),
    ("dutch_republic", "Dutch Republic", False, a0("NLD")),
    ("denmark", "Denmark", False, unary_union([a0("DNK"), a1("SWE", names("Skåne", "Blekinge", "Halland", "Gotland"))])),
    ("sweden", "Sweden", False, a1("SWE", not_names("Skåne", "Blekinge", "Halland", "Gotland"))),
    ("ducal_prussia", "Ducal Prussia", False, unary_union([a1("POL", names("Warmian-Masurian")), a0("RUS")])),
    ("poland", "Poland-Lithuania", False, unary_union([a1("POL", not_names("Lower Silesian", "Opole", "Silesian", "Lubusz", "West Pomeranian", "Warmian-Masurian")), a0("LTU", "LVA", "BLR", "UKR")])),
    ("royal_hungary", "Royal Hungary", False, unary_union([a0("SVK"), a1("HUN", HUN_ROYAL), a1("HRV", names(*CRO_HABSBURG))])),
    ("transylvania", "Transylvania", False, unary_union([a1("ROU", names(*TRANSYLVANIA)), a1("HUN", HUN_PARTIUM)])),
    ("ottoman_hungary", "Ottoman Hungary", False, unary_union([
        a1("HUN", lambda p: not HUN_ROYAL(p) and not HUN_PARTIUM(p)),
        a1("HRV", not_names(*CRO_HABSBURG)), a1("ROU", not_names(*TRANSYLVANIA)),
        a0("SRB", "BIH", "MNE", "MDA", "BGR", "KOS"),
    ])),
    ("switzerland", "Swiss Confederation", False, unary_union([a0("CHE", "LIE"), a1("ITA", names("Sondrio"))])),
    ("milan", "Milan", False, a1("ITA", lambda p: p.get("region") == "Lombardia" and p["name"] not in ("Bergamo", "Brescia", "Mantova", "Sondrio"))),
    ("mantua", "Mantua", False, a1("ITA", names("Mantova"))),
    ("venice", "Venice", False, unary_union([a1("ITA", region_in("Veneto", "Friuli-Venezia Giulia")), a1("ITA", names("Bergamo", "Brescia"))])),
    ("italy", "Italian States", False, a1("ITA", region_in("Piemonte", "Valle d'Aosta", "Liguria", "Emilia-Romagna", "Toscana", "Marche"))),
    ("france", "France", False, a1("FRA", lambda p: p.get("region") in (
        "Hauts-de-France", "Grand Est", "Bourgogne-Franche-Comté", "Île-de-France", "Centre-Val de Loire",
        "Auvergne-Rhône-Alpes", "Normandie",
    ) and p["name"] not in ("Bas-Rhin", "Haute-Rhin", "Moselle", "Meurthe-et-Moselle", "Meuse", "Vosges",
                            "Doubs", "Jura", "Haute-Saône", "Territoire de Belfort", "Nord", "Pas-de-Calais"))),
]

# Simplification tolerance in degrees before projection (~1.5 km).
TOL = 0.012


def to_path(geom):
    geom = geom.intersection(FRAME).simplify(TOL, preserve_topology=True)
    polys = [geom] if geom.geom_type == "Polygon" else list(getattr(geom, "geoms", []))
    parts = []
    for poly in polys:
        if poly.geom_type != "Polygon" or poly.area < 0.004:
            continue
        for ring in [poly.exterior, *poly.interiors]:
            pts = [proj(x, y) for x, y in ring.coords]
            if len(pts) < 4:
                continue
            parts.append("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts[:-1]) + "Z")
    return "".join(parts)


def label_point(geom):
    g = geom.intersection(FRAME)
    if g.geom_type == "MultiPolygon":
        g = max(g.geoms, key=lambda p: p.area)
    # A point well inside the shape: the deepest point found by inward buffering.
    best = g.representative_point()
    for d in (0.6, 0.45, 0.3, 0.2, 0.1):
        inner = g.buffer(-d)
        if not inner.is_empty:
            best = inner.centroid if inner.contains(inner.centroid) else inner.representative_point()
            break
    x, y = proj(best.x, best.y)
    return [round(x, 1), round(y, 1)]


regions = []
for rid, name, hre, geom in REGIONS:
    regions.append({"id": rid, "name": name, "hre": hre, "d": to_path(geom), "label": label_point(geom)})

hre_outline = to_path(unary_union([g for _, _, h, g in REGIONS if h]).buffer(0.02).buffer(-0.02))

all_land = unary_union([shape(f["geometry"]).buffer(0) for f in admin0]).intersection(FRAME)
land = to_path(all_land)

RIVERS = {"Rhine": ("Rhine", "Rhein"), "Elbe": ("Elbe",), "Danube": ("Danube", "Donau"), "Oder": ("Oder",),
          "Vltava": ("Vltava",), "Main": ("Main",), "Weser": ("Weser",), "Vistula": ("Vistula",),
          "Morava": ("Morava",), "Inn": ("Inn",), "Maas": ("Maas",), "Po": ("Po",), "Mures": ("Mures",)}
rivers = []
for f in load("ne_10m_rivers_lake_centerlines.geojson"):
    nm = f["properties"].get("name")
    key = next((k for k, v in RIVERS.items() if nm in v), None)
    if not key:
        continue
    g = shape(f["geometry"]).intersection(FRAME).simplify(TOL)
    lines = [g] if g.geom_type == "LineString" else list(getattr(g, "geoms", []))
    for line in lines:
        if line.geom_type != "LineString" or line.length < 0.05:
            continue
        pts = [proj(x, y) for x, y in line.coords]
        rivers.append({"name": key, "d": "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts)})

lakes = to_path(unary_union([
    shape(f["geometry"]).buffer(0) for f in load("ne_10m_lakes.geojson")
    if shape(f["geometry"]).intersects(FRAME) and shape(f["geometry"]).area > 0.03
]))

CITIES = {
    "vienna": ("Vienna", 16.37, 48.21), "prague": ("Prague", 14.42, 50.08), "munich": ("Munich", 11.58, 48.14),
    "heidelberg": ("Heidelberg", 8.69, 49.40), "dresden": ("Dresden", 13.74, 51.05), "berlin": ("Berlin", 13.40, 52.52),
    "magdeburg": ("Magdeburg", 11.63, 52.13), "brussels": ("Brussels", 4.35, 50.85), "the_hague": ("The Hague", 4.30, 52.08),
    "copenhagen": ("Copenhagen", 12.57, 55.68), "regensburg": ("Regensburg", 12.10, 49.01), "frankfurt": ("Frankfurt", 8.68, 50.11),
    "lutzen": ("Lützen", 12.14, 51.26), "leipzig": ("Leipzig", 12.37, 51.34), "nordlingen": ("Nördlingen", 10.49, 48.85),
    "stralsund": ("Stralsund", 13.09, 54.31), "lubeck": ("Lübeck", 10.69, 53.87), "linz": ("Linz", 14.29, 48.31),
    "mainz": ("Mainz", 8.27, 50.0), "cologne": ("Cologne", 6.96, 50.94), "alba_iulia": ("Gyulafehérvár", 23.58, 46.07),
    "eger": ("Eger", 12.37, 50.08), "pilsen": ("Pilsen", 13.38, 49.75), "dessau": ("Dessau", 12.24, 51.84),
    "lutter": ("Lutter", 10.27, 51.98), "peenemunde": ("Peenemünde", 13.77, 54.14), "mantua": ("Mantua", 10.79, 45.16),
    "milan": ("Milan", 9.19, 45.46), "krakow": ("Kraków", 19.94, 50.06), "pressburg": ("Pressburg", 17.11, 48.15),
    "graz": ("Graz", 15.44, 47.07), "innsbruck": ("Innsbruck", 11.40, 47.27), "stuttgart": ("Stuttgart", 9.18, 48.78),
    "kassel": ("Kassel", 9.49, 51.31), "nuremberg": ("Nuremberg", 11.08, 49.45), "hamburg": ("Hamburg", 9.99, 53.55),
    "amsterdam": ("Amsterdam", 4.90, 52.37), "breslau": ("Breslau", 17.04, 51.11), "brunn": ("Brünn", 16.61, 49.20),
    "wolfenbuttel": ("Wolfenbüttel", 10.53, 52.16), "amberg": ("Amberg", 11.86, 49.44), "ulm": ("Ulm", 9.99, 48.40),
    "wurzburg": ("Würzburg", 9.93, 49.79), "konigsberg": ("Königsberg", 20.51, 54.71), "stettin": ("Stettin", 14.55, 53.43),
    "breda": ("Breda", 4.78, 51.59), "wimpfen": ("Wimpfen", 9.16, 49.23), "stadtlohn": ("Stadtlohn", 6.92, 51.99),
    "breisach": ("Breisach", 7.58, 48.03), "gustrow": ("Güstrow", 12.18, 53.79), "rakoczy": ("Kassa", 21.26, 48.72),
}
cities = []
for cid, (nm, lon, lat) in CITIES.items():
    x, y = proj(lon, lat)
    cities.append({"id": cid, "name": nm, "x": round(x, 1), "y": round(y, 1)})

out = {
    "_source": "Derived from Natural Earth (public domain) by scripts/map/build-map-geometry.py. Do not edit by hand.",
    "width": WIDTH,
    "height": HEIGHT,
    "regions": regions,
    "hre_outline": hre_outline,
    "land": land,
    "lakes": lakes,
    "rivers": rivers,
    "cities": cities,
}
OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB), {WIDTH}x{HEIGHT}, {len(regions)} regions, {len(rivers)} river lines")
