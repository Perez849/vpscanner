"""Prueba de interfaz en Chrome con una copia local de la edición y perfiles vacíos."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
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
    browser = pw.chromium.launch(channel='chrome', headless=True)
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

        for key in ('Selector', 'Consenso', 'Selector defensivo', 'Consenso defensivo',
                    'Tendencia 10', 'Adaptativo', 'Tendencia'):
            page.locator(f'#planform [data-strategy="{key}"]').click()
            assert page.locator('#planParts').count() == 0
            assert page.evaluate('Plan.budget().parts') == 1
            assert page.evaluate('Plan.sizing(Plan.budget()).part === Plan.budget().cash')
            check(key)
            assert page.locator('.rollsummary').count()
            if key == 'Adaptativo':
                page.select_option('#entryLag', '15')
                assert page.evaluate('Plan.budget().lag') == 15
                check('Adaptativo D+15')
        page.locator('.signup').screenshot(path=captures / f'plan-{width}.png')
        button = page.locator('.signup button[form]')
        if button.is_enabled():
            button.click()
            page.wait_for_selector('.liveRotation')
            page.reload()
            page.wait_for_selector('.liveRotation')
            assert 'Tendencia' in page.locator('.liveRotation').text_content()
            assert page.evaluate('Plan.strategy()') == 'Tendencia'
            page.locator('.liveRotation').screenshot(path=captures / f'hoy-{width}.png')
            check('Suscripción')
        else:
            assert page.locator('.warning').count(), 'Formulario bloqueado sin aviso'
        for tab in ('Portada', 'Seguimiento', 'Modelo', 'Experimental', 'Radar', 'Mercados', 'Plan'):
            page.evaluate('tab=>route(tab)', tab)
            if tab == 'Modelo':
                page.locator('#modelComparison summary').click()
                assert page.locator('#modelComparison polyline').count() == 8
                assert page.locator('#modelComparison tbody tr').count() == 8
            check(tab)
            page.screenshot(path=captures / f'{tab}-{width}.png')
        page.close()
    browser.close()
server.shutdown()
assert not errors, errors
