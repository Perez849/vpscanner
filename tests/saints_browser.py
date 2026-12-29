"""Prueba de interfaz en Chrome con una copia local de la edición y perfiles vacíos."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
captures = root / 'captures'
captures.mkdir(exist_ok=True)
edition = json.loads((root / 'saints/latest.json').read_text())
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, **({'executable_path':os.environ['SAINTS_CHROME']} if os.getenv('SAINTS_CHROME') else {'channel':'chrome'}))
    for width in (390, 1440, 320):
        page = browser.new_page(viewport=dict(width=width, height=920), timezone_id='Europe/Madrid')
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('https://**', lambda route: route.abort())
        page.add_init_script('Date.now=()=>Date.parse(' + json.dumps(edition['stamp']) + ')')
        page.goto(f'http://127.0.0.1:{server.server_port}/#Plan')
        page.wait_for_selector('#planform')
        page.evaluate('document.fonts.ready.then(()=>true)')

        def check(name):
            body = page.locator('main').inner_text()
            overflow = page.evaluate('document.documentElement.scrollWidth - innerWidth')
            if overflow > 1 or any(x in body for x in ('NaN', 'undefined', 'Infinity', 'Invalid Date')):
                bad = page.evaluate('''() => [...document.querySelectorAll('body *')].filter(el=>{
                 if(el.getBoundingClientRect().right<=innerWidth+1)return false
                 for(let p=el.parentElement;p && p!==document.body;p=p.parentElement)
                  if(getComputedStyle(p).overflowX!=='visible')return false
                 return true
                }).slice(0,5).map(el=>el.tagName+'.'+el.className+':'+el.innerText?.slice(0,32))''')
                errors.append(f'{width} {name} desbordamiento {overflow} {bad}')
            print(width, name, overflow, flush=True)

        names = ['Selector','Pulso','Baluarte','Centinela']
        original=['Selector','Consenso','Tendencia 10','Selector defensivo','Consenso defensivo','Adaptativo','Tendencia']
        catalog=original+names[1:]
        assert page.locator('#planform [data-strategy]').all_text_contents() == catalog
        assert 'Registro de señales' in page.locator('#publishedRecord').inner_text()
        if width == 390:
            def at_cursor(day):
                page.locator('#scrub').first.evaluate('''(slider,day)=>{
                  const dates=d.plan.days
                  slider.value=dates.indexOf(day)-dates.indexOf(document.querySelector('#plusDay').value)
                  slider.dispatchEvent(new Event('input',{bubbles:true}))
                }''',day)
            last_quote=page.locator('#quotestrip').inner_text()
            page.select_option('#plusPeriod',label='Desde 2023')
            assert page.locator('#plusDay').input_value()=='2020-01-02'
            assert page.locator('#quotestrip').inner_text()==last_quote
            assert page.locator('saints-audit #zoom').input_value()=='from2023'
            page.locator('#plusDay').fill('2023-01-03')
            assert page.locator('#plusPeriod').input_value()=='Todo el histórico'
            at_cursor('2025-05-22')
            assert '22 de mayo de 2025' in page.locator('#through').inner_text()
            assert page.evaluate('''() => {
              const lookup=s=>Number(s.replaceAll('.','').replace(',','.').replace(/[%$ ]/g,''))
              const quotes=[...document.querySelectorAll('#quotestrip span')].map(e=>lookup(e.textContent.split('·')[1]))
              return quotes.length===6&&[...document.querySelectorAll('#windowRows tr')].every((r,i)=>
               Math.abs(lookup(r.cells[1].textContent)-100*(quotes[i]/Plan.budget().cash-1))<.051)
            }''')
            page.locator('#plusDay').fill('2021-01-04')
            page.select_option('#plusPeriod',label='Desde 2023')
            assert page.locator('#plusDay').input_value()=='2021-01-04'
            assert '30 de diciembre de 2022' in page.locator('.race .topgrid').first.inner_text()
            page.locator('#plusDay').fill('2020-01-02')
            check('Calendario fijo y lectura del cursor')
        for key in catalog:
            page.locator(f'#planform [data-strategy="{key}"]').click()
            assert page.locator('#planParts').count() == 0
            assert page.evaluate('Plan.budget().parts') == 1
            assert page.evaluate('Plan.sizing(Plan.budget()).part === Plan.budget().cash')
            check(key)
            assert key in page.locator('#publishedRecord').inner_text()
            if key not in names:
                if key in original[:5]:
                    assert page.locator('#planplot polyline').count() == 6
                continue
            assert page.locator('.rollsummary').count()
            assert page.locator('saints-audit h1').inner_text() == key
            assert page.locator('#planplot polyline').count() == (6 if key=='Selector' else 9)
            for n in (1,2,3,4,0):
                page.locator(f'saints-audit [data-tab="{n}"]').click()
                assert not page.locator('saints-audit #err').count()
                assert page.locator('saints-audit #view').inner_text()
            assert page.locator('saints-audit #view').inner_text().find('NaN') < 0
            if width == 390:
                page.locator('saints-audit #quick').select_option('2020')
                page.locator('saints-audit #zoom').select_option('2022')
                page.locator('saints-audit [data-compare]').click()
                assert page.locator('saints-audit #quick').input_value() == '2020'
                page.locator('saints-audit [data-tab="4"]').click()
                for n in (1,3,5,10):
                    page.locator(f'saints-audit [data-n="{n}"]').click()
                page.locator('saints-audit [data-tab="0"]').click()
            page.evaluate('key=>modal(Methods.guide(key))',key)
            assert 'undefined' not in page.locator('#body').inner_text()
            page.evaluate('dialog.close()')
        page.locator('#planform [data-strategy="Selector"]').click()
        page.locator('.signup').screenshot(path=captures / f'plan-{width}.png')
        button = page.locator('.signup button[form]')
        if button.is_enabled():
            button.click()
            page.wait_for_selector('.liveRotation')
            page.reload()
            page.wait_for_selector('.liveRotation')
            assert 'Selector' in page.locator('.liveRotation').text_content()
            assert page.evaluate('Plan.strategy()') == 'Selector'
            page.locator('.liveRotation').screenshot(path=captures / f'hoy-{width}.png')
            check('Suscripción')
        else:
            assert page.locator('.warning').count(), 'Formulario bloqueado sin aviso'
        for tab in ('Portada', 'Seguimiento', 'Modelo', 'Experimental', 'Radar', 'Mercados', 'Plan'):
            page.evaluate('tab=>route(tab)', tab)
            if tab == 'Modelo':
                page.locator('#modelComparison summary').click()
                n=page.locator('#modelComparison tbody tr').count()
                assert 8 <= n <= 11 and page.locator('#modelComparison polyline').count()==n
                assert page.locator('#studyDay').get_attribute('max')==edition['plan']['days'][-5]
                page.select_option('#studyModel','Pulso')
                assert page.locator('#modelComparison tbody tr').count()==11
                page.select_option('#studyModel','Selector')
            check(tab)
            page.screenshot(path=captures / f'{tab}-{width}.png')
        if width == 390:
            for tab, selector in [('Radar','#radarModel'),('Modelo','#studyModel'),
                                  ('Seguimiento','#auditModel'),('Experimental','#labBase')]:
                page.evaluate('tab=>route(tab)',tab)
                for key in (names+['Consenso'] if tab=='Experimental' else catalog):
                    page.select_option(selector, key+(' defensivo' if tab=='Experimental' else ''))
                    check(tab+' '+key)
                    if tab=='Modelo' and key in names:
                        assert page.locator('saints-audit h1').inner_text() == key
                    if tab=='Experimental':
                        assert page.locator('.labtools').count() and page.locator('.race').count()
            page.evaluate("route('Portada')")
            for key in catalog:
                page.locator(f'[data-view="{key}"]').click()
                check('Hoy '+key)
            # Perfil local con una suscripción anterior. La migración no cambia la estrategia.
            if page.evaluate('Plan.subscribed()'):
                page.evaluate('''() => {
                  const key='saints-plan-v1', old=JSON.parse(localStorage.getItem(key))
                  old.route='Consenso'
                  localStorage.setItem(key,JSON.stringify(old))
                }''')
                page.reload()
                page.wait_for_selector('.liveRotation')
                assert page.evaluate('Plan.strategy()')=='Consenso'
                page.evaluate("route('Plan')")
                assert page.locator('#planform [data-strategy="Consenso"]').count()==1
                check('Suscripción anterior')
            page.evaluate("route('Plan')")
            page.evaluate('''() => localStorage.setItem('saints-plan-v1',JSON.stringify({
              route:'Adaptativo',anchor:'',cash:10000,parts:1,limit:0,lag:3,flat:0,rate:.17,minEUR:20
            }))''')
            page.reload()
            page.wait_for_selector('#planform')
            assert page.evaluate('''() => {
              const c=Plan.budget()
              return !Plan.subscribed() && c.route==='Adaptativo' && c.lag===3 && c.cash===10000 &&
                c.rate===.17 && c.minEUR===20 && JSON.parse(localStorage.getItem('saints-plan-v1')).route==='Adaptativo'
            }''')
            assert page.locator('#planform [data-strategy="Adaptativo"]').get_attribute('aria-pressed')=='true'
            check('Borrador anterior sin suscripción')
            # Solo en la copia de prueba se comprueba la presentación de una pareja ya sellada.
            page.evaluate('''() => {
              localStorage.removeItem('saints-plan-v1')
            }''')
            page.reload()
            page.wait_for_selector('#planform')
            page.evaluate('''() => {
              const day=Object.keys(d.plan.confirmed).filter(k=>d.plan.confirmed[k].Selector).sort().at(-1), snap=d.plan.confirmed[day]
              d.date=day
              d.stage='Cierre'
              snap.family={row:[['COST','DUK'],1,0,1,0]}
              Object.assign(snap,{Pulso:['COST','DUK'],Baluarte:snap.Selector,Centinela:['COST','DUK']})
            }''')
            for key in names[1:]:
                page.evaluate("route('Portada')")
                page.locator(f'[data-view="{key}"]').click()
                assert page.evaluate('key=>radarSignal(key).locked',key)
                assert page.locator('#board').inner_text().find('Se aplicó')>=0
                page.evaluate('key=>detail(radarSignal(key).names[0])',key)
                assert '¿Por qué' in page.locator('#body').inner_text()
                page.evaluate('dialog.close()')
                page.evaluate("route('Plan')")
                page.locator(f'#planform [data-strategy="{key}"]').click()
                assert page.evaluate('Plan.budget().route')==key
                check(key+' confirmado')
        page.close()
    browser.close()
server.shutdown()
assert not errors, errors
