"""Crónica propia. Solo lee las observaciones publicadas y no interviene en la selección."""
from datetime import datetime
from zoneinfo import ZoneInfo
from statistics import median

MAD = ZoneInfo('Europe/Madrid')
MONTHS = 'ene feb mar abr may jun jul ago sep oct nov dic'.split()

def number(x, places=2):
    return f'{x:.{places}f}'.replace('.', ',')

def percent(x):
    return ('+' if x>=.00005 else '')+number(100*x)+' %'

def stamp(day):
    return str(int(day[-2:]))+' '+MONTHS[int(day[5:7])-1]

def write(edition,archive):
    tape={v['s']:v for v in edition['tape']}
    session=edition['date']
    when=datetime.fromisoformat(edition['stamp']).astimezone(MAD)
    morning=edition['stage'] in ('Preapertura','Último cierre')
    live=edition['stage']=='Intradiaria'
    label='Último cierre' if edition['stage']=='Último cierre' else 'Morning' if morning else 'Intradiario' if live else 'Al cierre'
    same={k:v for k,v in tape.items() if v['date']==session}
    spy=same[edition['ref']]
    daily=spy['day']
    rising=daily>0
    rows=edition['rows']
    n=len(rows)
    up=sum(t['day']>0 for t in rows)
    over=sum(t['above']>0 for t in rows)
    middle=median(t['day'] for t in rows)
    broad=up/n>=.65
    split=over/n<.5
    leader=max((v for v in rows if v['kind']=='ETF'),key=lambda v:v['week'],default=None)
    if abs(daily)<.0015:
        title='Índice en pausa, mercado en movimiento'
    elif rising:
        title=('Una subida amplia, una recuperación incompleta' if split else 'La subida gana amplitud') if broad else ('El índice sube, la mayoría se queda atrás' if up*2<n else 'La subida avanza a dos velocidades')
    else:
        title='El índice cae, la mayoría resiste' if up*2>n else ('Una pausa en la subida' if not split else 'La debilidad se extiende')
    verb='avanzó' if rising else 'retrocedió'
    if live:
        verb='avanza' if rising else 'retrocede'
    line=f"El S&P 500 {verb} un {number(abs(daily)*100)} % según SPY"
    if abs(daily)<.00005:
        line='El S&P 500 apenas se mueve según SPY'
    if broad and split:
        lead=f'{line}. De los {n} activos que seguimos, {up} suben, pero solo {over} cotizan por encima de su media de 50 sesiones. El rebote llega a muchos más nombres de los que han recuperado su tendencia.'
    elif not rising and not split:
        lead=f'{line}. La sesión deja {n-up} activos sin avances, aunque {over} de {n} siguen por encima de su media de 50 sesiones. La foto de las últimas semanas aguanta mejor que la del día.'
    else:
        lead=f'{line}. En nuestra muestra suben {up} de {n} activos y la variación mediana es del {percent(middle)}. '
        lead+=('La mitad de la muestra se queda por debajo de un índice más fuerte de lo que parece desde muchas carteras.' if daily-middle>.003 else 'El activo central de la muestra se comporta mejor que el índice.' if middle-daily>.003 else 'El índice y el centro de la muestra se mueven a un ritmo parecido.')
    passages=[]
    def add(h,body,syms=()):
        passages.append(dict(title=h,text=body,syms=list(syms)))
    fresh={k:v for k,v in tape.items() if v['date']==when.date().isoformat()}
    if morning and label=='Morning':
        pieces=[]
        keys=[]
        for k,name in [('^N225','El Nikkei 225'),('ES=F','El futuro del S&P 500'),('NQ=F','El futuro del Nasdaq 100'),('EURUSD=X','El euro frente al dólar')]:
            if k in fresh:
                keys.append(k)
                pieces.append(name+' marca '+percent(fresh[k]['day']))
        if pieces:
            intro='. '.join(pieces)+'.'
            if 'ES=F' in fresh and abs(daily)>.001:
                intro+=(' Los futuros mantienen la dirección con la que terminó Wall Street.' if fresh['ES=F']['day']*daily>0 else ' La dirección del futuro del S&P contrasta con el último cierre de Wall Street.')+' Es una referencia previa a la apertura, sujeta a cambios.'
            add('Antes de la apertura',intro,keys)
        else:
            add('Punto de partida','Todavía no hay una lectura de Asia o de los futuros con fecha de hoy. La referencia estadounidense más reciente es la del '+stamp(session)+'.')
    last=archive[-1] if archive else None
    if last and last['session']==session and last['label']=='Intradiario' and not morning and last['stamp']!=edition['stamp']:
        delta=daily-last['day']
        at=datetime.fromisoformat(last['stamp']).astimezone(MAD).strftime('%H:%M')
        add('Lo que ha cambiado desde las '+at,
            f"SPY marcaba {percent(last['day'])} y ahora registra {percent(daily)}. "+
            ('La variación apenas se ha movido.' if abs(delta)<.0005 else 'La rentabilidad de la sesión ha '+('mejorado' if delta>0 else 'empeorado')+' en '+number(abs(delta)*100)+' puntos.')+
            f" En el mismo intervalo, la proporción de activos al alza ha pasado del {number(last['share']*100,1)} % al {number(100*up/n,1)} %.",['SPY'])
    q,sm=same.get('QQQ'),same.get('IWM')
    if q and sm:
        gap=q['day']-sm['day']
        detail=f"El Nasdaq 100 ({percent(q['day'])}) y las pequeñas compañías del Russell 2000 ({percent(sm['day'])}) "
        detail+=('apenas se separan. Ambos grupos se mueven a un ritmo parecido.' if abs(gap)<.001 else
                 'dejan una diferencia de '+number(abs(gap)*100)+' puntos a favor '+('del Nasdaq.' if gap>0 else 'de las pequeñas compañías.'))
        old=q['month']-sm['month']
        if abs(old)>.001:
            detail+=' A veinte sesiones, '+('el Nasdaq' if old>0 else 'el Russell')+' lleva una ventaja de '+number(abs(old)*100)+' puntos.'
            if gap*old<0 and abs(gap)>.001:
                detail+=' Se invierte el orden durante una sesión. Haría falta continuidad para hablar de rotación.'
        add('Quién lleva el peso',detail,['QQQ','IWM'])
    if leader:
        etfs=[r for r in rows if r['kind']=='ETF']
        best=max(etfs,key=lambda r:r['day'])
        worst=min(etfs,key=lambda r:r['day'])
        text=f"El ETF de {leader['group'].lower()} ({leader['s']}) encabeza la clasificación a cinco sesiones con un {percent(leader['week'])}. "
        text+=('También lidera la última sesión, con un '+percent(leader['day'])+'. ' if best==leader else
               'En la última sesión, sin embargo, el ETF de '+best['group'].lower()+' ocupa el primer puesto ('+percent(best['day'])+'), mientras '+leader['s']+' marca '+percent(leader['day'])+'. ')
        peers=[r for r in rows if r['kind']=='Acción' and r['group']==leader['group']]
        if peers:
            wins=sum(r['week']>spy['week'] for r in peers)
            text+=f"{wins} de las {len(peers)} acciones de ese grupo que seguimos superan a SPY en esos cinco días. " if len(peers)>1 else ''
        text+=f"En el extremo opuesto del día queda el ETF de {worst['group'].lower()} ({percent(worst['day'])})."
        add('Dónde se concentra la diferencia',text,dict.fromkeys([leader['s'],best['s'],worst['s']]))
    v,b,hy=[same.get(k) for k in ('^VIX','^TNX','HYG')]
    clues=[]
    if v:
        clues.append(f"El VIX, que refleja la volatilidad esperada en las opciones del S&P 500, se sitúa en {number(v['level'])} ({percent(v['day'])}).")
    if b:
        bp=100*b['level']*b['day']/(1+b['day'])
        clues.append('La rentabilidad del Tesoro a diez años '+('apenas varía' if abs(bp)<.05 else ('sube ' if bp>0 else 'baja ')+number(abs(bp),1)+' puntos básicos')+', hasta el '+number(b['level'])+' %.')
    if hy:
        clues.append(f"El ETF de deuda de alto rendimiento HYG registra {percent(hy['day'])}.")
        if daily>.003 and hy['day']<-.001:
            clues.append('El avance de la bolsa no se repite en este segmento de la deuda. HYG también responde a los tipos, por lo que su caída por sí sola no demuestra un deterioro del crédito.')
        elif daily<-.003 and hy['day']>0:
            clues.append('La caída de la renta variable no se replica en este indicador de deuda empresarial.')
    if clues:
        add('La lectura de bonos y opciones',' '.join(clues),[k for k in ['^VIX','^TNX','HYG'] if k in same])
    eu=[k for k in ['^STOXX50E','^IBEX','EURUSD=X','CL=F'] if k in same]
    if '^STOXX50E' in eu and '^IBEX' in eu:
        spread=same['^IBEX']['day']-same['^STOXX50E']['day']
        text=f"El IBEX 35 marca {percent(same['^IBEX']['day'])} y el Euro Stoxx 50, {percent(same['^STOXX50E']['day'])}. "
        text+=('Ambos cotizan prácticamente en línea.' if abs(spread)<.0005 else 'La bolsa española '+('aventaja al índice europeo en ' if spread>0 else 'queda por detrás del índice europeo en ')+number(abs(spread)*100)+' puntos.')
        if 'EURUSD=X' in eu:
            fx=same['EURUSD=X']
            text+=' El euro cotiza a '+number(fx['level'],4)+' dólares ('+percent(fx['day'])+').'
            if abs(fx['day'])>.0005:
                text+=' Para quien mide su cartera en euros y no cubre la divisa, este movimiento '+('resta' if fx['day']>0 else 'suma')+' rentabilidad a los activos en dólares.'
        if 'CL=F' in eu:
            text+=' El futuro del crudo WTI marca '+number(same['CL=F']['level'])+' dólares por barril ('+percent(same['CL=F']['day'])+').'
        add('Desde Madrid',text,eu)
    target=n//2+1
    if over<target:
        watch=f"Para que más de la mitad de la muestra recupere su media de 50 sesiones harían falta {target-over} activos más por encima de ella, manteniendo el mismo universo. "
        if target-over==1:
            watch='Bastaría con un activo más sobre su media de 50 sesiones para que la mayoría de la muestra superase ese umbral. '
        watch+=('Si el índice sigue avanzando sin que mejore esa cifra, la recuperación seguirá siendo incompleta.' if rising else 'Un primer rebote sería más convincente si también se acorta esa distancia.')
    else:
        watch=f"Ahora hay {over} de {n} activos sobre su media de 50 sesiones. Si esa cifra cae por debajo de {target}, se perdería la mayoría. "
        watch+='Si el índice retrocede y la participación aguanta, la debilidad sería menos general de lo que sugiere el titular.'
    if morning:
        lead='En la sesión estadounidense del '+stamp(session)+', '+lead[0].lower()+lead[1:]
        if label=='Morning' and 'ES=F' in fresh:
            title='Los futuros '+('apuntan al alza' if fresh['ES=F']['day']>0 else 'ceden terreno' if fresh['ES=F']['day']<0 else 'abren sin cambios')
    return dict(label=label,stamp=edition['stamp'],session=session,day=daily,share=up/n,title=title,lead=lead,parts=passages,watch=watch)

def publish(edition,ledger,report=None):
    archive=ledger.setdefault('briefs',[])
    if report is None:
        report=write(edition,archive)
    # Una edición por franja y día de Madrid. Conservar la apertura aunque se actualice el cierre.
    def key(r):
        if r['label']=='Cierre recuperado':
            return (r['session'],r['label'])
        return (datetime.fromisoformat(r['stamp']).astimezone(MAD).date(),r['label'])
    ledger['briefs']=([r for r in archive if key(r)!=key(report)]+[report])[-9:]
    edition['briefs']=ledger['briefs']
