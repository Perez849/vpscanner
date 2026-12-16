"""Ideas por coyuntura: marcador (data/ideas_track.json) y registro de casos propios (data/ideas_casos.json) a partir de data/ideas.json.

Cada idea abierta o cerrada se compara con el SPY desde el cierre del día de entrada; las que están en vigilancia, desde el precio de referencia del día en que se dieron
(solo como referencia: todavía no se ha entrado). Las ideas las escribe el analista en cada sesión (ver IDEAS.md); este módulo solo pone los precios."""
from __future__ import annotations
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Dict, List, Optional

from . import data, europa


def _raw(sym: str, rng: str = '1y'):
    """Barras tal cual las da Yahoo, incluida la de hoy aunque la sesión no haya terminado (para las alertas en vivo y los valores de otras bolsas)."""
    for host in data.HOSTS:
        sym_url = urllib.parse.quote(sym, safe='.')
        url = data.URL.format(host=host, sym=sym_url, span=data.span(rng))
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': data.UA, 'Accept': 'application/json'}), timeout=25) as r:
                return data.parse(data.completa(json.loads(r.read().decode('utf-8')), host, sym_url))
        except (OSError, ValueError):
            continue
    return None


def fetch(sym: str, vivo: bool = False):
    """Barras de un año. Los valores de otras bolsas llevan sufijo con punto (IDR.MC), que `data.fetch_one` convertiría en guion: esos se piden tal cual.
    Con `vivo`, también los de EE. UU. se piden tal cual: la barra de hoy entra con el último precio aunque Wall Street no haya cerrado."""
    if '.' not in sym and not vivo:
        return data.fetch_one(sym, '1y')
    return _raw(sym)


def sesion_abierta(now: Optional[datetime] = None) -> bool:
    """¿Está Wall Street en plena sesión (de 9:30 a 16:20, hora de Nueva York, de lunes a viernes)? Entonces las alertas usan el precio del momento."""
    from zoneinfo import ZoneInfo
    ny = (now or datetime.now(timezone.utc)).astimezone(ZoneInfo('America/New_York'))
    return ny.weekday() < 5 and (9, 30) <= (ny.hour, ny.minute) < (16, 20)


def closes(sym: str, vivo: bool = False) -> Dict[str, float]:
    b = fetch(sym, vivo)
    if b is None:
        return {}
    return {datetime.fromtimestamp(int(t), timezone.utc).strftime('%Y-%m-%d'): float(c) for t, c in zip(b['t'], b['c'])}


def on_or_before(cl: Dict[str, float], day: Optional[str]) -> Optional[tuple]:
    ks = [k for k in sorted(cl) if day is None or k <= day]
    return (ks[-1], cl[ks[-1]]) if ks else None


SERIE = 60


def symbols(idea: Dict) -> List[str]:
    return [v['sym'] if isinstance(v, dict) else v for v in idea.get('valores', [])]


def indice(idea: Dict) -> str:
    """Índice con el que se compara la idea: el SPY salvo que la ficha diga otro (`indice`: '^STOXX50E' o '^IBEX' para las ideas europeas)."""
    return idea.get('indice') or 'SPY'


def score(idea: Dict, cl: Dict[str, Dict[str, float]]) -> Dict:
    """Rendimiento de cada valor y de su índice (el SPY, o el europeo si la ficha lo dice) desde la entrada (o la referencia, si está en vigilancia) hasta la salida o el último cierre;
    `media` es la de los valores a partes iguales. La clave `spy` guarda el índice de la idea, sea cual sea (`indice` dice cuál)."""
    ent, sal = idea.get('entrada'), idea.get('salida')
    bx = indice(idea)
    por: Dict[str, Dict] = {}
    hasta = None
    for s in symbols(idea) + [bx]:
        c = cl.get(s, {})
        a = on_or_before(c, ent) if ent else None
        p0 = a[1] if a else (idea.get('ref') or {}).get(s)
        b = on_or_before(c, sal)
        if p0 and b and (ent or b[0] >= (idea.get('fecha') or '')):          # en vigilancia no se compara con cierres anteriores al día en que se dio la idea
            por[s] = {'ref': round(p0, 2), 'ahora': round(b[1], 2), 'pct': round(100 * (b[1] / p0 - 1), 2)}
            ks = [k for k in sorted(c) if k <= b[0]][-SERIE:]                 # los últimos cierres, para el gráfico de la ficha; i0 = primer cierre desde el día del hecho
            desde = ent or idea.get('fecha') or ''
            por[s]['serie'] = [round(c[k], 2) for k in ks]
            por[s]['i0'] = next((i for i, k in enumerate(ks) if k >= desde), len(ks) - 1)
            hasta = b[0]
    vals = [por[s]['pct'] for s in symbols(idea) if s in por]
    pendiente = bool(ent) and (hasta is None or hasta < ent)                  # abierta hoy y aún sin el cierre del día de entrada: no hay nada que medir
    if pendiente:
        for v in por.values():
            v['pct'] = None
    hipotetica = idea.get('estado') == 'cerrada' and not ent                  # se cerró sin comprarse: la cifra es solo lo que habría pasado, para aprender
    return {'estado': idea.get('estado'), 'desde': ent or idea.get('fecha'), 'hasta': hasta, 'por_valor': {s: v for s, v in por.items() if s != bx},
            'media': None if pendiente else (round(sum(vals) / len(vals), 2) if vals else None), 'spy': None if pendiente else (por[bx]['pct'] if bx in por else None),
            'indice': bx, 'pendiente': pendiente, 'hipotetica': hipotetica}


def bars(sym: str) -> Dict[str, tuple]:
    """Fecha → (apertura, cierre) del último año."""
    b = fetch(sym)
    if b is None:
        return {}
    return {datetime.fromtimestamp(int(t), timezone.utc).strftime('%Y-%m-%d'): (float(o), float(c)) for t, o, c in zip(b['t'], b['o'], b['c'])}


def caso_id(fecha: str, titulo: str) -> str:
    slug = re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', titulo.lower()).encode('ascii', 'ignore').decode()).strip('-')
    return f'{fecha}-{slug[:48]}'


def outcome(valores: List[str], fecha: str, B: Dict[str, Dict[str, tuple]], bench: str = 'SPY') -> Dict[str, Optional[float]]:
    """Lo que ganó de más la cesta sobre su índice (el SPY; el Euro Stoxx 50 si todos los valores son europeos) comprando en la apertura de la sesión siguiente a `fecha`
    y vendiendo al cierre 5, 20 y 60 sesiones después (igual que el entrenamiento). None = aún no ha pasado ese plazo."""
    spy = B.get(bench, {})
    days = sorted(spy)
    nxt = [d for d in days if d > fecha]
    out: Dict[str, Optional[float]] = {'e5': None, 'e20': None, 'e60': None}
    if not nxt:
        return out
    i0 = days.index(nxt[0])
    for h in (5, 20, 60):
        if i0 + h >= len(days):
            continue
        d0, dh = days[i0], days[i0 + h]
        rets = []
        for s in valores:
            b = B.get(s, {})
            ins = [d for d in sorted(b) if d >= d0]                 # otras bolsas pueden tener festivos distintos: primera sesión desde d0
            outs = [d for d in sorted(b) if d <= dh]
            if ins and outs and ins[0] <= outs[-1]:
                rets.append(b[outs[-1]][1] / b[ins[0]][0] - 1)
        if rets:
            out[f'e{h}'] = round(100 * (sum(rets) / len(rets) - (spy[dh][1] / spy[d0][0] - 1)), 2)
    return out


def registro(D: Dict, prev: Dict, B: Dict[str, Dict[str, tuple]]) -> Dict:
    """Registro permanente de casos propios: cada idea dada y cada idea descartada (con sus valores) y lo que pasó después. Es la materia con la que se revisan las lecciones.
    Los casos ya apuntados no se borran aunque desaparezcan de ideas.json (los descartes se rehacen en cada lectura), y un resultado ya medido no se recalcula."""
    casos = {c['id']: c for c in prev.get('casos', [])}
    nuevos = [(i['id'], i['fecha'], i['titulo'], i.get('tipo'), symbols(i), True) for i in D.get('ideas', [])]
    nuevos += [(caso_id(d['fecha'], d['titulo']), d['fecha'], d['titulo'], d.get('tipo'), list(d.get('valores') or []), False) for d in D.get('descartes', []) if d.get('valores')]
    for cid, fecha, titulo, tipo, vals, dada in nuevos:
        c = casos.setdefault(cid, {'id': cid, 'fecha': fecha, 'titulo': titulo, 'tipo': tipo, 'valores': vals, 'dada': dada, 'e5': None, 'e20': None, 'e60': None})
        c.update(titulo=titulo, tipo=tipo, dada=dada)
    for i in D.get('ideas', []):                                              # de las ideas dadas se guarda también la convicción y si llegó a comprarse (para medir si la convicción sirve)
        if i['id'] in casos:
            casos[i['id']].update(conviccion=i.get('conviccion'), comprada=bool(i.get('entrada')))
    for c in casos.values():
        if c['e60'] is None:
            eu = bool(c['valores']) and all(europa.is_eu(v) for v in c['valores'])
            o = outcome(c['valores'], c['fecha'], B, '^STOXX50E' if eu else 'SPY')
            for k, v in o.items():
                if c.get(k) is None:
                    c[k] = v
    lst = sorted(casos.values(), key=lambda c: (c['fecha'], c['id']))

    def res(dada: bool) -> Dict:
        x = [c['e20'] for c in lst if c['dada'] == dada and c['e20'] is not None]
        return {'n': len(x), 'e20': round(sum(x) / len(x), 2) if x else None, 'aciertos': sum((v > 0) == dada for v in x)}      # una idea dada acierta si sube más que el índice; una descartada, si no lo hace
    return {'casos': lst, 'resumen': {'dadas': res(True), 'descartadas': res(False)}, 'calibracion': calibracion(lst)}


def calibracion(lst: List[Dict]) -> Dict[str, Dict]:
    """¿Sirve la convicción? Ideas que llegaron a comprarse, agrupadas por convicción, con su resultado medio sobre su índice a 20 y 60 sesiones (el mismo que el de cada caso).
    Si las de convicción 3 no rinden más que las de 2, la convicción no está bien puesta y hay que recalibrarla (IDEAS.md, revisión mensual)."""
    out: Dict[str, Dict] = {}
    for k in sorted({c.get('conviccion') for c in lst if c.get('comprada') and c.get('conviccion')}):
        cs = [c for c in lst if c.get('comprada') and c.get('conviccion') == k]
        m = lambda h: (lambda x: {'n': len(x), 'media': round(sum(x) / len(x), 2) if x else None, 'aciertos': sum(v > 0 for v in x)})([c[h] for c in cs if c.get(h) is not None])
        out[str(k)] = {'ideas': len(cs), 'e20': m('e20'), 'e60': m('e60')}
    return out


def edicion_id(cuando: str) -> str:
    """'2026-11-16T13:22:05Z' → '2026-11-16-1322' (hora UTC de la lectura)."""
    return cuando[:10] + '-' + cuando[11:13] + cuando[14:16]


def archivar(D: Dict, track: Dict, out: str) -> Optional[str]:
    """Hemeroteca: guarda la edición completa (ideas y marcador) en data/ediciones/<id>.json y la apunta en el índice. Una edición ya guardada se reescribe (misma lectura corregida), no se duplica."""
    cuando = (D.get('sesion') or {}).get('cuando')
    if not cuando:
        return None
    eid = edicion_id(cuando)
    d = os.path.join(out, 'ediciones')
    os.makedirs(d, exist_ok=True)
    json.dump({'ideas': D, 'track': track}, open(os.path.join(d, eid + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    pi = os.path.join(d, 'index.json')
    idx = json.load(open(pi, encoding='utf-8')) if os.path.exists(pi) else []
    ses = D['sesion']
    fila = {'id': eid, 'cuando': cuando, 'tipo': ses.get('tipo'), 'titular': (ses.get('titular') or '').replace('*', ''), 'hoy': (ses.get('hoy') or {}).get('texto'), 'accion': (ses.get('hoy') or {}).get('accion'),
            'vivas': sum(i.get('estado') != 'cerrada' for i in D.get('ideas', []))}
    idx = sorted([x for x in idx if x['id'] != eid] + [fila], key=lambda x: x['id'], reverse=True)
    json.dump(idx, open(pi, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return eid


def caducadas(D: Dict, hoy: str) -> List[str]:
    """Ideas en vigilancia cuya fecha de caducidad ya ha pasado: hay que cerrarlas como «no saltó»."""
    return [i['id'] for i in D.get('ideas', []) if i.get('estado') == 'vigilancia' and i.get('caduca') and i['caduca'] < hoy]


# ── alertas: qué lecciones se activan con las condiciones de hoy ──
WATCH = ('SPY', 'QQQ', 'SMH', '^VIX', '^TNX', 'CL=F', 'ZW=F', 'ZC=F', 'GC=F', 'USO', 'WEAT', 'CORN', 'GLD')
FONDO_FUT = {'oil_1d': 'USO', 'trigo_1d': 'WEAT', 'maiz_1d': 'CORN', 'oro_1d': 'GLD'}               # fondo cotizado que confirma cada futuro: el continuo de Yahoo salta al cambiar de contrato y el fondo no


FONDOS_SECTOR = {'XRT': 'comercio minorista', 'XHB': 'constructoras', 'IBB': 'biotecnología grande', 'XBI': 'biotecnología', 'XLB': 'materiales', 'XLY': 'consumo discrecional',
                 'XLI': 'industria', 'ITA': 'defensa', 'XLF': 'bancos', 'KRE': 'bancos regionales', 'IYT': 'transporte', 'XLE': 'energía', 'XOP': 'petroleras', 'GDX': 'mineras de oro',
                 'VNQ': 'inmobiliario', 'XLV': 'salud', 'XLU': 'eléctricas', 'XLP': 'básicos'}      # los mismos que el entrenamiento («Pánico con miedo alto → el sector más castigado del último mes»)


def peor_sector(cl: Dict[str, Dict[str, float]], n: int = 20) -> Optional[tuple]:
    """El fondo de sector (sin tecnología) que más ha caído frente al S&P 500 en las últimas n sesiones: (fondo, nombre, %). Pura."""
    sp = cl.get('SPY') or {}
    ds = sorted(sp)
    if len(ds) <= n:
        return None
    a, z = ds[-1 - n], ds[-1]
    best = None
    for f, nom in FONDOS_SECTOR.items():
        c = cl.get(f) or {}
        if a in c and z in c and c[a]:
            x = 100 * (c[z] / c[a] - sp[z] / sp[a])
            if best is None or x < best[2]:
                best = (f, nom, round(x, 1))
    return best


VENTANA_PANICO, VENTANA_CAIDA = 10, 5                                    # sesiones durante las que un pánico y una grande castigada con miedo alto siguen comprándose (lección «ventana»)


def panicos_recientes(cl: Dict[str, Dict[str, float]], n: int = VENTANA_PANICO) -> List[tuple]:
    """Pánicos con miedo alto (S&P 500 −2 % o peor con el VIX previo ≥ 28) de las n sesiones ANTERIORES a la última: (fecha, % del S&P, VIX previo, sesiones desde entonces). Pura."""
    sp, vx = cl.get('SPY') or {}, cl.get('^VIX') or {}
    ds = sorted(sp)
    out = []
    for k in range(1, n + 1):
        j = len(ds) - 1 - k
        if j < 1:
            break
        r = sp[ds[j]] / sp[ds[j - 1]] - 1
        prev = [x for x in sorted(vx) if x < ds[j]]
        v = vx[prev[-1]] if prev else None
        if r <= -0.02 and v is not None and v >= 28:
            out.append((ds[j], round(100 * r, 1), v, k))
    return out


def metricas(cl: Dict[str, Dict[str, float]]) -> Dict[str, Optional[float]]:
    """De los cierres diarios: último movimiento del S&P 500, racha, VIX de hoy y de ayer, bono, petróleo, trigo, maíz y oro."""
    def serie(s):
        c = cl.get(s, {})
        return [c[k] for k in sorted(c)]
    spy, tnx = serie('SPY'), serie('^TNX')
    r = lambda x, n=1: (x[-1] / x[-1 - n] - 1) if len(x) > n else None
    vx, sd = cl.get('^VIX', {}), max(cl.get('SPY') or {'9999': 0})
    vix = [vx[k] for k in sorted(vx) if k <= sd]                          # el VIX se empareja por fecha con la última sesión del SPY: el previo es siempre el del día anterior a esa sesión
    m: Dict[str, Optional[float]] = {'spy_1d': r(spy), 'spy_3d': r(spy, 3), 'vix': vix[-1] if vix else None, 'vix_prev': vix[-2] if len(vix) > 1 else None,
                                     'tnx_1d': (tnx[-1] - tnx[-2]) if len(tnx) > 1 else None, 'tnx_10d': (tnx[-1] - tnx[-11]) if len(tnx) > 10 else None}
    m['panicos_recientes'] = panicos_recientes(cl)
    m['peor_panico'] = {f: peor_sector({k: {d: v for d, v in c.items() if d <= f} for k, c in cl.items()}) for f, *_ in m['panicos_recientes']}   # el sector se elige el día del pánico, como en el entrenamiento
    m['peor_sector'] = peor_sector(cl)
    m['racha'] = sum(1 for k in range(1, min(len(spy), 6)) if spy[-k] < spy[-k - 1]) if len(spy) > 6 else None
    if m['racha'] is not None:                                            # días seguidos a la baja contando desde el último
        n = 0
        for k in range(1, len(spy)):
            if spy[-k] < spy[-k - 1]: n += 1
            else: break
        m['racha'] = n
    for s, k in (('CL=F', 'oil_1d'), ('ZW=F', 'trigo_1d'), ('ZC=F', 'maiz_1d'), ('GC=F', 'oro_1d')):
        m[k] = r(serie(s))
        f = cl.get(FONDO_FUT[k], {})                                    # el fondo, en la misma sesión que el futuro
        fs = [f[x] for x in sorted(f) if x <= max(cl.get(s) or {'': 0})]
        m[k.replace('_1d', '_fondo')] = (fs[-1] / fs[-2] - 1) if len(fs) > 1 and max(f) == max(cl.get(s) or {'': 0}) else None
    sm = cl.get('SMH', {})
    sms = [sm[k] for k in sorted(sm) if k <= sd]
    m['chips_rel'] = (r(sms) - m['spy_1d']) if len(sms) > 1 and m['spy_1d'] is not None and max(sm) == sd else None     # chips de EE. UU. frente al S&P 500, misma sesión
    eu = cl.get('^STOXX50E', {})
    if eu:                                                                # Europa: último día de su sesión y el VIX del cierre de Wall Street ANTERIOR a ese día (el miedo que había al abrir Europa)
        fe = max(eu)
        m['eu_fecha'] = fe
        m['eu_1d'] = r(serie('^STOXX50E'))
        ib = cl.get('^IBEX', {})
        ibs = [ib[k] for k in sorted(ib) if k <= fe] if ib else []
        m['ibex_1d'] = r(ibs) if ibs else None
        for k, x in (('eu', serie('^STOXX50E')), ('ibex', ibs)):                # racha de tres días a la baja y lo que suma
            m[k + '_3d'] = r(x, 3) if len(x) > 3 else None
            m[k + '_racha3'] = len(x) > 3 and all(x[-j] < x[-j - 1] for j in (1, 2, 3))
        vx = cl.get('^VIX', {})
        prev = [k for k in sorted(vx) if k < fe]
        m['eu_vix_prev'] = vx[prev[-1]] if prev else None
    return m


def reglas(m: Dict[str, Optional[float]], movers: List[tuple], recientes: List[tuple] = (), hund: List[tuple] = ()) -> List[str]:
    """Traduce las condiciones del día a las lecciones de data/ideas_playbook.json que hay que tener en cuenta. Pura: sin red.
    movers: (valor, % de hoy[, % de sus competidoras frente al S&P 500 en la misma sesión]). recientes: caídas ≥ 10 % con miedo alto de las últimas sesiones (ver `eventos`)."""
    out: List[str] = []
    v, vp_ = m.get('vix'), m.get('vix_prev')
    alto = vp_ is not None and vp_ >= 28
    if v is not None and v >= 28:
        out.append(f'Miedo alto (VIX {v:.1f}): revisa los descartes de «comprar la caída», «comprar al castigado» y «competidoras castigadas» de hoy y de la última semana (lecciones «miedo» y «ventana»). Sigue siendo «no» si la caída es por un problema propio grave y confirmado.')
    ps = m.get('peor_sector')
    veh = ('IDEA de pánico con miedo alto: comprar ' + (f'el sector no tecnológico más castigado del mes, {ps[1]} ({ps[0]}, {ps[2]:+.1f} % frente al S&P 500 en 20 sesiones: +10,9 % sobre lo normal a 60 sesiones), ' if ps else '')
           + 'el Nasdaq-100 (+8,2 %) o los semiconductores')
    s1 = m.get('spy_1d')
    if s1 is not None and s1 <= -0.02:
        out.append(f'S&P 500 {100 * s1:+.1f} % con el VIX previo en {vp_:.1f}: ' + (veh + ' (lección «panico»).' if alto else 'caída del 2 % sin miedo alto: no es idea (lección «panico»).'))
    s3, ra = m.get('spy_3d'), m.get('racha')
    if s3 is not None and ra is not None and ra >= 3 and s3 <= -0.03:
        out.append(f'Racha de {ra} días a la baja ({100 * s3:+.1f} % en tres sesiones) con el VIX previo en {vp_:.1f}: ' + (veh + ' (lección «panico»).' if alto else 'sin miedo alto la ventaja es pequeña (lección «panico»).'))
    t1, t10 = m.get('tnx_1d'), m.get('tnx_10d')
    if t1 is not None and abs(t1) >= 0.12:
        out.append(f'Bono a 10 años {t1 * 100:+.0f} pb en un día: el beneficiario evidente (bancos, constructoras) ya lo ha recogido (lección «obvio»).')
    if t10 is not None and t10 <= -0.30:
        out.append(f'Bono a 10 años {t10 * 100:+.0f} pb en diez sesiones: pista de constructoras a 60 sesiones (lección «segundo»).')
    roll = []
    def real(k, nom):
        """¿El movimiento del futuro es real? Si su fondo cotizado se mueve menos de la mitad, es un cambio de contrato del continuo de Yahoo."""
        x, f = m.get(k), m.get(k.replace('_1d', '_fondo'))
        if x is None or f is None or abs(f) >= abs(x) / 2:
            return True
        roll.append(f'{nom} {100 * x:+.1f} % en el futuro continuo, pero su fondo ({FONDO_FUT[k]}) solo {100 * f:+.1f} %: probable cambio de contrato, no un movimiento real. No se atiende.')
        return False
    o = m.get('oil_1d')
    if o is not None and abs(o) >= 0.04 and real('oil_1d', 'Petróleo'):
        out.append(f'Petróleo {100 * o:+.1f} %: no comprar aerolíneas ni petroleras por el movimiento en sí (lección «obvio»); solo cuenta si hay un hecho duradero detrás (lección «estructural»).')
    for k, nom in (('trigo_1d', 'Trigo'), ('maiz_1d', 'Maíz')):
        x = m.get(k)
        if x is not None and x >= 0.04 and real(k, nom):
            out.append(f'{nom} {100 * x:+.1f} %: pista de fertilizantes (lección «segundo»).')
    g = m.get('oro_1d')
    if g is not None and abs(g) >= 0.02 and real('oro_1d', 'Oro'):
        out.append(f'Oro {100 * g:+.1f} %: las mineras lo recogen el mismo día (lección «obvio»).')
    out += roll
    for mv in movers:
        sym, ch = mv[0], mv[1]
        pm = mv[2] if len(mv) > 2 else None
        comp = '' if pm is None else f' Sus competidoras, {pm:+.1f} % frente al S&P 500 en la misma sesión.'
        if ch <= -10:
            t = ('IDEA de castigo con miedo alto (lección «miedo»): comprar la caída salvo un problema propio grave y confirmado (escándalo, fraude, investigación, quiebra). '
                 'No encontrar el motivo NO es un problema propio: la cifra no filtra por motivo.' if alto else
                 'gigante caído sin miedo alto: no se compra, esté cerca o lejos de máximos y caiga sola o con su sector (lección «caido»); tampoco sus competidoras europeas, que en calma siguen peor (−1,3 % a 60 sesiones, lección «europa»).')
            if pm is None:
                t += ' Mira si sus competidoras suben ≥ 2 % hoy (lección «rival»).'
            elif pm >= 2:
                t += comp + ' IDEA de trasvase de negocio (lección «rival»): comprar las competidoras, a 90 sesiones.'
            elif pm <= -3 and not alto:
                t += comp + ' Cae todo el subsector: solo si el motivo es una norma o una sanción hay pista («norma», pocos casos); un sector castigado en calma, sin más, no se recupera.'
            else:
                t += comp
            out.append(f'{sym} {ch:+.1f} %: ' + t)
        elif ch >= 10:
            if pm is None:
                t = 'si sus competidoras caen hoy ≥ 1 %, ' + ('IDEA: comprarlas (lecciones «contagio» y «miedo»).' if alto else 'sin miedo alto no es idea (lección «contagio»).') + ' Si están quietas, no se compran por contagio.'
            elif pm <= -1:
                t = comp.strip() + (' IDEA: competidoras castigadas con miedo alto, comprarlas (lecciones «contagio» y «miedo»).' if alto else ' Castigo a las competidoras sin miedo alto: no es idea (lección «contagio»).')
            else:
                t = comp.strip() + ' No se compran por contagio (lección «contagio»).'
            out.append(f'{sym} {ch:+.1f} %: ' + t)
    for sym, f, ch, vx, k in recientes:
        out.append(f'Ventana abierta: {sym} cayó un {abs(ch):.1f} % el {f} con el VIX previo en {vx:.1f} (hace {k} sesiones). Aún es IDEA de castigo con miedo alto salvo un problema propio grave '
                   '(lecciones «miedo» y «ventana»): entrar hasta una semana tarde no le ha quitado la ventaja.')
    if alto and hund:                                                     # en calma, una grande hundida en un mes sigue cayendo («caido»): no se avisa
        out.append('Con el miedo alto, grandes hundidas un 20 % o más frente al S&P 500 en un mes: ' + ', '.join(f'{s_} {x:+.0f} %' for s_, x in hund[:12])
                   + '. Comprarlas ha dado +8,5 % a 60 sesiones (lección «miedo»), salvo un problema propio grave y confirmado: mira cuáles NO son tecnológicas.')
    for f, r, vx, k in m.get('panicos_recientes') or []:
        pp = (m.get('peor_panico') or {}).get(f)                          # el sector más castigado el DÍA DEL PÁNICO (el de hoy puede ser otro: no es lo que se midió)
        out.append(f'Ventana abierta: pánico con miedo alto el {f} (S&P 500 {r:+.1f} %, VIX previo {vx:.1f}, hace {k} sesiones). Aún es IDEA (lecciones «panico» y «ventana»): '
                   + (f'el sector no tecnológico más castigado del mes ese día fue {pp[1]} ({pp[0]}, {pp[2]:+.1f} % frente al S&P 500 en 20 sesiones), que comprado hasta 10 sesiones después ha dado +11,0 % sobre lo normal a 60 sesiones; o el Nasdaq-100 (+7,8 %). ' if pp else 'el Nasdaq-100. ') + 'Si ya hay una idea de pánico abierta con ese mismo vehículo, no se repite.')
    return out


def reglas_europa(m: Dict, movers: List[tuple], hund: List[tuple] = ()) -> List[str]:
    """Lo mismo para Europa y España (lección «europa»): el miedo que cuenta es el VIX del cierre de Wall Street anterior a la sesión europea. Pura: sin red.
    movers: (valor, % de la sesión[, % de sus competidoras del mismo sector frente al Euro Stoxx 50]). hund: (valor, % frente al Euro Stoxx 50 en 20 sesiones)."""
    out: List[str] = []
    vp_ = m.get('eu_vix_prev')
    alto = vp_ is not None and vp_ >= 28
    fe = m.get('eu_fecha') or ''
    idx_ = ' El vehículo es el índice: en Europa, el sector más castigado del mes no ha rebotado más que el resto (−2,9 %).'
    for k, nom in (('eu_1d', 'Euro Stoxx 50'), ('ibex_1d', 'Ibex 35')):
        x = m.get(k)
        if x is not None and x <= -0.02:
            out.append(f'Europa ({fe}): {nom} {100 * x:+.1f} % con el VIX previo en {"—" if vp_ is None else f"{vp_:.1f}"}: ' + (f'IDEA de pánico con miedo alto en Europa: comprar el {nom} (lección «europa»).' + idx_ if alto else 'caída del 2 % sin miedo alto: no es idea (lección «europa»).'))
    for k, nom in (('eu', 'Euro Stoxx 50'), ('ibex', 'Ibex 35')):
        x3 = m.get(k + '_3d')
        if m.get(k + '_racha3') and x3 is not None and x3 <= -0.03 and (m.get(k + '_1d') or 0) > -0.02:
            out.append(f'Europa ({fe}): {nom}, tres días seguidos a la baja ({100 * x3:+.1f} %) con el VIX previo en {"—" if vp_ is None else f"{vp_:.1f}"}: ' + (f'IDEA de pánico con miedo alto en Europa: comprar el {nom} (lección «europa»).' if alto else 'sin miedo alto no es idea (lección «europa»).'))
    cr = m.get('chips_rel')
    if cr is not None and cr <= -0.04:
        out.append(f'Chips de EE. UU. {100 * cr:+.1f} % frente al S&P 500: no comprar ASML ni Infineon por contagio; en Europa siguen peor después (lección «europa»).')
    s1, us_alto = m.get('spy_1d'), m.get('vix_prev') is not None and m['vix_prev'] >= 28
    if s1 is not None and s1 <= -0.02 and us_alto:
        out.append('Wall Street −2 % con el miedo alto: también es IDEA en Europa, comprando el Euro Stoxx 50 o el Ibex 35 en la apertura europea siguiente (lección «europa»).' + idx_)
    grandes_eu = set(europa.EURO) | set(europa.ES)
    for mv in movers:
        sym, ch = mv[0], mv[1]
        pm = mv[2] if len(mv) > 2 else None
        comp = '' if pm is None else f' Sus competidoras, {pm:+.1f} % frente al Euro Stoxx 50 en la misma sesión.'
        if ch <= -10:
            t = ('con miedo alto, revisar como castigo excesivo si NO es un problema propio, igual que en EE. UU. (lecciones «miedo» y «europa»).' if alto else
                 'gigante caído sin miedo alto: no se compra (lecciones «caido» y «europa»).')
            if alto and sym not in grandes_eu:
                t += ' Ojo: fuera de las grandes de la zona euro y del Ibex solo funcionó hasta 2013; desde 2014, −4,9 % a 60 sesiones (25 casos). No basta el miedo.'
            if pm is not None and pm >= 2:
                t += comp + ' En Europa el trasvase a las competidoras no se ha sostenido (20 casos, no aguanta desde 2014): no es idea por sí solo.'
            elif pm is not None:
                t += comp
            out.append(f'Europa ({fe}): {sym} {ch:+.1f} %: ' + t)
        elif ch >= 10:
            out.append(f'Europa ({fe}): {sym} {ch:+.1f} %: no se persigue el salto (lección «europa»); si sus competidoras caen hoy, solo es idea con miedo alto (lección «contagio»).' + comp)
    if alto and hund:                                                     # en calma, la europea hundida en un mes sigue cayendo (−1,6 %): no se avisa
        out.append(f'Europa ({fe}): con el miedo alto, valores hundidos un 20 % o más frente al Euro Stoxx 50 en un mes: ' + ', '.join(f'{s_} {x:+.0f} %' for s_, x in hund[:12])
                   + '. Comprarlos ha dado +4,2 % a 60 sesiones sobre las grandes europeas (533 casos, en las dos mitades; lección «europa»), salvo un problema propio grave y confirmado.')
    return out


def _cambio(sym: str) -> Optional[tuple]:
    """(fecha de la última barra, % frente al cierre anterior) con la barra de hoy aunque la sesión no haya terminado."""
    b = _raw(sym, '5d')
    if b is None or len(b['c']) < 2:
        return None
    return datetime.fromtimestamp(int(b['t'][-1]), timezone.utc).strftime('%Y-%m-%d'), 100 * (float(b['c'][-1]) / float(b['c'][-2]) - 1)


def movers_vivos(syms: List[str], fecha: Optional[str] = None, umbral: float = 10.0) -> List[tuple]:
    """Valores que se mueven un 10 % o más en su última sesión (si `fecha`, solo los de esa sesión: lo demás es un dato viejo)."""
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=8) as ex:
        res = list(ex.map(_cambio, syms))
    return [(s, round(x[1], 1)) for s, x in zip(syms, res) if x and (fecha is None or x[0] == fecha) and abs(x[1]) >= umbral]


def grandes(cache: str = '.cache/ideas', out: str = 'data', n: int = 300, k: int = 8) -> Dict:
    """Las grandes de EE. UU. que vigila el entrenamiento (las n con más dinero negociado, mediana de 60 sesiones) y, para cada una, hasta k competidoras de su misma
    subindustria, de más a menos negociadas. Sale de la caché del entrenamiento; se rehace con él (python -m vp.ideas grandes). Las alertas la usan para ver caídas
    y saltos del 10 % fuera de la lista del escaneo y para medir solas a las competidoras («rival», «contagio»)."""
    uni = json.load(open(os.path.join(cache, 'universe.json'), encoding='utf-8'))
    dv: Dict[str, float] = {}
    for s_, u in uni.items():
        p_ = os.path.join(cache, 'px', s_ + '.json')
        if not u.get('sub') or not os.path.exists(p_):
            continue
        j = json.load(open(p_))
        x = sorted(c * v for c, v in zip(j['c'][-60:], j['v'][-60:]) if c and v)
        if len(x) >= 30:
            dv[s_] = x[len(x) // 2]
    orden = sorted(dv, key=lambda s_: -dv[s_])
    subs: Dict[str, List[str]] = {}
    for s_ in orden:
        subs.setdefault(uni[s_]['sub'], []).append(s_)
    G = {'generado': datetime.now(timezone.utc).strftime('%Y-%m-%d'), 'nota': f'Las {n} grandes de EE. UU. por dinero negociado y sus competidoras de la misma subindustria.',
         'valores': {s_: {'sub': uni[s_]['sub'], 'competidoras': [p_ for p_ in subs[uni[s_]['sub']] if p_ != s_][:k]} for s_ in orden[:n]}}
    json.dump(G, open(os.path.join(out, 'ideas_grandes.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f"grandes: {len(G['valores'])} valores con competidoras · data/ideas_grandes.json")
    return G


def eventos(S: Dict[str, Dict[str, float]], comp: Dict[str, List[str]], vix: Dict[str, float], umbral: float = 10.0, n: int = VENTANA_CAIDA) -> tuple:
    """Pura. S: cierres por fecha de cada valor y del SPY (la última sesión del SPY es «hoy»). comp: competidoras de cada valor.
    Devuelve (movers, recientes):
      movers: (valor, % de hoy, % medio de sus competidoras frente al S&P 500 hoy, o None) para |%| ≥ umbral;
      recientes: (valor, fecha, %, VIX previo, sesiones desde entonces) para las caídas ≥ umbral de las n sesiones anteriores con el VIX previo ≥ 28 y el S&P 500
      sin caer un 2 % ese día (como en el entrenamiento: ese día manda «panico»)."""
    ds = sorted(S.get('SPY') or {})
    if len(ds) < 2:
        return [], []
    def ch(sym, j):
        c = S.get(sym) or {}
        return 100 * (c[ds[j]] / c[ds[j - 1]] - 1) if ds[j] in c and ds[j - 1] in c and c[ds[j - 1]] else None
    def vprev(j):
        pv = [x for x in sorted(vix) if x < ds[j]]
        return vix[pv[-1]] if pv else None
    hoy, sp = len(ds) - 1, ch('SPY', len(ds) - 1)
    movers, recientes = [], []
    for sym in S:
        if sym == 'SPY':
            continue
        x = ch(sym, hoy)
        if x is not None and abs(x) >= umbral:
            ps = [y for y in (ch(p_, hoy) for p_ in comp.get(sym, [])) if y is not None]
            movers.append((sym, round(x, 1), round(sum(ps) / len(ps) - sp, 1) if len(ps) >= 2 and sp is not None else None))
        for k in range(1, n + 1):
            j = hoy - k
            if j < 1:
                break
            x, v, s0 = ch(sym, j), vprev(j), ch('SPY', j)
            if x is not None and x <= -umbral and v is not None and v >= 28 and s0 is not None and s0 > -2:
                recientes.append((sym, ds[j], round(x, 1), v, k))
                break
    return sorted(movers, key=lambda t: t[1]), sorted(recientes, key=lambda t: t[4])


def hundidas(S: Dict[str, Dict[str, float]], n: int = 20, umbral: float = -20.0) -> List[tuple]:
    """Pura. Valores que se han quedado `umbral` % o más por detrás del S&P 500 en las últimas n sesiones: (valor, % frente al S&P 500)."""
    ds = sorted(S.get('SPY') or {})
    if len(ds) <= n:
        return []
    a, z = ds[-1 - n], ds[-1]
    sp = S['SPY'][z] / S['SPY'][a] - 1
    out = []
    for sym, c in S.items():
        if sym != 'SPY' and a in c and z in c and c[a]:
            x = 100 * (c[z] / c[a] - 1 - sp)
            if x <= umbral:
                out.append((sym, round(x, 1)))
    return sorted(out, key=lambda t: t[1])


def _cierres(sym: str) -> Dict[str, float]:
    """Cierres de tres meses, con la barra de hoy si Wall Street está abierto."""
    b = _raw(sym, '3mo')
    if b is None:
        return {}
    return {datetime.fromtimestamp(int(t), timezone.utc).strftime('%Y-%m-%d'): float(c) for t, c in zip(b['t'], b['c'])}


def movers_grandes(out: str = 'data') -> Optional[tuple]:
    """(movers, recientes, hundidas) de EE. UU. sobre las grandes del entrenamiento y la lista del escaneo, con sus competidoras. None si no hay precios."""
    from concurrent.futures import ThreadPoolExecutor
    try:
        G = json.load(open(f'{out}/ideas_grandes.json', encoding='utf-8'))['valores']
    except (OSError, ValueError, KeyError):
        G = {}
    try:
        esc = [x['sym'] for x in json.load(open(f'{out}/index.json', encoding='utf-8'))['symbols']]
    except (OSError, ValueError, KeyError):
        esc = []
    syms = list(dict.fromkeys(['SPY', '^VIX'] + list(G) + esc))
    with ThreadPoolExecutor(max_workers=8) as ex:
        S = dict(zip(syms, ex.map(_cierres, syms)))
    if not S.get('SPY'):
        return None
    vix = S.pop('^VIX', {})
    comp = {s_: g['competidoras'] for s_, g in G.items()}
    hun = hundidas({k: v for k, v in S.items() if k == 'SPY' or k in G})
    mv, rec = eventos(S, comp, vix)
    falta = sorted({p_ for m_ in mv for p_ in comp.get(m_[0], []) if p_ not in S})      # competidoras fuera de la lista: se piden solo si hace falta
    if falta:
        with ThreadPoolExecutor(max_workers=8) as ex:
            S.update(dict(zip(falta, ex.map(_cierres, falta))))
        mv, rec = eventos(S, comp, vix)
    return mv, rec, hun


def movers_europa() -> Optional[tuple]:
    """(movers, hundidas) de Europa sobre las grandes de la zona euro, el Ibex y la ampliación (europa.AMPLIA), con sus competidoras del mismo sector
    y frente al Euro Stoxx 50 (el entrenamiento mide frente a la media de las grandes europeas, que se le parece). None si no hay precios."""
    from concurrent.futures import ThreadPoolExecutor
    syms = list(dict.fromkeys(['^STOXX50E'] + europa.EURO + europa.ES + europa.AMPLIA))
    with ThreadPoolExecutor(max_workers=8) as ex:
        S = dict(zip(syms, ex.map(_cierres, syms)))
    S['SPY'] = S.pop('^STOXX50E')                                         # `eventos` y `hundidas` miden frente a la clave 'SPY'
    if not S['SPY']:
        return None
    sec, misma = europa.SECTOR, europa.MISMA
    comp = {s_: [p_ for p_ in S if p_ not in ('SPY', s_) and sec.get(p_) and sec.get(p_) == sec.get(s_) and misma.get(p_) != s_ and misma.get(s_) != p_] for s_ in S if s_ != 'SPY'}
    mv, _ = eventos(S, comp, {})
    return mv, hundidas(S)


ULTIMAS_METRICAS: Dict = {}


def alertas(out: str = 'data', vivo: Optional[bool] = None) -> List[str]:
    """Alertas del día. Si Wall Street está en plena sesión (o con `vivo`), con el precio del momento: la barra de hoy entra aunque no haya cerrado, y las caídas o saltos del 10 % se
    miran ahora mismo en los valores del escaneo, no en los de la madrugada. Fuera de sesión, con el último cierre. Europa siempre con su última sesión (la de hoy si está abierta)."""
    vivo = sesion_abierta() if vivo is None else vivo
    cl = {s: closes(s, vivo) for s in WATCH}
    cl.update({s: closes(s, True) for s in europa.IDX})
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=8) as ex:                         # fondos de sector, para el vehículo del pánico (lección «panico»)
        cl.update(dict(zip(FONDOS_SECTOR, ex.map(_cierres, FONDOS_SECTOR))))
    recientes: List[tuple] = []
    hund: List[tuple] = []
    try:
        mg = movers_grandes(out)
    except Exception:                                                     # sin la lista de grandes o sin red: como antes, solo con la lista del escaneo
        mg = None
    if mg is not None:
        movers, recientes, hund = mg
    else:
        try:
            uni = [x['sym'] for x in json.load(open(f'{out}/index.json', encoding='utf-8'))['symbols']]
            if vivo:
                hoy = max(cl.get('SPY') or {'': 0})
                movers = movers_vivos(uni, hoy)
            else:
                movers = [(x['sym'], float(x['chg'])) for x in json.load(open(f'{out}/index.json', encoding='utf-8'))['symbols'] if x.get('chg') is not None and abs(float(x['chg'])) >= 10]
        except (OSError, ValueError, KeyError):
            movers = []
    m = metricas(cl)
    global ULTIMAS_METRICAS
    ULTIMAS_METRICAS = dict(m)                                            # para el termómetro de la web (main lo guarda en ideas_track.json)
    mov_eu, hun_eu = [], []
    if m.get('eu_fecha'):
        try:
            me = movers_europa()
        except Exception:                                                 # sin red: como antes, solo las grandes y sin competidoras
            me = None
        mov_eu, hun_eu = me if me is not None else (movers_vivos(europa.EURO + europa.ES, m.get('eu_fecha')), [])
    al = reglas(m, movers, recientes, hund) + reglas_europa(m, mov_eu, hun_eu)
    from zoneinfo import ZoneInfo
    sp, hoy_ny = max(cl.get('SPY') or {'—': 0}), datetime.now(ZoneInfo('America/New_York')).strftime('%Y-%m-%d')
    print('ALERTAS DE HOY (cada una se atiende en la edición: en una idea, un descarte o un cambio)')
    print(('   precios: Wall Street EN VIVO (sesión de hoy, ' + sp + ', sin cerrar: el cierre aún no es definitivo)') if vivo and sp == hoy_ny else ('   precios: último cierre de Wall Street (' + sp + ')' + (' · hoy aún no ha abierto' if vivo else '')), '· Europa: sesión del', m.get('eu_fecha') or '—')
    for a in al or ['Ninguna condición del entrenamiento activada hoy.']:
        print(' · ' + a)
    print('   métricas: ' + ', '.join(f'{k}={v:.4f}' if isinstance(v, float) else f'{k}={v}' for k, v in m.items()))
    return al


# ── barrido y mapa de todos los sectores: pistas para buscar ideas, cada una dentro de su tema de fondo ──
SECTORES_US = {                                                           # sector: (fondo del sector, valores grandes)
    'salud': ('XLV', 'UNH LLY JNJ MRK ABBV PFE TMO ISRG CVS HUM ELV'),
    'biotecnología': ('XBI', 'AMGN GILD VRTX REGN BIIB MRNA'),
    'energía': ('XLE', 'XOM CVX COP SLB EOG OXY'),
    'bancos': ('XLF', 'JPM BAC WFC C GS MS'),
    'bancos regionales': ('KRE', ''),
    'seguros': ('KIE', 'PGR TRV CB ALL'),
    'industria': ('XLI', 'CAT DE GE HON UNP'),
    'defensa': ('ITA', 'LMT RTX NOC GD LHX'),
    'aerolíneas y viajes': ('JETS', 'DAL UAL AAL LUV BKNG MAR'),
    'transporte': ('IYT', 'UPS FDX CSX ODFL'),
    'consumo': ('XLY', 'HD LOW NKE MCD SBUX TGT'),
    'alimentación y básicos': ('XLP', 'PG KO PEP WMT COST MDLZ'),
    'eléctricas': ('XLU', 'NEE DUK SO CEG VST'),
    'materiales y minas': ('XLB', 'LIN FCX NEM NUE DOW'),
    'agricultura y fertilizantes': ('MOO', 'MOS CF NTR ADM'),
    'constructoras': ('XHB', 'DHI LEN PHM'),
    'inmobiliario': ('XLRE', 'PLD AMT EQIX O'),
    'medios y telecos': ('XLC', 'DIS CMCSA T VZ'),
}


SECTORES_TEC_US = {                                                       # la tecnología va aparte: el barrido la recorre igual, pero el titular del día ya mira ahí
    'tecnología': ('XLK', 'AAPL MSFT ORCL CRM ADBE IBM'),
    'chips': ('SMH', 'NVDA AVGO AMD MU AMAT LRCX'),
    'software': ('IGV', 'NOW PLTR INTU PANW CRWD'),
}


def regiones() -> Dict[str, Dict[str, tuple]]:
    """Todos los sectores que se siguen, por región: {región: {sector: (fondo o None, [valores])}}. Europa no tiene fondo por sector: se usa la media de sus valores."""
    us = {s: (e, vs.split()) for s, (e, vs) in {**SECTORES_US, **SECTORES_TEC_US}.items()}
    eu: Dict[str, tuple] = {}
    for sym, sec in europa.SECTOR.items():
        eu.setdefault(sec, (None, []))[1].append(sym)
    return {'EE. UU.': us, 'Europa': eu}


def claves_sector() -> List[str]:
    """Clave de cada sector seguido, «región:sector» (p. ej. «Europa:defensa»). Cada una debe pertenecer al menos a un tema de fondo."""
    return [f'{r}:{s}' for r, secs in regiones().items() for s in secs]


def tema_de(temas: List[Dict]) -> Dict[str, List[str]]:
    """{clave de sector: [ids de los temas que lo explican]}. Pura."""
    m: Dict[str, List[str]] = {}
    for t in temas:
        for k in t.get('sectores', []):
            m.setdefault(k, []).append(t['id'])
    return m


def sin_tema(temas: List[Dict]) -> List[str]:
    """Sectores seguidos que ningún tema de fondo explica (deben ser cero)."""
    m = tema_de(temas)
    return [k for k in claves_sector() if k not in m]


def _rets(sym: str) -> Optional[Dict[str, float]]:
    """Variación de 1, 5 y 20 sesiones con la barra de hoy si la hay (%)."""
    b = _raw(sym, '6mo')
    if b is None:
        return None
    c = [float(x) for x in b['c'] if x]
    if len(c) < 22:
        return None
    r = {'d1': 100 * (c[-1] / c[-2] - 1), 'd5': 100 * (c[-1] / c[-6] - 1), 'd20': 100 * (c[-1] / c[-21] - 1)}
    if len(c) >= 61:
        r['d60'] = 100 * (c[-1] / c[-61] - 1)
    return r


def filas_mapa(R: Dict[str, Optional[Dict[str, float]]], temas: List[Dict]) -> List[Dict]:
    """Cada sector seguido frente a su índice (S&P 500 o Euro Stoxx 50) a 1, 5, 20 y 60 sesiones, con sus temas y sus valores que más se mueven. Pura: sin red."""
    tm, out = tema_de(temas), []
    for reg, secs in regiones().items():
        b = R.get('SPY' if reg == 'EE. UU.' else '^STOXX50E')
        if not b:
            continue
        for s, (e, vs) in secs.items():
            if e:
                r = R.get(e)
            else:
                ok = [R[v] for v in vs if R.get(v)]
                r = {k: sum(x[k] for x in ok) / len(ok) for k in ('d1', 'd5', 'd20', 'd60') if ok and all(k in x for x in ok)} if ok else None
            rel = {k: round(r[k] - b[k], 2) for k in ('d1', 'd5', 'd20', 'd60') if r and k in r and k in b}
            mov = sorted(((v, round(R[v]['d5'] - b['d5'], 2)) for v in vs if R.get(v)), key=lambda t: -abs(t[1]))[:3]
            out.append({'clave': f'{reg}:{s}', 'region': reg, 'sector': s, 'fondo': e, 'rel': rel, 'temas': tm.get(f'{reg}:{s}', []), 'mueven': mov})
    return out


def mapa(out: str = 'data') -> Optional[Dict]:
    """Escribe data/ideas_mapa.json: todos los sectores de EE. UU. y Europa frente a su índice y el tema de fondo que explica cada uno."""
    from concurrent.futures import ThreadPoolExecutor
    D = json.load(open(f'{out}/ideas.json', encoding='utf-8'))
    syms = ['SPY', '^STOXX50E'] + sorted({x for secs in regiones().values() for e, vs in secs.values() for x in ([e] if e else []) + vs})
    with ThreadPoolExecutor(max_workers=8) as ex:
        R = dict(zip(syms, ex.map(_rets, syms)))
    if not R.get('SPY'):
        print('mapa de sectores: sin precios')
        return None
    M = {'generado': int(time.time()), 'filas': filas_mapa(R, D.get('temas', []))}
    json.dump(M, open(f'{out}/ideas_mapa.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    falta = sin_tema(D.get('temas', []))
    print(f"mapa de sectores: {len(M['filas'])} sectores" + (' · SECTORES SIN TEMA: ' + ', '.join(falta) if falta else ' · todos con su tema de fondo'))
    return M


def pistas(filas: List[Dict], bench: Dict[str, float], region: str = 'EE. UU.', alto: bool = False) -> List[tuple]:
    """Pistas (fuerza, texto) a partir de cómo se mueven los sectores y sus valores frente al índice. Pura: sin red. `alto`: el VIX está en 28 o más.
    No son ideas por sí solas: dicen dónde buscar el hecho y qué lección lo juzga, con la cifra del entrenamiento (grupo «Revisión del diseño · sectores y valores»)."""
    out: List[tuple] = []
    eu = region != 'EE. UU.'                                              # Europa tiene cifras propias (grupo «Revisión del diseño · Europa»)
    for f in filas:
        s, r = f['sector'], f.get('ret')
        rel = {k: r[k] - bench[k] for k in ('d1', 'd5', 'd20')} if r else None
        if rel:
            if rel['d1'] <= -3:
                out.append((abs(rel['d1']), f'{region} · {s}: {rel["d1"]:+.1f} % en la última sesión frente al índice. Busca la causa: si es una norma o sanción concreta, «norma»; un arancel, «aranceles». '
                            + ('En Europa, un sector castigado así no se ha recuperado por sí solo (608 casos, +0,6 % a 60 sesiones).' if eu else
                               'Con el miedo alto, comprar el fondo del sector castigado ha dado algo (+2,5 % a 60 sesiones, en las dos mitades).' if alto else 'Sin norma detrás y sin miedo alto, un sector castigado no rebota (571 casos, −0,1 %).')))
            elif rel['d5'] <= -5:
                out.append((abs(rel['d5']), f'{region} · {s}: {rel["d5"]:+.1f} % en cinco sesiones frente al índice. ¿Hay una norma o sanción concreta detrás («norma»)? Si no, no es idea.'))
            if rel['d20'] <= -10:
                out.append((abs(rel['d20']) / 2, f'{region} · {s}: {rel["d20"]:+.1f} % en veinte sesiones frente al índice. '
                            + (('En Europa no rebota por sí solo ni con el miedo alto (+1,1 % a 60 sesiones, 129 casos, no se sostiene desde 2014): hace falta un hecho («norma», «estructural»).' if alto else 'En Europa no rebota por sí solo (+0,2 % a 60 sesiones, 277 casos): hace falta un hecho («norma», «estructural»).') if eu else
                               'IDEA con el miedo alto: comprar el fondo del sector castigado del mes ha dado +2,9 % a 60 sesiones, en las dos mitades (lección «miedo»).' if alto else 'En calma no rebota por sí solo: hace falta un hecho («norma», «estructural»).')))
            if rel['d1'] >= 3:
                out.append((rel['d1'], f'{region} · {s}: {rel["d1"]:+.1f} % en la última sesión frente al índice. Un salto así, sin más, no sigue (en calma, −1,1 % a 60 sesiones{" en EE. UU." if eu else ""}): solo cuenta si es un hecho consumado que cambia lo que ganarán («estructural»).'))
            elif rel['d20'] >= 8:
                out.append((rel['d20'] / 4, f'{region} · {s}: {rel["d20"]:+.1f} % en veinte sesiones frente al índice. La fuerza de un sector no continúa por sí sola (894 casos de EE. UU., −0,7 % a 60 sesiones; ni con 3, 6 o 12 meses de subida, lección «tendencia»): ya está en el precio. Di a qué tema de fondo pertenece y qué hecho nuevo sería idea («estructural», solo al día siguiente).'))
        sd1 = rel['d1'] if rel else 0.0
        for v, x in f.get('valores', []):
            if not x:
                continue
            vr = x['d1'] - bench['d1']
            if vr <= -7 and vr - sd1 <= -5:
                out.append((abs(vr), f'{region} · {v} ({s}) {x["d1"]:+.1f} % en la última sesión, mucho peor que su sector: '
                            + ('en Europa el trasvase a las competidoras no se ha sostenido (20 casos): no es idea por sí solo. ' if eu else '¿suben sus competidoras («rival»: fuera de la tecnología, +6,2 % a 60 sesiones, en las dos mitades)? ')
                            + ('Con miedo alto, comprar la caída es IDEA salvo problema propio grave («miedo»).' if alto else 'Sin miedo alto, la caída no se compra («caido»).')))
            elif vr >= 7 and vr - sd1 >= 5:
                out.append((vr, f'{region} · {v} ({s}) {x["d1"]:+.1f} % en la última sesión: ¿hay un hecho duradero («estructural»)? Sus competidoras castigadas solo se compran con miedo alto («contagio»).'))
            elif x['d20'] - bench['d20'] <= -20:
                out.append((abs(x['d20'] - bench['d20']) / 2, f'{region} · {v} ({s}) {x["d20"]:+.1f} % en veinte sesiones: '
                            + (('IDEA con el miedo alto: una europea hundida un 20 % en un mes ha dado +4,2 % a 60 sesiones sobre las grandes europeas (533 casos, en las dos mitades), salvo problema propio grave («miedo», «europa»).' if alto else 'en calma sigue cayendo (−1,6 % a 60 sesiones en 595 casos europeos): no se compra salvo una norma concreta («norma»).') if eu else
                               'IDEA con el miedo alto: una grande hundida un 20 % en un mes ha dado +8,5 % a 60 sesiones, salvo problema propio grave («miedo»).' if alto else 'en calma sigue cayendo (−2,0 % a 60 sesiones en 1.263 casos): no se compra salvo una norma concreta («norma»).')))
    return sorted(out, key=lambda t: -t[0])


def barrido(n: int = 15, out: str = 'data') -> List[str]:
    """Recorre todos los sectores, en EE. UU. y en Europa (la tecnología también), y escribe las pistas más fuertes del día con el tema de fondo
    al que pertenece cada una. Cada pista se atiende en la edición (idea, descarte o «no hay hecho detrás») junto con las alertas."""
    from concurrent.futures import ThreadPoolExecutor
    RG = regiones()
    syms = ['SPY', '^STOXX50E'] + sorted({x for secs in RG.values() for e, vs in secs.values() for x in ([e] if e else []) + vs})
    with ThreadPoolExecutor(max_workers=8) as ex:
        R = dict(zip(syms, ex.map(_rets, syms)))
    filas_us = [{'sector': s, 'ret': R.get(e), 'valores': [(v, R.get(v)) for v in vs]} for s, (e, vs) in RG['EE. UU.'].items()]
    filas_eu = []
    for s, (_, vs) in RG['Europa'].items():
        ok = [R[v] for v in vs if R.get(v)]
        avg = {k: sum(x[k] for x in ok) / len(ok) for k in ('d1', 'd5', 'd20')} if ok else None    # Europa: media de los valores del sector (no hay un fondo por sector en la lista)
        filas_eu.append({'sector': s, 'ret': avg, 'valores': [(v, R.get(v)) for v in vs]})
    vx = closes('^VIX')
    alto = bool(vx) and vx[max(vx)] >= 28                                 # el miedo con el que se abrirá la próxima sesión
    try:
        temas = json.load(open(f'{out}/ideas.json', encoding='utf-8')).get('temas', [])
    except Exception:
        temas = []
    tm, nombres = tema_de(temas), {t['id']: t['titulo'] for t in temas}
    P = (pistas(filas_us, R['SPY'], 'EE. UU.', alto) if R.get('SPY') else []) + (pistas(filas_eu, R['^STOXX50E'], 'Europa', alto) if R.get('^STOXX50E') else [])
    P.sort(key=lambda t: -t[0])
    print('BARRIDO DE TODOS LOS SECTORES (pistas, no ideas: cada una se atiende con un hecho o se dice que no lo hay, dentro de su tema de fondo) · VIX ' + (f'{vx[max(vx)]:.1f}' if vx else '—') + (' · MIEDO ALTO' if alto else ''))
    print('   sectores de EE. UU. frente al S&P 500 (1 / 5 / 20 sesiones): ' + ' · '.join(f'{s} {R[e]["d1"] - R["SPY"]["d1"]:+.1f}/{R[e]["d5"] - R["SPY"]["d5"]:+.1f}/{R[e]["d20"] - R["SPY"]["d20"]:+.1f}' for s, (e, _) in RG['EE. UU.'].items() if R.get(e) and R.get('SPY')))
    res = []
    for _, t in P[:n]:
        m = re.match(r'(EE\. UU\.|Europa) · (?:[^ ]+ \(([^)]+)\)|([^:]+):)', t)
        k = f'{m.group(1)}:{m.group(2) or m.group(3)}' if m else ''
        ids = tm.get(k, [])
        t2 = t + (' → tema: ' + '; '.join(nombres[i] for i in ids) if ids else ' → SECTOR SIN TEMA: crea o amplía un tema de fondo')
        res.append(t2)
        print(' · ' + t2)
    if not P:
        print(' · Ningún sector ni valor se sale de lo normal hoy.')
    falta = sin_tema(temas)
    if falta:
        print('   SECTORES SIN TEMA DE FONDO: ' + ', '.join(falta))
    return res


def main(out: str = 'data') -> None:
    ideas = json.load(open(f'{out}/ideas.json', encoding='utf-8'))['ideas']
    syms = sorted({s for i in ideas for s in symbols(i)} | {indice(i) for i in ideas} | {'SPY', '^STOXX50E'})
    cl = {s: closes(s) for s in syms}
    track = {'generado': int(time.time()), 'ideas': {i['id']: score(i, cl) for i in ideas}}
    try:
        track['alertas'] = alertas(out)
        track['metricas'] = {k: v for k, v in ULTIMAS_METRICAS.items() if isinstance(v, (int, float, str)) or v is None}
    except Exception as e:                                                # las alertas nunca deben impedir el marcador
        print(f'alertas no disponibles: {e}')
    json.dump(track, open(f'{out}/ideas_track.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    D = json.load(open(f'{out}/ideas.json', encoding='utf-8'))
    pc = f'{out}/ideas_casos.json'
    prev = json.load(open(pc, encoding='utf-8')) if os.path.exists(pc) else {}
    need = sorted({v for d in D.get('descartes', []) for v in (d.get('valores') or [])} | {v for c in prev.get('casos', []) for v in c['valores']} | set(syms))
    reg = registro(D, prev, {x: bars(x) for x in need})
    reg['generado'] = int(time.time())
    json.dump(reg, open(pc, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    try:
        mapa(out)
    except Exception as e:                                                # el mapa nunca debe impedir el marcador
        print(f'mapa de sectores no disponible: {e}')
    eid = archivar(D, track, out)
    print(f'hemeroteca: edición {eid} guardada')
    for cid in caducadas(D, datetime.now(timezone.utc).strftime('%Y-%m-%d')):
        print(f'¡CADUCADA! {cid}: su disparador no ha saltado a tiempo; ciérrala con motivo «no saltó»')
    print(f"casos propios: {len(reg['casos'])} apuntados · con resultado a 20 sesiones: {reg['resumen']['dadas']['n']} dadas, {reg['resumen']['descartadas']['n']} descartadas")
    for i in ideas:
        r = track['ideas'][i['id']]
        if r['media'] is None or r['spy'] is None:
            print(f"{i['estado']:10s} {i['id']}: sin precios")
        else:
            print(f"{i['estado']:10s} {i['id']}: {r['media']:+.1f}% vs {r['indice']} {r['spy']:+.1f}% (desde {r['desde']}) · " + ' '.join(f"{s} {v['pct']:+.1f}%" for s, v in r['por_valor'].items()))


if __name__ == '__main__':
    if sys.argv[1:2] == ['barrido']:                                         # python -m vp.ideas barrido
        barrido()
    elif sys.argv[1:2] == ['mapa']:                                          # python -m vp.ideas mapa
        mapa()
    elif sys.argv[1:2] == ['grandes']:                                       # python -m vp.ideas grandes (tras reentrenar)
        grandes()
    elif sys.argv[1:2] == ['alertas']:                                       # python -m vp.ideas alertas [vivo|cierre] [carpeta]
        a_ = sys.argv[2:]
        alertas(next((x for x in a_ if x not in ('vivo', 'cierre')), 'data'), True if 'vivo' in a_ else False if 'cierre' in a_ else None)
    else:
        main(*sys.argv[1:2])
