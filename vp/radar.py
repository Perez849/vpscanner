"""Radar: todo el universo, ordenado por lo raro que es su movimiento.

Mira por igual las 503 empresas del S&P 500 (clasificadas por su subindustria GICS, la clasificación estándar) y unas 235 europeas
(las grandes de la zona euro, el Ibex 35 y una ampliación del Mercado Continuo y de las bolsas de la zona euro, por sector).
Nadie elige qué aparece: cada valor se mide frente a su mercado (S&P 500 o Euro Stoxx 50) y frente a su propia volatilidad, y el
orden lo pone ese número. Lo mismo para cada industria.

Además, cada movimiento grande lleva lo que hicieron, en los últimos 26 años, los movimientos parecidos del mismo universo
(«casos parecidos»): misma región, mismo tamaño y sentido del movimiento, mismo volumen y mismo nivel de miedo (VIX).

    python -m vp.radar           # mide hoy y escribe data/radar.json
    python -m vp.radar base      # rehace data/radar_base.json con la historia guardada (.cache/ideas/px)
"""
from __future__ import annotations
import json
import math
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Dict, List, Optional

from . import europa, ideas

UNI_US = 'data/universo_us.json'
OUT = 'data/radar.json'
BASE = 'data/radar_base.json'
CARTERA = 'data/tendencia.json'
MERCADO = {'us': 'SPY', 'eu': '^STOXX50E'}

SECTOR_ES = {'Industrials': 'industria', 'Financials': 'finanzas', 'Information Technology': 'tecnología', 'Health Care': 'salud',
             'Consumer Discretionary': 'consumo discrecional', 'Consumer Staples': 'consumo básico', 'Real Estate': 'inmobiliario',
             'Utilities': 'eléctricas y agua', 'Materials': 'materiales', 'Communication Services': 'comunicación', 'Energy': 'energía'}


def universo() -> Dict[str, Dict[str, str]]:
    """{símbolo: {r: 'us'|'eu', sec: sector, ind: industria}}. EE. UU.: sector y subindustria GICS. Europa: el sector de vp/europa.py."""
    u: Dict[str, Dict[str, str]] = {}
    for s, (sec, ind) in json.load(open(UNI_US, encoding='utf-8')).items():
        u[s] = {'r': 'us', 'sec': SECTOR_ES.get(sec, sec), 'ind': ind}
    for s, sec in europa.SECTOR.items():
        if s in europa.MISMA:
            continue
        u[s] = {'r': 'eu', 'sec': sec, 'ind': sec}
    return u


def _dia(t) -> str:
    return datetime.fromtimestamp(int(t), timezone.utc).strftime('%Y-%m-%d')


def _serie(b) -> Dict[str, tuple]:
    """{día: (cierre, volumen)} con los cierres válidos."""
    out = {}
    if not b:
        return out
    vs = b.get('v')
    for i, (t, c) in enumerate(zip(b['t'], b['c'])):
        try:
            c = float(c)
        except (TypeError, ValueError):
            continue
        if not math.isfinite(c) or c <= 0:
            continue
        v = float(vs[i]) if vs is not None and vs[i] is not None and math.isfinite(float(vs[i])) else 0.0
        out[_dia(t)] = (c, v)
    return out


def medir(st: Dict[str, tuple], mk: Dict[str, tuple]) -> Optional[Dict[str, float]]:
    """Movimiento de un valor frente a su mercado y a su volatilidad normal. Pura.
    a1/a5/a20: variación en %. d1/d5/d20: en puntos frente al mercado. z1/z5/z20: esa diferencia en veces su movimiento normal
    (desviación típica de 60 sesiones de su diferencia diaria con el mercado, escalada por la raíz del plazo). vr: volumen de la
    última sesión en veces su media de 50. dh: distancia al máximo de un año (%)."""
    ds = [d for d in sorted(st) if d in mk]
    if len(ds) < 70:
        return None
    c = [st[d][0] for d in ds]
    m = [mk[d][0] for d in ds]
    v = [st[d][1] for d in ds]
    dr = [(c[i] / c[i - 1] - 1) - (m[i] / m[i - 1] - 1) for i in range(1, len(c))]
    ref = dr[-61:-1]
    mu = sum(ref) / len(ref)
    sd = math.sqrt(sum((x - mu) ** 2 for x in ref) / (len(ref) - 1)) or 1e-9

    def rel(k):
        return (c[-1] / c[-1 - k] - 1) - (m[-1] / m[-1 - k] - 1)

    vm = [x for x in v[-51:-1] if x > 0]
    dv = [c[i] * v[i] for i in range(max(0, len(c) - 51), len(c) - 1) if v[i] > 0]
    out = {'dia': ds[-1], 'p': c[-1], 'sd': 100 * sd, 'vr': (v[-1] / (sum(vm) / len(vm))) if vm and v[-1] > 0 else None,
           'dh': 100 * (c[-1] / max(c[-250:]) - 1)}
    out['dv'] = sum(dv) / len(dv) if dv else 0.0
    out['a250'] = 100 * (c[-1] / c[-251] - 1) if len(c) > 251 else None
    out['t12'] = 100 * (c[-22] / c[-253] - 1) if len(c) > 253 else None      # tendencia 12-1: doce meses sin el último
    tail = c[-250:]
    out['sp'] = [float(f'{x:.4g}') for x in tail[::5]] + ([float(f'{tail[-1]:.4g}')] if (len(tail) - 1) % 5 else [])
    for k in (1, 5, 20):
        out[f'a{k}'] = 100 * (c[-1] / c[-1 - k] - 1)
        out[f'd{k}'] = 100 * rel(k)
        out[f'z{k}'] = rel(k) / (sd * math.sqrt(k))
    return out


# ── casos parecidos: lo que hicieron, en 26 años, los movimientos del mismo tipo ──

TAMANO = [(-1e9, -10, 'cae ≥10 %'), (-10, -5, 'cae 5–10 %'), (5, 10, 'sube 5–10 %'), (10, 1e9, 'sube ≥10 %')]
MIEDO = [(0, 18, 'calma'), (18, 28, 'miedo medio'), (28, 1e9, 'miedo alto')]


def celda(region: str, d1: float, vr: Optional[float], vix: Optional[float]) -> Optional[str]:
    """Clave del tipo de movimiento: región, tamaño frente a su mercado en el día, volumen (≥ 3 veces lo normal o no) y miedo del cierre anterior. Pura."""
    t = next((n for lo, hi, n in TAMANO if lo <= d1 < hi), None)
    if t is None or vix is None:
        return None
    mi = next(n for lo, hi, n in MIEDO if lo <= vix < hi)
    return f"{region}|{t}|{'volumen ≥3×' if (vr or 0) >= 3 else 'volumen normal'}|{mi}"


def base(px: str = '.cache/ideas/px', out: str = BASE) -> Dict:
    """Recorre la historia guardada de todo el universo y mide cada tipo de movimiento a 20 y 60 sesiones, frente a la media de su
    región, comprando al cierre del día siguiente. Da la mediana y el porcentaje que gana (la media la inflan unos pocos casos y el
    universo, que es el de hoy, favorece a las que acabaron subiendo). «Robusta» solo si la t mensual ≥ 3, la mediana gana al menos un punto, ganan al menos el 53 % y
    gana en las dos mitades (antes y después de julio de 2013)."""
    import numpy as np
    import pandas as pd
    u = universo()
    vix = json.load(open(os.path.join(px, '^VIX.json')))
    vx = pd.Series(vix['c'], index=pd.to_datetime(vix['t'], unit='s').normalize(), dtype=float)
    vx = vx[~vx.index.duplicated()]
    celdas: Dict[str, Dict] = {}
    for reg in ('us', 'eu'):
        C, V = {}, {}
        for s, info in u.items():
            f = os.path.join(px, s + '.json')
            if info['r'] != reg or not os.path.exists(f):
                continue
            d = json.load(open(f))
            idx = pd.to_datetime(d['t'], unit='s').normalize()
            c = pd.Series(d.get('a') or d['c'], index=idx, dtype=float)
            v = pd.Series(d['v'], index=idx, dtype=float)
            C[s], V[s] = c[~c.index.duplicated()], v[~v.index.duplicated()]
        c = pd.DataFrame(C).sort_index().dropna(how='all')
        v = pd.DataFrame(V).reindex(c.index)
        r = c.pct_change(fill_method=None)
        r = r.where(r.abs() < 0.8)
        mkt = r.mean(axis=1)
        ar = 100 * r.sub(mkt, axis=0)
        vr = v / v.rolling(50, min_periods=30).mean().shift(1)
        cc = c.ffill(limit=5)
        M = (1 + mkt.fillna(0)).cumprod()
        vix_prev = vx.reindex(c.index).ffill().shift(1)
        fw = {}
        for h in (20, 60):
            f = (cc.shift(-1 - h) / cc.shift(-1) - 1).sub(M.shift(-1 - h) / M.shift(-1) - 1, axis=0)
            base_h = f.where(c > 3).stack().mean()            # el promedio de todos los días, que se resta: así 0 es «lo normal»
            fw[h] = 100 * (f - base_h)
        S = pd.DataFrame({'ar': ar.stack(), 'vr': vr.stack(), 'f20': fw[20].stack(), 'f60': fw[60].stack()}).dropna(subset=['ar', 'f20'])
        S = S[S.ar.abs() >= 5]
        dts = S.index.get_level_values(0)
        S['vx'] = vix_prev.reindex(dts).values
        S = S.dropna(subset=['vx'])
        dts = S.index.get_level_values(0)
        S['k'] = [celda(reg, a, b, x) for a, b, x in zip(S.ar, S.vr, S.vx)]
        S['m'] = dts.to_period('M')
        S['h1'] = dts < '2013-07-01'
        for k, g in S.groupby('k'):
            e = {'n': int(len(g)), 'desde': str(g.index.get_level_values(0).min().date())}
            for h in (20, 60):
                x = g.dropna(subset=[f'f{h}'])
                if len(x) < 30:
                    continue
                mm = x.groupby('m')[f'f{h}'].mean()
                t = float(mm.mean() / mm.std() * math.sqrt(len(mm))) if len(mm) > 5 and mm.std() > 0 else 0.0
                a, b = x[x.h1][f'f{h}'], x[~x.h1][f'f{h}']
                e[str(h)] = {'n': int(len(x)), 'media': round(float(x[f'f{h}'].mean()), 2), 'mediana': round(float(x[f'f{h}'].median()), 2),
                             'gana': round(float(100 * (x[f'f{h}'] > 0).mean()), 1), 't': round(t, 1),
                             'mitades': [round(float(a.mean()), 2) if len(a) >= 15 else None, round(float(b.mean()), 2) if len(b) >= 15 else None]}
                e[str(h)]['robusta'] = bool(t >= 3 and e[str(h)]['mediana'] >= 1 and e[str(h)]['gana'] >= 53 and all(z is not None and z > 0 for z in e[str(h)]['mitades']))
            celdas[k] = e
    res = {'nota': 'A 20 y 60 sesiones, comprando al cierre del día siguiente, frente a lo normal de su región. El universo es el de hoy, '
                   'así que favorece a las empresas que acabaron subiendo: por eso cuentan la mediana y el porcentaje que gana, no la media.',
           'celdas': celdas}
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump(res, fh, ensure_ascii=False, indent=1)
    return res


# ── la lectura de hoy ──

def grupos(vals: List[Dict]) -> List[Dict]:
    """Agrupa por región e industria. Fuerza del grupo en cada plazo: la media de las z de sus valores por la raíz del número de valores,
    corregida porque se mueven juntos (correlación supuesta de 0,4). Pura."""
    g: Dict[tuple, List[Dict]] = {}
    for x in vals:
        g.setdefault((x['r'], x['sec'], x['ind']), []).append(x)
    out = []
    for (r, sec, ind), xs in g.items():
        n = len(xs)
        if n < 2:
            continue
        e = {'r': r, 'sec': sec, 'ind': ind, 'n': n}
        for k in (1, 5, 20):
            zs = [x[f'z{k}'] for x in xs]
            e[f'd{k}'] = round(sum(x[f'd{k}'] for x in xs) / n, 2)
            e[f'a{k}'] = round(sum(x[f'a{k}'] for x in xs) / n, 2)
            e[f'f{k}'] = round(sum(zs) / n * math.sqrt(n) / math.sqrt(1 + (n - 1) * 0.4), 2)
            e[f'am{k}'] = round(100 * sum(1 for x in xs if x[f'd{k}'] > 0) / n)
        e['v'] = [x['s'] for x in sorted(xs, key=lambda x: -abs(x['z1']))][:6]
        out.append(e)
    return out


def leer(vivo: bool = False, workers: int = 8) -> Dict:
    u = universo()
    syms = list(u) + list(MERCADO.values()) + ['^VIX']

    def get(s):
        try:
            return s, ideas._raw(s, '2y')
        except Exception:                                                   # noqa: BLE001 — un valor que falla no tumba el radar
            return s, None
    with ThreadPoolExecutor(max_workers=workers) as ex:
        B = dict(ex.map(get, syms))
    mk = {r: _serie(B.get(s)) for r, s in MERCADO.items()}
    vx = _serie(B.get('^VIX'))
    vdias = sorted(vx)
    vix_hoy = vx[vdias[-1]][0] if vdias else None
    now = datetime.now(timezone.utc)
    hoy, hm = now.strftime('%Y-%m-%d'), now.hour * 60 + now.minute
    abierta = {'us': now.weekday() < 5 and 14 * 60 + 30 <= hm < 21 * 60 + 5, 'eu': now.weekday() < 5 and 7 * 60 <= hm < 16 * 60 + 40}
    vals = []
    for s, info in u.items():
        b = B.get(s)
        m = medir(_serie(b), mk[info['r']])
        if not m:
            continue
        prev = [d for d in vdias if d < m['dia']]
        vix_prev = vx[prev[-1]][0] if prev else None
        x = {'s': s, 'n': (b.get('name') if isinstance(b, dict) else None) or s, **info}
        for k, val in m.items():
            x[k] = round(val, 3) if isinstance(val, float) and k != 'dv' else (round(val) if k == 'dv' else val)
        if m['dia'] == hoy and abierta[info['r']]:                           # sesión sin cerrar: el volumen del día aún no es comparable
            x['vr'] = None
        x['k'] = celda(info['r'], m['d1'], x['vr'], vix_prev)
        vals.append(x)
    ult = {r: max((x['dia'] for x in vals if x['r'] == r), default=None) for r in MERCADO}
    vals = [x for x in vals if x['dia'] == ult[x['r']]]                      # fuera los que no han cotizado en la última sesión
    mkt = {}
    for r, s in MERCADO.items():
        d = sorted(mk[r])
        if len(d) > 21:
            c = [mk[r][k][0] for k in d]
            mkt[r] = {'sym': s, 'dia': d[-1], 'p': round(c[-1], 2), 'a1': round(100 * (c[-1] / c[-2] - 1), 2), 'a5': round(100 * (c[-1] / c[-6] - 1), 2), 'a20': round(100 * (c[-1] / c[-21] - 1), 2)}
    vprev = vx[vdias[-2]][0] if len(vdias) > 1 else None
    for r in MERCADO:
        rk = sorted((x for x in vals if x['r'] == r and x.get('t12') is not None), key=lambda x: -x['t12'])
        for i, x in enumerate(rk):
            x['rt'] = i + 1
    return {'cuando': now.strftime('%Y-%m-%dT%H:%M:%SZ'), 'vivo': vivo, 'abierta': {r: bool(abierta[r] and ult.get(r) == hoy) for r in abierta}, 'ultima': ult, 'mercado': mkt,
            'vix': vix_hoy, 'vix_prev': vprev, 'n': len(vals), 'valores': vals, 'grupos': grupos(vals), 'tendencia': tendencia(vals)}


TENDENCIA = {'n': 10, 'texto': 'Las 10 acciones de cada región que más han subido en doce meses sin contar el último (la «tendencia 12-1»), '
             'compradas a final de mes y cambiadas cada mes. De 2002 a 2026, en este mismo universo, frente a la media de todas: '
             'EE. UU. +1,9 puntos al mes (t 4,7; la mitad de los meses de cada acción, por encima de +1,2; +1,5 antes de julio de 2013 y +2,3 después; '
             'gana el 64 % de los meses). Europa: +0,9 puntos al mes (t 3,7; mediana +0,5; +1,0 y +0,8 en las dos mitades; gana el 60 % de los meses). '
             'El universo es el de hoy, que favorece a las empresas que acabaron bien; y en EE. UU. las 10 de peor tendencia también ganaron a la media, '
             'así que parte de la ventaja es de las acciones que más se mueven. Es la regla de precios más sólida que hemos encontrado fuera del miedo, no una garantía.'}


def tendencia(vals: List[Dict], n: int = TENDENCIA['n']) -> Dict[str, List[str]]:
    """Las n de cada región con más tendencia 12-1. Pura."""
    out = {}
    for r in MERCADO:
        rk = sorted((x for x in vals if x['r'] == r and x.get('t12') is not None), key=lambda x: -x['t12'])
        out[r] = [x['s'] for x in rk[:n]]
    return out


def cartera(R: Dict, prev: Optional[Dict], hoy: Optional[str] = None) -> Dict:
    """Cartera de tendencia del mes: se fija la primera vez que se mide en un mes nuevo (con el precio de ese día) y se guarda la historia. Pura."""
    hoy = hoy or R['cuando'][:10]
    mes = hoy[:7]
    C = dict(prev or {'texto': TENDENCIA['texto'], 'meses': []})
    C['texto'] = TENDENCIA['texto']
    meses = list(C.get('meses', []))
    if not meses or meses[-1]['mes'] != mes:
        px = {x['s']: x['p'] for x in R['valores']}
        e = {'mes': mes, 'desde': hoy, 'mercado': {r: (R['mercado'].get(r) or {}).get('sym') for r in MERCADO}, 'ref_mercado': {}, 'valores': {}}
        for r in MERCADO:
            e['valores'][r] = [{'s': s, 'p': px[s]} for s in R['tendencia'][r] if s in px]
        e['ref_mercado'] = {r: (R['mercado'].get(r) or {}).get('p') for r in MERCADO}
        meses.append(e)
    C['meses'] = meses
    return C


def destacados(R: Dict, k: int = 1, n: int = 12) -> Dict[str, List[Dict]]:
    """Los n valores que más suben y los n que más caen frente a lo normal en el plazo k, de todo el universo. Pura."""
    vs = sorted(R['valores'], key=lambda x: x[f'z{k}'])
    return {'suben': vs[::-1][:n], 'caen': vs[:n]}


def informe(R: Dict, B: Optional[Dict] = None) -> str:
    """Texto para la edición: lo más anómalo del día, la semana y el mes, con los casos parecidos. Cada línea se atiende con su causa."""
    B = (B or {}).get('celdas', {})
    L = [f"RADAR · {R['n']} valores · VIX {R['vix']:.1f} (cierre anterior {R['vix_prev']:.1f}) · última sesión EE. UU. {R['ultima'].get('us')} · Europa {R['ultima'].get('eu')}"]
    for k, nom in ((1, 'HOY'), (5, 'SEMANA'), (20, 'MES')):
        D = destacados(R, k, 8 if k == 1 else 5)
        for lado in ('suben', 'caen'):
            L.append(f'  {nom} · {lado}:')
            for x in D[lado]:
                c = B.get(x.get('k') or '', {}).get('60') if k == 1 else None
                cp = f" · casos parecidos a 60 s.: mediana {c['mediana']:+.1f}, ganan {c['gana']:.0f} % ({c['n']}){' ROBUSTA' if c.get('robusta') else ''}" if c else ''
                vr = f" · vol {x['vr']:.1f}×" if x.get('vr') else ''
                L.append(f"    {x['s']:<9} {x['n'][:28]:<28} {x['ind'][:30]:<30} {x[f'a{k}']:+6.1f} % ({x[f'd{k}']:+.1f} vs mercado, {x[f'z{k}']:+.1f}×){vr}{cp}")
    for k, nom in ((1, 'HOY'), (5, 'SEMANA'), (20, 'MES')):
        G = sorted(R['grupos'], key=lambda g: g[f'f{k}'])
        L.append(f'  INDUSTRIAS {nom}: ' + ' · '.join(f"{g['ind']} ({g['r']}) {g[f'd{k}']:+.1f}" for g in G[::-1][:5]) + '  ||  ' + ' · '.join(f"{g['ind']} ({g['r']}) {g[f'd{k}']:+.1f}" for g in G[:5]))
    for r in MERCADO:
        px = {x['s']: x for x in R['valores']}
        L.append(f'  TENDENCIA 12-1 ({r}): ' + ' · '.join(f"{s} {px[s]['t12']:+.0f} %" for s in R['tendencia'][r]))
    return '\n'.join(L)


def main(argv: List[str]) -> int:
    if argv and argv[0] == 'base':
        r = base()
        print(len(r['celdas']), 'tipos de movimiento;', sum(1 for c in r['celdas'].values() if c.get('60', {}).get('robusta')), 'robustos a 60 sesiones')
        return 0
    vivo = ideas.sesion_abierta() if not argv else argv[0] == 'vivo'
    R = leer(vivo)
    with open(OUT, 'w', encoding='utf-8') as fh:
        json.dump(R, fh, ensure_ascii=False, separators=(',', ':'))
    prev = json.load(open(CARTERA, encoding='utf-8')) if os.path.exists(CARTERA) else None
    with open(CARTERA, 'w', encoding='utf-8') as fh:
        json.dump(cartera(R, prev), fh, ensure_ascii=False, indent=1)
    B = json.load(open(BASE, encoding='utf-8')) if os.path.exists(BASE) else None
    print(informe(R, B))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
