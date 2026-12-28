"""Contexto editorial opcional. Fuentes primarias, sin acceso a las carteras."""
import html
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

FEEDS = {
    'Casa Blanca': 'https://www.whitehouse.gov/fact-sheets/feed/',
    'Presidencia de EE. UU.': 'https://www.whitehouse.gov/presidential-actions/feed/',
    'Reserva Federal': 'https://www.federalreserve.gov/feeds/press_monetary.xml',
    'BCE': 'https://www.ecb.europa.eu/rss/press.html',
    'BEA': 'https://apps.bea.gov/rss/rss.xml',
    **{'BLS · '+key: 'https://www.bls.gov/feed/'+path+'.rss'
       for key,path in [('IPC','cpi'),('Empleo','empsit'),('Precios industriales','ppi')]},
}
MONTHS = dict(zip('january february march april may june july august september october november december'.split(),
                  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()))


def download(url):
    req = urllib.request.Request(url, headers={'User-Agent':'SaintsMarketBrief/1.0 (+https://perez849.github.io/vpscanner/)'})
    with urllib.request.urlopen(req,timeout=4) as res:
        data = res.read(2_000_001)
    if len(data)>2_000_000 or (url in FEEDS.values() and b'<!DOCTYPE' in data.upper()) or b'<!ENTITY' in data.upper():
        raise ValueError('Formato inesperado')
    return data


def clean(text):
    return ' '.join(html.unescape(re.sub('<[^>]*>', ' ', text or '')).split())


# Se publican solo hechos reconocibles. El titular remoto nunca se inserta en HTML.
def story(source, title, body):
    t=title.lower()
    if source.startswith('BLS'):
        m=re.match(r'(cpi for all items|ppi for final demand) (increases|decreases|rises|falls) (\d+(?:\.\d+)?)% in ([a-z]+)\b',t)
        if m and m[4] in MONTHS:
            cpi=m[1].startswith('cpi')
            name='El IPC estadounidense' if cpi else 'El índice de precios de producción para la demanda final en EE. UU.'
            verb='subió' if m[2] in ('increases','rises') else 'bajó'
            return ('precios','El coste de financiar el crecimiento' if cpi else '¿Quién absorbe el cambio de costes?',
                    f'{name} {verb} un {m[3].replace(".",",")} % mensual en {MONTHS[m[4]]}, según el BLS.',
                    'Si el dato lleva a esperar tipos altos durante más tiempo, los beneficios lejanos valen menos hoy. Eso suele pesar más en empresas de crecimiento. Una cifra mensual aislada puede reflejar solo la gasolina.' if cpi else
                    'Un fabricante puede trasladar un mayor coste a sus clientes o absorberlo en su margen. Los precios de producción y los de consumo no tienen por qué moverse al mismo ritmo.',
                    'Contrasta la rentabilidad del Tesoro a diez años con el Nasdaq 100 frente al S&P 500.' if cpi else 'Compara los precios de bienes con los de servicios y revisa los márgenes que publican los fabricantes.')
        if source=='BLS · Empleo' and 'payroll employment' in t:
            m=re.search(r'(?:unemployment|jobless) rate[^.\d]{0,40}(\d{1,2}\.\d+) (?:percent)',body.lower())
            if not m:return
            return ('empleo','La doble lectura del empleo',
                    'El informe mensual de empleo de EE. UU. sitúa la tasa de paro en el '+m[1].replace('.',',')+' %.',
                    'Un mercado laboral más débil puede abaratar la financiación si se esperan recortes de tipos. También puede restar ventas al comercio. Para las empresas pequeñas, el alivio en intereses y la pérdida de ingresos tiran en direcciones opuestas.',
                    'Si bajan las rentabilidades de los bonos, comprueba si las pequeñas compañías acompañan al índice o se quedan atrás.')
    if source=='BEA':
        m=re.search(r'real gross domestic product \(gdp\) (increased|decreased) at an annual rate of (\d+\.\d+) percent in the (first|second|third|fourth) quarter of (\d{4})',body.lower())
        if m and t.startswith(('gdp','gross domestic product')):
            q=['first','second','third','fourth'].index(m[3])+1
            return ('pib','Qué hay detrás del PIB','El PIB real de EE. UU. '+('creció' if m[1]=='increased' else 'cayó')+' un '+m[2].replace('.',',')+f' % a tasa anualizada en el {q}.º trimestre de {m[4]}, según el BEA.',
                    'La misma cifra puede esconder pedidos sólidos o mercancía que se queda en el almacén. En el segundo caso, los fabricantes podrían recibir menos pedidos en el trimestre siguiente.',
                    'Busca en el desglose cuánto aportaron las ventas finales y cuánto la variación de inventarios.')
        m=re.search(r'personal consumption expenditures \(pce\) (increased|decreased) \$[\d.,]+ billion \((\d+\.\d+) percent\)',body.lower())
        if m and t.startswith('personal income and outlays,'):
            return ('consumo','¿Más compras o precios más altos?',
                    'El gasto nominal de los consumidores estadounidenses '+('subió' if m[1]=='increased' else 'bajó')+' un '+m[2].replace('.',',')+' % en el último informe mensual del BEA.',
                    'Un hogar puede gastar más aunque se lleve menos productos. Para una cadena de tiendas, subir precios puede sostener la facturación mientras cae el volumen y se encarece cada venta.',
                    'Contrasta el gasto real con la renta disponible y la tasa de ahorro. Esta cifra de gasto no es la inflación PCE.')
    if source in ('BCE','Reserva Federal'):
        minutes=t.startswith('minutes of the federal open market committee')
        if minutes or t in ('monetary policy decisions','federal reserve issues fomc statement'):
            return ('tipos'+source,'Lo que cambia el precio del dinero',
                    ('La Reserva Federal publicó las actas de su reunión de política monetaria. Recogen un debate anterior.' if minutes else
                     ('El BCE' if source=='BCE' else 'La Reserva Federal')+' publicó su decisión de política monetaria.'),
                    'Una hipoteca a largo plazo depende también de los tipos que se esperan para los próximos años. Incluso si el tipo oficial se mantiene, una senda de recortes más lenta puede encarecer la refinanciación del sector inmobiliario.',
                    'Contrasta el lenguaje sobre la inflación con el euro frente al dólar y los tipos europeos.' if source=='BCE' else 'Compara el rendimiento del Tesoro a diez años y el sector inmobiliario con sus niveles previos al comunicado.')
    if source not in ('Casa Blanca','Presidencia de EE. UU.'):return
    if 'offshoring' in t and 'white-collar' in t and 'signed a Presidential Memorandum' in body and 'identify Presidential authorities' in body:
        return ('servicios','El coste de prestar servicios desde el extranjero',
                'Según la Casa Blanca, Trump firmó un memorando para estudiar qué facultades puede utilizar la Administración ante el traslado de empleos de oficina al extranjero.',
                'Una consultora que ha pactado un precio fijo por varios años tiene poco margen para trasladar un aumento de costes. Si se restringiera la subcontratación exterior, el impacto dependería de dónde trabaja su plantilla y de cuándo puede renegociar.',
                'Busca condiciones concretas en los contratos públicos. El encargo de estudiar medidas no implica que ya exista una prohibición.')
    themes=[
        (r'semiconductor|advanced computing|export controls? on .*chips','semiconductores','Qué mercados quedan abiertos a los chips','Si se limitan las exportaciones, parte de los pedidos puede perderse o aplazarse. El efecto depende de si otros compradores pueden absorber esos chips y a qué precio.','Comprueba qué modelos requieren licencia y compara los semiconductores con el Nasdaq 100.'),
        (r'tariffs?|adjusting imports|import duties','aranceles e importaciones','¿Quién paga la factura de las importaciones?','Ante una subida arancelaria, el importador puede asumir el coste, negociar con el proveedor o subir precios. Al rebajarse el gravamen el alivio puede tardar hasta que se venda el inventario antiguo.','Revisa qué productos quedan cubiertos, desde cuándo y con qué excepciones. El país de fabricación importa más que la sede social.'),
        (r'drug pric|prescription drugs','precios de medicamentos','Del precio de catálogo al margen','Una rebaja solo afecta al beneficio en la medida en que reduzca el ingreso neto por tratamiento. Los descuentos existentes y el volumen de recetas pueden amortiguarla.','Busca qué medicamentos y pagadores están incluidos y cuándo se revisan los contratos.'),
        (r'crude oil|natural gas|oil and gas|petroleum','petróleo y gas','Del anuncio al barril disponible','Una autorización puede mejorar el valor de un proyecto antes de que cambie la oferta. Para que llegue más combustible hacen falta inversión, transporte y capacidad operativa.','Distingue permisos de producción efectiva y contrasta el crudo con las empresas energéticas.'),
        (r'artificial intelligence|data centers','inteligencia artificial e infraestructura','El cuello de botella de la potencia eléctrica','Tener procesadores no basta para poner en marcha un centro de datos. Una demora en la conexión a la red retrasa los ingresos aunque los equipos ya estén pagados.','Busca compromisos de inversión, plazos de conexión y quién asume los costes de red.'),
        (r'critical minerals|rare earth','minerales estratégicos','De la mina al producto final','Una mina nueva no elimina la dependencia exterior si el refinado sigue concentrado en otro país. El cuello de botella determina qué parte de la cadena puede ganar margen.','Comprueba qué fase recibe apoyo y si hay compradores con contratos firmados.'),
    ]
    for pattern,topic,headline,analysis,watch in themes:
        if re.search(pattern,t):
            action='publicó un documento'
            if re.search(r'President Donald J\. Trump signed an Executive Order\b',body):
                action='informó de que Trump firmó una orden ejecutiva'
            return (topic,headline,'La Casa Blanca '+action+' sobre '+topic+'.',analysis,watch)


def articles(source, data, now):
    root=ET.fromstring(data)
    for item in root.findall('./channel/item')+root.findall('{*}entry'):
        try:
            if item.tag.endswith('entry'):
                url=item.find('{*}link').get('href')
                at=datetime.fromisoformat(item.findtext('{*}published'))
                body=item.findtext('{*}content')
            else:
                url=item.findtext('link')
                at=parsedate_to_datetime(item.findtext('pubDate'))
                body=item.findtext('description')
            host='www.bea.gov' if source=='BEA' else urlsplit(FEEDS[source]).hostname
            if not url.startswith('https://'+host+'/') or not timedelta(0)<=now-at<=timedelta(days=4):continue
            result=story(source,clean(item.findtext('{*}title')),clean(body))
            if result:
                topic,title,fact,analysis,watch=result
                yield dict(topic=topic,title=title,fact=fact,analysis=analysis,watch=watch,
                           source=source,url=url,at=at.isoformat())
        except (ValueError,TypeError,AttributeError,IndexError):
            continue


def fed_detail(item, fetch):
    if not re.fullmatch(r'https://www[.]federalreserve[.]gov/newsevents/pressreleases/monetary[0-9]{8}[a-z][.]htm',item['url']):
        return
    page=clean(fetch(item['url']).decode('utf-8','replace'))
    action=re.search(r'The Committee decided to (raise|lower|maintain|keep) the target range for the federal funds rate',page)
    if action:
        verb={'raise':'elevó','lower':'redujo','maintain':'mantuvo','keep':'mantuvo'}[action[1]]
        item['fact']=f'La Reserva Federal {verb} el rango objetivo de los tipos de interés en EE. UU.'
        item['title']='La Fed y el coste de refinanciar la deuda'


def collect(report, fetch=download):
    now=datetime.fromisoformat(report['stamp'])
    def read(source):
        try:
            rows=list(articles(source,fetch(FEEDS[source]),now))
            for row in rows:
                if source=='Reserva Federal' and 'publicó su decisión' in row['fact']:
                    try:
                        fed_detail(row,fetch)
                    except Exception:
                        pass
            return rows
        except Exception as exc:
            print('Contexto no disponible',source,type(exc).__name__)
            return []
    with ThreadPoolExecutor(max_workers=8) as pool:
        items=[item for batch in pool.map(read,FEEDS) for item in batch]
    selected={}
    for item in sorted(items,key=lambda i:datetime.fromisoformat(i['at']),reverse=True):
        selected.setdefault(item['topic'],item)
    return list(selected.values())[:2]


def enrich(edition, ledger):
    """Solo en la edición corriente. Un fallo de contexto no impide publicar."""
    try:
        report=edition['briefs'][-1]
        if report['label'] not in ('Morning','Intradiario','Al cierre') or report['stamp']!=edition['stamp']:
            return
        items=collect(report)
        if items:
            enriched=dict(report,stories=items)
            archive=edition['briefs'][:-1]+[enriched]
            edition['briefs']=ledger['briefs']=archive
        print('Contexto oficial ·',len(items))
    except Exception as exc:
        print('Edición sin contexto adicional',type(exc).__name__)
