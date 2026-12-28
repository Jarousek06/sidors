"""Generuje SVG kresby webu: růži (skica, obrys, stínování, tóny), siluetu těla a ruku.
Použití: python src/kresby.py  -> vypíše JSON {rose, front, back, hand}. Potřebuje shapely a numpy."""
import json, math, random
import numpy as np
from shapely.geometry import Polygon, LineString, Point, MultiPoint, box
from shapely.ops import unary_union
from shapely.affinity import scale as sc, translate as tr

random.seed(7); rng = np.random.default_rng(7)
CX, CY, SQ = 320, 306, .95

def f(v): return f'{v:.1f}'.rstrip('0').rstrip('.')
def d(pts, close=False): return 'M' + 'L'.join(f(x) + ' ' + f(y) for x, y in pts) + ('Z' if close else '')
def lines(g):
    if g.is_empty: return []
    if g.geom_type == 'LineString': return [list(g.coords)]
    return [l for h in getattr(g, 'geoms', []) for l in lines(h)]
def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for h in getattr(g, 'geoms', []) for p in polys(h)]
def pol(a, r): return (CX + math.cos(a) * r, CY + math.sin(a) * r * SQ)

# ---------- růže ----------
class Petal:
    def __init__(s, a, R, hw, lip):
        s.a, s.R, s.hw = a, R, hw
        k = rng.uniform(-1, 1, 4)
        def r(t): return R * (1 - .07 * t * t - .42 * abs(t) ** 5 - .055 * math.exp(-((t - k[0] * .25) / .16) ** 2) + .018 * math.sin(5 * t + k[1] * 3))
        ts = np.linspace(-1, 1, max(26, int(R * hw / 3)))
        s.arc = [pol(a + t * hw, r(t)) for t in ts]
        s.poly = Polygon([(CX, CY)] + s.arc).buffer(0)
        l = [t for t in ts if -.78 + k[2] * .1 <= t <= .8 + k[3] * .1]
        s.lip = [pol(a + t * hw, r(t) - R * lip * abs(math.sin(math.pi * (t - l[0]) / (l[-1] - l[0]))) ** .75) for t in l]

rings = [(3, 52, 1.22, .20, .4), (4, 92, .98, .17, .95), (5, 140, .82, .15, .2), (6, 192, .70, .13, .62)]
petals = []
for n, R, hw, lip, off in rings:
    for i in range(n):
        petals.append(Petal(off + i * 2 * math.pi / n + rng.uniform(-.06, .06), R * rng.uniform(.96, 1.05), hw, lip))
outline, fine, tones, hatch, sketch = [], [], [], [], []
spiral = [pol(.6 + t * 9.2, 4 + 22 * t ** .9) for t in np.linspace(0, 1, 60)]
outline.append(spiral)
cover = Polygon([pol(a, 25) for a in np.linspace(0, 2 * math.pi, 40)])

def shade(region, a0, a1, lo, hi, gap):
    a, flip = a0, False
    while a < a1:
        ray = LineString([pol(a, 8), pol(a, 330)]).intersection(region)
        for l in lines(ray):
            if len(l) < 2: continue
            (x0, y0), (x1, y1) = l[0], l[-1]
            L = math.dist(l[0], l[-1])
            if L < 7: continue
            k = random.uniform(lo, hi)
            seg = [(x0, y0), (x0 + (x1 - x0) * k, y0 + (y1 - y0) * k)]
            hatch.append(seg[::-1] if flip else seg); flip = not flip
        r0 = math.dist((CX, CY), lines(ray)[0][0]) if lines(ray) else 60
        a += gap / max(30, r0)

for p in petals:
    vis = p.poly.difference(cover)
    side = LineString([(CX, CY)] + p.arc + [(CX, CY)])
    outline += [l for l in lines(side.difference(cover.buffer(.3))) if LineString(l).length > 5]
    fine += [l for l in lines(LineString(p.lip).difference(cover.buffer(.3))) if LineString(l).length > 8]
    under = vis.difference(Polygon(p.arc + p.lip[::-1]).buffer(0))
    for q in polys(vis):
        if q.area > 25: tones.append((p.R, list(q.exterior.coords)))
    shade(under, p.a - p.hw, p.a + p.hw, .28, .72, 4.6)
    cover = cover.union(p.poly)

for ang, L, W, bend in [(2.75, 292, 50, .16), (.42, 296, 52, -.14), (1.62, 268, 46, .12), (-.5, 262, 40, .16), (3.72, 258, 40, -.14)]:
    S = np.linspace(0, 1, 44)
    ax = [pol(ang + bend * s * s, 120 + (L - 120) * s) for s in S]
    def edge(sgn):
        out = []
        for i, s in enumerate(S):
            x, y = ax[i]; x2, y2 = ax[min(i + 1, 43)]; x1, y1 = ax[max(i - 1, 0)]
            n = math.hypot(x2 - x1, y2 - y1); w = W * max(0, math.sin(math.pi * s ** .82)) * (1 + .07 * ((i % 6) / 6 - .5) * 2)
            out.append((x - (y2 - y1) / n * w * sgn, y + (x2 - x1) / n * w * sgn))
        return out
    e1, e2 = edge(1), edge(-1)
    leaf = Polygon(e1 + e2[::-1]).buffer(0); vis = leaf.difference(cover)
    for e in (e1, e2[::-1]): outline += [l for l in lines(LineString(e).difference(cover)) if LineString(l).length > 6]
    fine += lines(LineString(ax).difference(cover))
    for i in range(12, 40, 5):
        for e in (e1, e2):
            j = min(43, i + 5); v = [ax[i], ((ax[i][0] + e[j][0]) / 2 + 1, (ax[i][1] + e[j][1]) / 2 + 2), (ax[i][0] * .15 + e[j][0] * .85, ax[i][1] * .15 + e[j][1] * .85)]
            fine += lines(LineString(v).difference(cover))
    for i in range(8, 42):
        for s in (0, .5):
            x = ax[i][0] * (1 - s) + ax[min(43, i + 1)][0] * s; y = ax[i][1] * (1 - s) + ax[min(43, i + 1)][1] * s
            k = random.uniform(.3, .75); seg = LineString([(x, y), (x + (e2[min(43, i + 3)][0] - x) * k, y + (e2[min(43, i + 3)][1] - y) * k)])
            hatch += [l for l in lines(seg.difference(cover)) if LineString(l).length > 4]
    for q in polys(vis):
        if q.area > 25: tones.append((300, list(q.exterior.coords)))
    sketch.append([pol(ang + bend * s * s + .03, 110 + (L - 95) * s) for s in np.linspace(0, 1, 12)])
    cover = cover.union(leaf)

# skica: konstrukční kruhy a rozevláté okvětní lístky
for R in (58, 104, 158, 206):
    j = rng.uniform(-3, 3, 4)
    sketch.insert(0, [pol(a, R + j[0] * math.sin(a) + j[1] * math.cos(2 * a) + a * .7) for a in np.linspace(-.3, 6.4, 56)])
for p in petals[3:]:
    o = rng.uniform(-6, 6, 3); m = len(p.arc) // 9 or 1
    sketch.append([(x + o[0] + 3 * math.sin(i), y + o[1] + 3 * math.cos(i * .7)) for i, (x, y) in enumerate(p.arc[::m])])

def smooth(p):
    if len(p) < 3: return d(p)
    s = 'M' + f(p[0][0]) + ' ' + f(p[0][1])
    for i in range(1, len(p) - 1):
        mx, my = (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2
        s += f'Q{f(p[i][0])} {f(p[i][1])} {f(mx)} {f(my)}'
    return s + 'L' + f(p[-1][0]) + ' ' + f(p[-1][1])
def thin(l, t=.35): return list(LineString(l).simplify(t).coords)
rose = '<defs>'
for i, (r0, r1) in enumerate([(14, 56), (42, 98), (78, 148), (122, 200), (150, 300)]):
    rose += f'<radialGradient id="rt{i}" gradientUnits="userSpaceOnUse" cx="{CX}" cy="{CY}" r="{r1}"><stop offset="{r0 / r1:.2f}" stop-color="#14100d" stop-opacity=".92"/><stop offset="{(r0 + (r1 - r0) * .55) / r1:.2f}" stop-color="#14100d" stop-opacity=".34"/><stop offset="1" stop-color="#14100d" stop-opacity=".05"/></radialGradient>'
rose += '</defs><g class="rose-sketch">' + ''.join(f'<path d="{smooth(l)}"/>' for l in sketch) + '</g><g class="rose-tone">'
for R, q in tones:
    k = 4 if R == 300 else min(range(4), key=lambda i: abs(rings[i][1] - R))
    rose += f'<path fill="url(#rt{k})" d="{d(thin(q, .6), True)}"/>'
rose += '</g><path class="rose-hatch" d="' + ''.join(d(l) for l in hatch) + '"/><g class="rose-line" id="rose-line">'
rose += ''.join(f'<path d="{smooth(thin(l))}"/>' for l in outline) + '<g class="rose-fine">' + ''.join(f'<path d="{smooth(thin(l))}"/>' for l in fine) + '</g></g>'

# ---------- tělo ----------
def cap(a, ra, b, rb): return unary_union([Point(a).buffer(ra), Point(b).buffer(rb)]).convex_hull
def chain(*c): return unary_union([cap(c[i][:2], c[i][2], c[i + 1][:2], c[i + 1][2]) for i in range(len(c) - 1)])
def mirror(g): return sc(g, -1, 1, origin=(0, 0))
def soft(g, r=3): return g.buffer(r).buffer(-2 * r).buffer(r)
arm = chain((35, 84, 10.5), (41, 108, 8.6), (47, 137, 6.6), (51, 152, 7.2), (60, 187, 4.4))
hand = unary_union([chain((60, 187, 4.4), (64, 200, 5.6), (66, 211, 3.6), (66.5, 218, 1.9)), chain((60, 195, 2.6), (57, 207, 1.7))])
half = Polygon([(0, 46), (8, 46), (8.6, 58), (13, 64), (26, 69), (37, 74), (39, 84), (33, 100), (30, 118), (26, 140), (27, 152), (32, 172), (33.5, 192), (0, 192)])
leg = chain((17, 186, 16.5), (18, 214, 14.2), (16.5, 262, 8.8), (17.5, 288, 9.4), (15, 338, 5), (15, 350, 4.6))
foot = chain((15, 350, 4.8), (18, 361, 5.2), (20, 365, 4))
head = sc(Point(0, 26).buffer(1, 32), 14.5, 19.5)
trunk = soft(unary_union([half, mirror(half)]), 4)
legs = unary_union([leg, foot]); arms = unary_union([arm, hand])
body = soft(unary_union([head, trunk, arms, mirror(arms), legs, mirror(legs), box(-9, 40, 9, 62)]), 2).simplify(.12)
arms_all = {1: soft(arms.difference(trunk.buffer(-6)), 1), -1: mirror(soft(arms.difference(trunk.buffer(-6)), 1))}
core = body.difference(unary_union(list(arms_all.values())).buffer(.3))
B = lambda x0, y0, x1, y1: core.intersection(box(x0, y0, x1, y1))
def view(back):
    regs = []
    def add(name, g):
        q = max(polys(g), key=lambda p: p.area); regs.append((name, q.buffer(-.7).simplify(.15)))
    add('hlava', B(-30, 0, 30, 45)); add('krk zezadu' if back else 'krk', B(-30, 45, 30, 66))
    for s in (1, -1):
        # zepředu je na obrázku vpravo levá strana člověka, zezadu pravá
        left = (s == 1) != back
        L = 'levé' if left else 'pravé'; Lm = 'levý' if left else 'pravý'; Lf = 'levá' if left else 'pravá'
        A = arms_all[s]; cut = lambda y0, y1: A.intersection(box(-90, y0, 90, y1))
        side = lambda y0, y1, x0=0, x1=60: B(min(s * x0, s * x1), y0, max(s * x0, s * x1), y1)
        add(L + ' rameno', cut(60, 99)); add(('zadní strana paže, ' + Lf) if back else (Lf + ' paže'), cut(99, 140))
        add(L + ' předloktí', cut(140, 187)); add(Lf + ' ruka', cut(187, 230))
        if back: add(Lf + ' lopatka', side(66, 104)); add(Lf + ' hýždě', side(168, 200))
        else: add(Lf + ' strana hrudníku', side(66, 104)); add(Lf + ' žebra', side(104, 146, 16)); add(Lm + ' bok', side(146, 178, 16))
        add(L + ' stehno' + (' zezadu' if back else ''), side(200 if back else 178, 254)); add(L + (' lýtko' if back else ' holeň'), side(254, 342)); add(Lm + (' kotník' if back else ' nárt'), side(342, 380))
    if back: add('záda', B(-60, 104, 60, 142)); add('bedra', B(-60, 142, 60, 168))
    else: add('břicho', B(-16, 104, 16, 178))
    out = f'<path class="body-shape" d="{d(max(polys(body), key=lambda p: p.area).exterior.coords, True)}"/>'
    for n, g in regs:
        n = n.replace('levé holeň', 'levá holeň').replace('pravé holeň', 'pravá holeň')
        out += f'<path class="body-part" data-part="{n}" d="{d(g.exterior.coords, True)}"><title>{n[0].upper() + n[1:]}</title></path>'
    return out

# ---------- ruka 18 cm (jednotka = 1 mm) ----------
H = [Polygon([(16, 108), (34, 96), (58, 95), (78, 104), (86, 120), (80, 150), (70, 170), (34, 170), (22, 152), (15, 130)]).buffer(3),
     chain((52, 166, 20), (52, 200, 18.5)),
     chain((30, 148, 15), (4, 122, 11.4), (-14, 98, 9.8), (-25, 78, 8.2)), chain((26, 104, 11), (18, 58, 9.6), (15, 20, 8.2)),
     chain((48, 100, 11), (50, 48, 9.8), (53, 8.4, 8.4)), chain((68, 106, 10.6), (80, 58, 9.4), (89, 22, 8)), chain((80, 122, 10), (101, 82, 8.4), (114, 56, 7))]
g = unary_union(H).buffer(3.2, 24).buffer(-3.2, 24).buffer(-2.5, 24).buffer(2.5, 24).intersection(box(-60, -10, 150, 189)).simplify(.08)
hp = max(polys(g), key=lambda p: p.area)
# tahy jehly: náhodné rovné škrábance oříznuté obrysem
hr = random.Random(11); inner = hp.buffer(.6); scr = {.45: [], .8: [], 1.3: []}
for i in range(330):
    x, y, a = hr.uniform(-30, 118), hr.uniform(0, 189), hr.choice([hr.gauss(0, .22), hr.gauss(1.57, .2), hr.uniform(0, 3.14)])
    L = hr.uniform(18, 95); w = .45 if i < 210 else .8 if i < 295 else 1.3
    scr[w] += lines(LineString([(x - math.cos(a) * L, y - math.sin(a) * L), (x + math.cos(a) * L, y + math.sin(a) * L)]).intersection(inner))
hnd = f'<path class="hand-fill" d="{d(hp.exterior.coords, True)}"/>' + ''.join(f'<path class="hand-cut" stroke-width="{w}" d="{"".join(d(l) for l in ls)}"/>' for w, ls in scr.items())
print(json.dumps(dict(rose=rose, front=view(False), back=view(True), hand=hnd), ensure_ascii=True))
