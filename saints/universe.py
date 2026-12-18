"""Instrumentos denominados en USD. El primer símbolo de cada grupo es su ETF."""
GROUPS = {
 'Semiconductores':'SOXX:Chips|NVDA:NVIDIA|AVGO:Broadcom|AMD:AMD|TSM:TSMC|MU:Micron|AMAT:Applied Materials|ASML:ASML|LRCX:Lam Research|KLAC:KLA|QCOM:Qualcomm|INTC:Intel',
 'Tecnología':'XLK:Tecnología|MSFT:Microsoft|AAPL:Apple|NOW:ServiceNow|PLTR:Palantir|SHOP:Shopify|ZM:Zoom|ORCL:Oracle|CRM:Salesforce|ADBE:Adobe|SMCI:Super Micro|IBM:IBM',
 'Ciberseguridad':'CIBR:Ciberseguridad|CRWD:CrowdStrike|PANW:Palo Alto Networks|FTNT:Fortinet',
 'Energía':'XLE:Energía|OXY:Occidental|XOM:Exxon Mobil|DVN:Devon Energy|FANG:Diamondback|MPC:Marathon Petroleum|AR:Antero Resources|CVX:Chevron|SLB:SLB|COP:ConocoPhillips',
 'Finanzas':'XLF:Finanzas|JPM:JPMorgan|BAC:Bank of America|GS:Goldman Sachs|MS:Morgan Stanley|V:Visa|MA:Mastercard|C:Citigroup|SCHW:Schwab|BLK:BlackRock',
 'Banca regional':'KRE:Banca regional|FITB:Fifth Third|RF:Regions',
 'Industria':'XLI:Industria|CAT:Caterpillar|SAIA:Saia|DE:Deere|GE:GE Aerospace|UNP:Union Pacific|HON:Honeywell',
 'Metales':'XME:Metales y minería|FCX:Freeport-McMoRan|AA:Alcoa',
 'Acero':'SLX:Acero|NUE:Nucor|STLD:Steel Dynamics',
 'Defensa':'ITA:Aeroespacial y defensa|RTX:RTX|NOC:Northrop Grumman|TDG:TransDigm|AXON:Axon|LMT:Lockheed Martin|GD:General Dynamics|BA:Boeing|ASTS:AST SpaceMobile|RKLB:Rocket Lab',
 'Biotecnología':'XBI:Biotecnología|VRTX:Vertex|REGN:Regeneron|GILD:Gilead|AMGN:Amgen',
 'Cobre':'COPX:Mineras de cobre|SCCO:Southern Copper',
 'Baterías':'LIT:Litio y baterías|ALB:Albemarle',
 'Mineras de oro':'GDX:Mineras de oro|AEM:Agnico Eagle|NEM:Newmont|WPM:Wheaton Precious Metals|FNV:Franco-Nevada',
 'Eléctricas':'XLU:Servicios públicos|VST:Vistra|CEG:Constellation Energy|NEE:NextEra Energy|SO:Southern Company|DUK:Duke Energy',
 'Consumo cíclico':'XLY:Consumo cíclico|BKNG:Booking|AMZN:Amazon|RCL:Royal Caribbean|F:Ford Motor|TSLA:Tesla|BABA:Alibaba|NKE:Nike|HD:Home Depot|MCD:McDonald’s|SBUX:Starbucks|UBER:Uber',
 'Consumo básico':'XLP:Consumo básico|WMT:Walmart|PEP:PepsiCo|KO:Coca-Cola|PG:Procter & Gamble|COST:Costco|PM:Philip Morris',
 'Comunicación':'XLC:Comunicación|GOOGL:Alphabet|NFLX:Netflix|META:Meta Platforms|DIS:Disney|TMUS:T-Mobile',
 'Salud':'XLV:Salud|DXCM:DexCom|UNH:UnitedHealth|LLY:Eli Lilly|ABT:Abbott|MRK:Merck|PFE:Pfizer|JNJ:Johnson & Johnson|TMO:Thermo Fisher',
 'Uranio':'URA:Uranio|CCJ:Cameco|UEC:Uranium Energy',
 'Solar':'TAN:Energía solar|ENPH:Enphase Energy|FSLR:First Solar',
 'Inmobiliario':'XLRE:Inmobiliario|PLD:Prologis|AMT:American Tower',
 'Materiales':'XLB:Materiales|LIN:Linde|SHW:Sherwin-Williams',
}
UNIVERSE = {}
for group, members in GROUPS.items():
    for i, member in enumerate(members.split('|')):
        symbol, name = member.split(':')
        UNIVERSE[symbol] = (name, group, 'ETF' if not i else 'Acción')
CONTEXT = {'SPY':'S&P 500','QQQ':'Nasdaq 100','IWM':'Russell 2000','DIA':'Dow Jones',
           'GLD':'Oro','TLT':'Bonos +20A','^VIX':'VIX','^TNX':'EE. UU. 10A',
           'EURUSD=X':'EUR / USD','CL=F':'WTI','^STOXX50E':'Euro Stoxx 50','^IBEX':'IBEX 35',
           '^N225':'Nikkei 225','ES=F':'Fut. S&P 500','NQ=F':'Fut. Nasdaq','HYG':'Crédito HY','BTC-USD':'Bitcoin'}
