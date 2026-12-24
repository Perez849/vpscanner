"""Respaldo de sesiones estadounidenses completas antes del ajuste por dividendos."""
import json
import math
import urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

NY = ZoneInfo('America/New_York')
FIELDS = ('open', 'high', 'low', 'close', 'volume')


def valid_bar(row):
    o, h, low, c, volume = row
    return (all(math.isfinite(x) and x > 0 for x in row)
            and low <= min(o, c) <= max(o, c) <= h and volume.is_integer())


def daily_bars(symbol):
    """Últimas sesiones regulares, nominales y sin relleno del proveedor."""
    url = f'https://getmarkethistory.com/api/v1/bars/stocks/us/{symbol}/1d'
    request = urllib.request.Request(url, headers={'Accept': 'application/x-ndjson'})
    with urllib.request.urlopen(request, timeout=10) as response:
        payload = response.read(512_001)
    if len(payload) > 512_000:
        raise ValueError('Respuesta diaria demasiado grande')
    result = {}
    for line in payload.splitlines():
        if not line.strip():
            continue
        data = json.loads(line)
        if data['symbol'] != symbol:
            raise ValueError('Símbolo incompatible en Market History')
        if data.get('is_gap') is not False or data.get('gap_fill_method') != 0:
            continue
        stamp = datetime.fromisoformat(data['timestamp'])
        if stamp.tzinfo is None:
            raise ValueError('Sesión sin zona horaria')
        local = stamp.astimezone(NY)
        day = local.date().isoformat()
        if local.weekday() >= 5 or local.hour != 0 or local.minute or day in result:
            raise ValueError('Calendario diario incompatible en Market History')
        row = tuple(float(data[k]) for k in FIELDS)
        if valid_bar(row):
            result[day] = row
    return result


def same_basis(rows, known, first):
    # Un split posterior puede hacer incompatibles los nominales archivados.
    overlap = sorted(day for day in rows if day < first and day in known)[-2:]
    return bool(overlap) and all(abs(rows[d][3] / known[d] - 1) <= .005 for d in overlap)


def recover(symbol, missing, known, archive, anchors):
    first = min(missing)
    saved = {day: table[symbol] for day, table in archive.items() if symbol in table}
    found = {}
    if same_basis(saved, known, first):
        for day in missing.intersection(saved):
            row = saved[day]
            if valid_bar(row[:5]):
                found[day] = (row[:5], row[5], 'archivo')
    pending = missing.difference(found)
    if pending:
        bars = daily_bars(symbol)
        if not same_basis(bars, known, first):
            raise ValueError('Escala o referencia incompatible en Market History')
        for day in pending.intersection(bars):
            row = bars[day]
            # Conservar el cierre nominal ya publicado si la otra fuente
            # confirma la escala y el precio está dentro del rango observado.
            price = anchors.get(day, {}).get(symbol)
            if price is not None:
                if not row[2] <= price <= row[1] or abs(row[3] / price - 1) > .005:
                    raise ValueError(f'Cierre incompatible para {symbol} {day}')
                row = (*row[:3], price, row[4])
            found[day] = (row, None, 'Market History')
    return found


def save_recent(ledger, bars, days):
    """Ventana móvil con OHLCV nominal y distribución de cada sesión cerrada."""
    recent = ledger.setdefault('recentBars', {})
    for day in days[-6:]:
        table = recent.setdefault(day, {})
        for symbol, frame in bars.items():
            row = frame.attrs.get('nominal', {}).get(day)
            if row:
                table.setdefault(symbol, row)
    ledger['recentBars'] = {day: recent[day] for day in days[-6:]}
