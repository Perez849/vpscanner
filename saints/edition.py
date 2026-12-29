"""Publica una edición atómica de investigación. Ejecución desde la raíz."""
from pathlib import Path
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
import json
from morning import publish
import numpy as np
import pandas as pd
from model import H, COST, N, EXPERTS, features, run, analogues
from feed import fetch
from recovery import save_recent
from slots import missed_sessions, HOLIDAYS
from planning import planning
from tracebook import verify
from universe import CONTEXT, UNIVERSE

ROOT = Path(__file__).parent
NY = ZoneInfo('America/New_York')
MAD = ZoneInfo('Europe/Madrid')
MORNING_SIGNALS = ('^N225','ES=F','NQ=F','EURUSD=X')
INTERNATIONAL = MORNING_SIGNALS + ('^STOXX50E','^IBEX','CL=F','BTC-USD')

def encode(obj):
    def cast(x):
        if isinstance(x,np.generic):
            return x.item()
        raise TypeError(type(x))
    return json.dumps(obj,ensure_ascii=False,allow_nan=False,default=cast,separators=(',',':'))

def ledger_update(ledger, bars, ref, date, picks, rows, now, confirmed, route='Adaptativo'):
    dates=bars[ref].index
    positions=ledger.setdefault('positions',[])
    snapshots=ledger.setdefault('snapshots',[])
    if snapshots and date<snapshots[-1]['date']:
        raise ValueError(f"Edición anterior a la ya publicada: {ref} {date}, registro {snapshots[-1]['date']}")
    previous=snapshots[-1] if snapshots and snapshots[-1].get('route')==route else {}
    stamp=now.isoformat(timespec='minutes')
    scores={r['s']:r['score'] for r in rows}
    for r in rows:
        last=previous.get('scores',{}).get(r['s'])
        r['delta']=round(r['score']-last,1) if last is not None else None
    for p in positions:
        if p.get('closed'):
            continue
        p['missing']=True
        t=p['s']
        if t not in bars or p['signal'] not in dates:
            continue
        start=dates.get_loc(p['signal'])+1
        if start>=len(dates):
            p['missing']=False
            continue
        end=min(start+H-1,len(dates)-1)
        if not {dates[start],dates[end]}.issubset(bars[t].index):
            continue
        def pnl(s):
            return bars[s].loc[dates[end],'c']/bars[s].loc[dates[start],'o']-1
        p.update(entry=dates[start],asof=dates[end],age=end-start+1,net=pnl(t)-COST,
                 ref=pnl(ref),closed=end-start+1==H and (dates[end]<date or confirmed or date<now.astimezone(NY).date().isoformat()),missing=False)
    if confirmed:
        for t in picks:
            if not any(p['s']==t and (not p.get('closed') or p['signal']==date) for p in positions):
                positions.append(dict(s=t,route=route,signal=date,stamp=stamp,score=scores[t],missing=False))
    snap=dict(route=route,stamp=stamp,date=date,picks=picks,confirmed=confirmed,scores=scores,
              top=[r['s'] for r in rows[:5]])
    ledger['snapshots']=(snapshots+[snap])[-90:]
    return dict(positions=positions,snapshots=[{k:v for k,v in x.items() if k!='scores'}
        for x in ledger['snapshots'][-21:]])

def market_tape(bars):
    tape=[]
    for s,name in CONTEXT.items():
        if s not in bars:
            continue
        a=bars[s].c.tail(64)
        if len(a)<22 or (a<=0).any():
            continue
        tape.append(dict(s=s,name=name,date=a.index[-1],day=a.iloc[-1]/a.iloc[-2]-1,
                    week=a.iloc[-1]/a.iloc[-6]-1,month=a.iloc[-1]/a.iloc[-21]-1,
                    line=(100*a/a.iloc[0]).round(3).tolist(),dates=list(a.index),
                    level=round(float(bars[s].iloc[-1].get('raw',a.iloc[-1])),4)))
    return tape

def preopen(previous,ledger,bars,now):
    """Conservar la sesión estadounidense sellada y renovar solo las referencias externas."""
    ny=now.astimezone(NY)
    day=previous['date']
    plan=previous['plan']
    sealed=ledger['confirmedBaskets'].get(day,{})
    signal=plan['confirmed'].get(day,{})
    row=sealed.get('research',{}).get('row',[])
    if (ny.weekday()>=5 or (ny.hour,ny.minute)>=(9,30)
            or datetime.fromisoformat(previous['stamp'])>=now
            or not 1<=(ny.date()-datetime.fromisoformat(day).date()).days<=4
            or previous['stage'] not in ('Cierre','Último cierre','Preapertura','Crónica intradiaria')
            or previous['ref']!='SPY' or not any(t['s']=='SPY' and t['date']==day for t in previous['tape'])
            or not ledger.get('snapshots') or ledger['snapshots'][-1]['date']!=day
            or day!=plan['days'][-1] or day!=max(ledger['confirmedBaskets'])
            or len(row)!=6 or not signal.get('Selector') or signal['Selector']!=row[1 if row[5] else 0]
            or any(not signal.get(k) or signal[k]!=sealed.get(k) for k in ('Adaptativo','Tendencia'))):
        raise ValueError(f'Morning sin cierre confirmado coherente para {day}')
    today=now.astimezone(MAD).date().isoformat()
    tape={t['s']:t for t in previous['tape'] if t['s'] not in INTERNATIONAL}
    fresh={t['s']:t for t in market_tape(bars) if t['s'] in INTERNATIONAL and t['date']==today}
    if not any(k in fresh for k in MORNING_SIGNALS):
        raise ValueError(f'Morning sin referencias nuevas de Asia, futuros o divisas para {today}')
    tape.update(fresh)
    edition=dict(previous,stage='Preapertura',stamp=now.isoformat(timespec='minutes'),
                 tape=[tape[k] for k in CONTEXT if k in tape])
    pending=missed_sessions(day,ny.date())
    if pending:
        from morning import write,stamp
        report=write(edition,ledger.get('briefs',[]))
        for part in report['parts']:
            part['text']=part['text'].replace('último cierre de Wall Street','cierre del '+stamp(day))
        report['lead']=(f'El cierre del {stamp(max(pending))} sigue pendiente de validación. '
                        f'El radar conserva la sesión del {stamp(day)}. '+report['lead'])
        publish(edition,ledger,report)
    else:
        publish(edition,ledger)
    print('Morning sobre cierre',day,'· referencias del',today,sorted(fresh))
    return edition

def live_brief(prior,ledger,bars,now):
    """Crónica de precios observados. No reconstruye velas, gráficos ni señales."""
    from morning import percent,stamp
    ny=now.astimezone(NY)
    today=ny.date().isoformat()
    day=prior['date']
    plan=prior['plan']
    confirmed=plan['confirmed'].get(day,{})
    if (ny.weekday()>=5 or not (9,30)<=(ny.hour,ny.minute)<(16,0)
            or not 1<=(ny.date()-datetime.fromisoformat(day).date()).days<=4
            or datetime.fromisoformat(prior['stamp'])>=now
            or prior['stage'] not in ('Cierre','Preapertura','Último cierre','Crónica intradiaria')
            or day!=plan['days'][-1] or day!=max(ledger['confirmedBaskets'])
            or day!=ledger['snapshots'][-1]['date']
            or not all(confirmed.get(k) for k in ('Selector','Adaptativo','Tendencia'))):
        raise ValueError('Falta un cierre confirmado para comparar el intradiario')
    levels={r['s']:r['level'] for r in prior['tape'] if r['date']==day and r['s'] in ('SPY','QQQ','IWM')}
    old={r['s']:r['price'] for r in prior['rows']}
    moves={}
    seen={}
    for sym,base in {**old,**levels}.items():
        if not base or base<=0 or sym not in bars or bars[sym].index[-1]!=today:
            continue
        series=bars[sym]
        if any(day<d<today for d in series.index[-5:]):
            raise ValueError(f'Sesión intermedia sin confirmar entre {day} y {today}')
        value=float(series.raw.iloc[-1])
        if np.isfinite(value) and value>0:
            seen[sym]=[base,value]
            moves[sym]=value/base-1
    sample={s:moves[s] for s in old if s in moves}
    if 'SPY' not in moves or len(sample)<.95*len(UNIVERSE):
        raise ValueError('Cotizaciones intradiarias insuficientes para la crónica')
    daily=moves['SPY']
    up=sum(change>0 for change in sample.values())
    total=len(sample)
    middle=float(np.median(list(sample.values())))
    parts=[]
    def add(title,text):
        parts.append(dict(title=title,text=text,syms=[]))
    if 'QQQ' in moves and 'IWM' in moves:
        q,small=moves['QQQ'],moves['IWM']
        gap=abs(q-small)*100
        detail='Ambos avanzan a un ritmo parecido.' if gap<.1 and min(q,small)>0 else (
            'La diferencia es inferior a una décima de punto.' if gap<.1 else
            ('El Nasdaq 100' if q>small else 'El Russell 2000')+f' lleva una ventaja de {gap:.2f} puntos porcentuales.'.replace('.',',',1))
        add('El tamaño de las compañías',f'El Nasdaq 100 (QQQ) marca {percent(q)} y el Russell 2000 (IWM) registra {percent(small)}. '+detail)
    etfs=[r for r in prior['rows'] if r['kind']=='ETF' and r['s'] in sample]
    if len(etfs)>1:
        etfs.sort(key=lambda r:sample[r['s']])
        def describe(r):
            return f"{r['group'].lower()} ({r['s']}, {percent(sample[r['s']])})"
        add('Contrastes entre sectores','Entre los ETF de la muestra destaca el de '+describe(etfs[-1])+'. En el otro extremo se sitúa el de '+describe(etfs[0])+'.')
    add('Alcance de esta edición',f'Las variaciones comparan precios de hoy con el cierre del {stamp(day)} conservado en el registro, sin ajustar por distribuciones. Faltan datos en el histórico del proveedor. Las fichas, gráficos y señales conservan la fecha del {stamp(day)}.')
    title=('El índice sube, la mayoría se queda atrás' if daily>0 and up*2<total else
           'El índice cae, la mayoría resiste' if daily<0 and up*2>total else
           'La sesión en Wall Street')
    lead=(f'SPY marca {percent(daily)} frente al cierre del {stamp(day)}. Suben {up} de {total} activos y la variación mediana es del {percent(middle)}. '
          f'La crónica recoge precios de hoy. El radar conserva los datos del {stamp(day)}.')
    watch=('Si la mediana sigue por debajo de SPY, la evolución del índice será más favorable que la del centro de la muestra.'
           if middle<daily else 'Una mediana por encima de SPY indica que el centro de la muestra aguanta mejor que el índice.')
    edition=dict(prior,stage='Crónica intradiaria',stamp=now.isoformat(timespec='minutes'))
    report=dict(label='Intradiario',session=today,stamp=edition['stamp'],day=daily,share=up/total,
                title=title,lead=lead,parts=parts,watch=watch,base=day,observedPrices=seen)
    publish(edition,ledger,report)
    print('Crónica intradiaria',today,'· precios observados',total,'· radar conservado',day)
    return edition

def build(bars,ref,now,ledger,preview=False,recover_day=None):
    ny=now.astimezone(NY)
    today=ny.date().isoformat()
    if ref not in bars:
        raise ValueError(f'Falta la referencia {ref}')
    date=bars[ref].index[-1]
    if date>today or (not recover_day and (ny.date()-datetime.fromisoformat(date).date()).days>4):
        raise ValueError('Referencia fuera de fecha')
    intra=date==today and (ny.hour,ny.minute)<(16,20)
    if recover_day:
        if (date!=recover_day or date>=today or date in HOLIDAYS or datetime.fromisoformat(date).weekday()>=5
                or any(series.index[-1]>date for series in bars.values())
                or date in ledger['confirmedBaskets'] or preview):
            raise ValueError('Sesión de recuperación no válida')
    elif not preview and ((ny.hour,ny.minute)>=(9,30) and ny.weekday()<5 and date!=today):
        if any(s in bars and bars[s].index[-1]==today for s in UNIVERSE):
            raise ValueError(f'{ref} atrasado ({date}) frente al mercado ({today})')
        # Posible festivo o descarga incompleta. No se inicia un seguimiento.
        print('Sesión anterior o festivo')
    confirmed=bool(recover_day) or (not preview and date==today and not intra and ny.weekday()<5 and date not in HOLIDAYS)
    tape=market_tape(bars)

    if not preview and len(set(bars)&set(UNIVERSE))<len(UNIVERSE)*.95:
        raise ValueError('Cobertura insuficiente')
    p=features(bars,ref)
    m,reports=run(p,p['c'].index[-2] if intra else date)
    if recover_day:
        # El cálculo puede tardar varios minutos. Fechar solo una vez calculado.
        now=max(now,datetime.now(timezone.utc))
    route='Adaptativo'
    names=p['c'].columns
    top=m['legs'][route][0][-1]
    locked=ledger.get('confirmedBaskets',{}).get(date,{})
    picks=locked.get(route,list(names[top]))
    valid=p['valid'].iloc[-1]
    if not all(valid.get(s,False) for s in picks+locked.get('Tendencia',[])) or not valid.iloc[m['legs']['Tendencia'][0][-1]].all() or not valid.iloc[top].all() or valid.sum()<.85*len(names):
        raise ValueError('Faltan datos de la última sesión')
    cases=analogues(p,m)
    rows=[]
    for j,sym in enumerate(names):
        if not valid[sym]:
            continue
        name,group,kind=UNIVERSE[sym]
        line=p['c'][sym].tail(64)
        scores={k:round(float(m['scores'][k][-1,j])*100,1) for k in EXPERTS}
        row=dict(s=sym,name=name,cases=cases.get(sym),group=group,kind=kind,line=(line/line.iloc[0]*100).round(3).tolist(),
                 score=round(float(m['scores'][route][-1,j])*100,2),experts=scores,
                 breadth=round(float(p['breadth'].iloc[-1]),5),pick=sym in picks,
                 mlHit=round(float(m['hit'].iloc[-1,j]),4),
                 mlRank=round(float(m['pred'].iloc[-1,j]),4))
        for k in ('trend','turn','relative','flow','resilience','squeeze','near','medium','sector'):
            row[k]=round(float(p['q'][k].iloc[-1,j]),5)
        for k,frame in p['obs'].items():
            value=frame.iloc[-1,j]
            row[k]=round(float(value),5) if np.isfinite(value) else None
        rows.append(row)
    rows.sort(key=lambda r:-r['score'])
    weights=m['weights'].iloc[-1].to_dict()
    tracking=ledger_update(ledger,bars,ref,date,picks,rows,now,confirmed,route)
    corr=p['c'][picks].tail(61).pct_change(fill_method=None).corr()
    risk=dict(corr=corr.round(3).values.tolist(),vol=float(p['c'][picks].tail(61).pct_change(fill_method=None).mean(axis=1).std()*252**.5))
    plan=planning(p,m,p["c"].index[-2] if intra else date,ledger,confirmed,now.isoformat(timespec="minutes"))
    if confirmed:
        signal=ledger['confirmedBaskets'][date]
        if recover_day:
            signal['recovered']=True
            plan['confirmed'][date]['recovered']=True
        if signal.get('source') and 'scores' not in signal:
            signal['scores']={key:{sym:float(m['scores'][key][-1,names.get_loc(sym)]) for sym in signal[key]}
                              for key in ('Tendencia','Adaptativo')}
            signal['weights']=weights
    edition=dict(plan=plan,version=3,route=route,stamp=now.isoformat(timespec='minutes'),date=date,ref=ref,
                stage='Archivo' if preview else 'Intradiaria' if intra else 'Cierre' if confirmed else 'Último cierre' if ny.hour>=10 or ny.weekday()>=5 else 'Preapertura',
                total=len(UNIVERSE),rows=rows,picks=picks,dates=list(p['c'].index[-64:]),tape=tape,
                reports=reports,weights=weights,risk=risk,tracking=tracking)
    if recover_day:
        from morning import write,stamp
        report=write(edition,ledger.get('briefs',[]))
        report['label']='Cierre recuperado'
        report['lead']='Sesión del '+stamp(date)+'. Publicación posterior al cierre, con datos hasta esa sesión. '+report['lead']
        publish(edition,ledger,report)
    else:
        publish(edition,ledger)
    return edition

def execution_data(plan,bars,previous):
    """Tipos USD por EUR y precios adicionales para contrastar plazos sin cambiar señales."""
    days=plan['days']
    prior=dict(zip(previous.get('days',[]),previous.get('eurUsd',[])))
    fx=bars.get('EURUSD=X')
    quotes=fx.c.reindex(days,method='ffill') if fx is not None else {}
    rates=[]
    for day in days:
        rate=prior.get(day) or quotes.get(day)
        rates.append(round(float(rate),6) if rate and np.isfinite(rate) and rate>0 else None)
    plan['eurUsd']=rates
    # Ampliar exclusivamente las ventanas de las parejas del Selector ya calculadas.
    # No interpolar ni completar precios faltantes con el último cierre.
    for i,row in enumerate(plan['plus']):
        if not row:
            continue
        for sym in row[1 if row[5] else 0]:
            if sym not in bars:
                continue
            for j in range(i+1,min(len(days),i+41)):
                prices=plan['entryPrices'][j]
                if sym in prices or days[j] not in bars[sym].index:
                    continue
                q=bars[sym].loc[days[j]]
                if q.o>0 and q.c>0 and np.isfinite(q.o+q.c):
                    prices[sym]=[round(float(q.o)*1e6),round(float(q.c)*1e6)]

    # No cambiar una apertura publicada si el cierre ajustado se mantiene.
    # Cuando cambia la escala, usar ambos extremos del mismo proveedor.
    for i,old in enumerate(previous.get('entryPrices',[])):
        if i>=len(days) or previous['days'][i]!=days[i]:
            raise ValueError('Desalineación del histórico de aperturas')
        table=plan['entryPrices'][i]
        for symbol,row in old.items():
            if symbol in table and row[1]==table[symbol][1] and row[0]>0:
                table[symbol]=row.copy()


def rotation_prices(plan,ledger,bars,stamp):
    """Primera apertura observada y retorno ajustado entre aperturas consecutivas."""
    from tracebook import origin
    days=bars['SPY'].index
    fx=bars.get('EURUSD=X')
    tape=ledger.setdefault('rotation',{})
    # Una misma apertura puede corresponder a varios modelos y demoras.
    # Cada uno conserva su último origen válido si faltó una señal.
    from plus import ROUTES
    previous={}
    for i in range(1,len(days)):
        entry=days[i]
        opening=datetime.fromisoformat(entry+'T09:30').replace(tzinfo=NY)
        symbols=set()
        starts={}
        for lag in range(1,min(15,i)+1):
            signal=plan['confirmed'].get(days[i-lag])
            if not signal:
                continue
            keys=['Tendencia','Adaptativo']
            if lag in (1,3):
                keys.extend(ROUTES)
            if lag==1:
                keys.extend(signal.get('family',{}).get('pairs',{}))
            for key in keys:
                if key not in signal:
                    continue
                new=signal[key]
                if not new and not key.endswith('defensivo'):
                    continue
                released=(signal if key in ('Tendencia','Adaptativo') else signal.get('research',{})).get('stamp')
                if not released or datetime.fromisoformat(released)>=opening:
                    continue
                slot=(key,lag,i%15)
                start,old=previous.get(slot,(None,[]))
                previous[slot]=(entry,new)
                symbols.update(new)
                symbols.update(old)
                for sym in old:
                    starts.setdefault(sym,set()).add(start)
        if not symbols:
            continue
        row=tape.setdefault(entry,dict(quotes={}))
        if not row.get('fx') and fx is not None:
            quotes=fx.c.loc[:entry].dropna()
            if len(quotes) and quotes.iloc[-1]>0:
                row['fx']=round(float(quotes.iloc[-1]),6)
        for sym in sorted(symbols):
            prices=bars.get(sym)
            if prices is None or entry not in prices.index:
                continue
            q=prices.loc[entry]
            if not (min(q.o,q.raw,q.c)>0 and np.isfinite(q.o+q.raw+q.c)):
                continue
            item=row['quotes'].setdefault(sym,dict(open=round(float(q.o*q.raw/q.c),4),seen=stamp))
            for start in sorted(starts.get(sym,()),reverse=True):
                if start==item.get('start') or start in item.get('links',{}):
                    continue
                if start not in prices.index or not (prices.at[start,'o']>0):
                    continue
                ratio=float(q.o/prices.at[start,'o'])
                if not np.isfinite(ratio) or ratio<=0:
                    continue
                if 'start' not in item:
                    item.update(start=start,ratio=ratio)
                else:
                    item.setdefault('links',{})[start]=ratio
            ledger.setdefault('observations',{}).setdefault(item['seen'],origin(item['seen']))
    plan['rotation']=tape


def reference_prices(prior):
    day=prior['date']
    prices={r['s']:r['price'] for r in prior['rows']}
    prices.update({r['s']:r['level'] for r in prior['tape'] if r['date']==day})
    return {day:prices} if day==prior['plan']['days'][-1] else {}


def complete(edition,ledger,bars,prior):
    from plus import attach, reserve
    plan=edition['plan']
    attach(plan,ledger,edition['stamp'],bars)
    reserve(plan,bars)
    rotation_prices(plan,ledger,bars,edition['stamp'])
    execution_data(plan,bars,prior['plan'])
    save_recent(ledger,bars,plan['days'])
    return edition


def repair_closes(prior,ledger,bars,now,pending):
    for day in pending:
        # No incluir ninguna vela posterior en el cálculo, ni siquiera en los índices.
        cut={s:frame.loc[:day] for s,frame in bars.items() if len(frame) and frame.index[0]<=day}
        required=set(prior['plan']['days'][-5:]+[day])
        missing=[s for s in ('SPY',*UNIVERSE) if s not in cut or not required.issubset(cut[s].index)]
        if missing:
            raise ValueError(f'Cierre {day} incompleto en {len(missing)} series: {missing[:5]}')
        previous=prior['plan']['days']
        actual=list(cut['SPY'].loc[previous[0]:].index)
        if actual!=previous+[day]:
            raise ValueError('Calendario de recuperación incompatible con las sesiones selladas')
        edition=build(cut,'SPY',now,ledger,recover_day=day)
        prior=complete(edition,ledger,cut,prior)
        print('Cierre recuperado',day,'· publicado',prior['stamp'])
    return prior


def generate(prior,ledger,now):
    ny=now.astimezone(NY)
    today=ny.date().isoformat()
    early=ny.weekday()<5 and (ny.hour,ny.minute)<(9,30)
    pending=missed_sessions(prior['plan']['days'][-1],ny.date())
    if early and not pending:
        return preopen(prior,ledger,fetch(symbols=INTERNATIONAL),datetime.now(timezone.utc))
    required=prior['plan']['days'][-5:]+pending
    closing=(ny.hour,ny.minute)>=(16,20)
    bars=fetch(expected_session=today if not early and ny.weekday()<5 and today not in HOLIDAYS else None,
               required=required,archive=ledger.get('recentBars',{}),anchors=reference_prices(prior),closing=closing)
    gaps=[s for s in ('SPY',*UNIVERSE) if s in bars and not set(required).issubset(bars[s].index)]
    if early and pending and (gaps or any(k not in bars for k in ('SPY',*UNIVERSE))):
        # La crónica puede usar referencias internacionales recientes, pero no
        # convertir una sesión incompleta en una lista confirmada.
        print('::warning::Cierre pendiente de cobertura completa',pending)
        return preopen(prior,ledger,bars,datetime.now(timezone.utc))
    if pending:
        prior=repair_closes(prior,ledger,bars,datetime.now(timezone.utc),pending)
    stamp=datetime.now(timezone.utc)
    if early:
        if stamp.astimezone(NY).date()!=ny.date():
            raise ValueError('Cambio de sesión durante la recuperación')
        return preopen(prior,ledger,bars,stamp)
    if gaps:
        if closing:
            raise ValueError(f'Cierre bloqueado por huecos del proveedor en {len(gaps)} series')
        return live_brief(prior,ledger,bars,stamp)
    if closing and ny.weekday()<5 and today not in HOLIDAYS:
        if 'SPY' not in bars or bars['SPY'].index[-1]!=today:
            raise ValueError('No se puede confirmar el cierre de SPY de '+today)
    return complete(build(bars,'SPY',stamp,ledger),ledger,bars,prior)


def main():
    path=ROOT/'ledger.json'
    original=path.read_text()
    ledger=json.loads(original)
    if not ledger.get('confirmedBaskets'):
        raise ValueError('Registro ausente o vacío')
    prior=json.loads((ROOT/'latest.json').read_text())
    edition=generate(prior,ledger,datetime.now(timezone.utc))
    verify(json.loads(original),ledger,edition['plan'])
    previous=prior['plan']['days']
    days=edition['plan']['days']
    if days[:len(previous)]!=previous:
        raise ValueError('Revisión de sesiones ya publicadas, requiere revisión manual')
    from dispatch import enrich
    enrich(edition,ledger)
    data=encode(edition)
    path.write_text(encode(ledger))
    (ROOT/'latest.json').write_text(data)
    print(edition['date'],edition['stage'],len(edition['rows']),edition['picks'])
if __name__=='__main__':
    main()
