"""Local isolated UI smoke test. No live account, transaction, or provider calls.
Requires Python Playwright and CHROMIUM_EXECUTABLE pointing to a local Chromium.
"""
import asyncio, json, mimetypes, os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.async_api import async_playwright
PUBLIC=Path(__file__).resolve().parents[1]/'public'
ORIGIN='http://itbmo.fixture'
EXPECTED={'ruleVersion':'NET_COMMERCIAL_V2','paidCents':959,'indirectTaxCents':166,'directFeeCents':98,
 'netCommercialBaseCents':695,'commissionCents':209,'remainingCommercialCents':486,'unitContributionCents':456,
 'marginBps':4755,'monthlyAfterFixedCents':41040,'annualAfterFixedCents':492480,'breakEvenVolume':10,
 'agreementViable':True,'assumption':'Ejemplo de transporte simulado.','settlementEligible':False}
async def check(browser,width):
 ctx=await browser.new_context(viewport={'width':width,'height':880},locale='es-CR')
 requests=[]
 async def serve(route):
  u=urlsplit(route.request.url)
  if u.netloc!='itbmo.fixture':return await route.abort()
  if u.path.startswith('/api/'):
   try: body=route.request.post_data_json
   except: body={}
   if body and body.get('action')=='creator_journal_queue':
    return await route.fulfill(json={'ok':True,'rows':[{'payment_id':'00000000-0000-4000-8000-000000000001','creator_code':'TEST','commission_cents':209,'capture_reference':'QA-TEST','sale_date':'2026-12-10','accrual_id':None,'settlement_review':False}],'more':False,'can_post':True})
   if body and body.get('action')=='creator_journal_action':
    return await route.fulfill(json={'ok':True,'journal':{'status':'posted','id':'QA-FIXTURE'} if body['post'] else {'status':'preview','date':'2026-12-10','currency':'CRC','amount':1045,'debit':'5300','credit':'2110'}})
   if body and body.get('action')=='creator_quote_net':
    requests.append(body['scenario']);return await route.fulfill(json={'ok':True,'quote':EXPECTED})
   if body and body.get('action')=='creator_net_queue':
    return await route.fulfill(json={'ok':True,'sales':[{'payment_id':'00000000-0000-4000-8000-000000000001','code':'TEST','paid_at':'2026-12-10T10:00:00Z','paid_amount':9.59,'review_state':'review_ready'}],'more':False})
   if body and body.get('action')=='creator_net_reconcile':
    requests.append(body)
    return await route.fulfill(json={'ok':True,'result':{'status':'reconciled' if body['confirm'] else 'preview','evidence':{'gross_cents':959,'tax_cents':166,'fee_cents':98,'base_cents':695,'commission_cents':209,'eligible_at':'2026-12-11T12:00:00Z'}}})
   return await route.fulfill(json={'ok':False,'code':'SESSION_REQUIRED'})
  path=PUBLIC/u.path.lstrip('/')
  if path.is_file():return await route.fulfill(path=str(path),content_type=mimetypes.guess_type(path.name)[0] or 'application/octet-stream')
  return await route.fulfill(status=404,body='')
 await ctx.route('**/*',serve)
 page=await ctx.new_page()
 await page.goto(ORIGIN+'/accounting.html')
 await page.wait_for_function("document.querySelector('#ledger').classList.contains('bc-navigation-ready')")
 assert await page.locator('#ledger').is_hidden() # no session
 # Simulate only the successful authorization response at the UI boundary.
 await page.evaluate("document.querySelector('#ledger').hidden=false")
 await page.locator('#business-home').wait_for(state='visible')
 for section,card in [('ingresos','ventas'),('gastos','comprobantes'),('tesoreria','pago-colaborador'),('contabilidad','configuracion-contable'),('tributacion','iva-renta'),('documentos','archivo')]:
  await page.locator(f'[data-business-section="{section}"]').click();await page.locator(f'#{card}').wait_for(state='visible')
  assert await page.locator('#business-home').is_hidden()
  assert await page.locator(f'[data-business-section="{section}"]').get_attribute('aria-current')=='page'
  assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
 await page.evaluate("location.hash='#pago-colaborador'")
 await page.locator('#pago-colaborador').wait_for(state='visible')
 await page.locator('#creator-journal-panel summary').click()
 await page.get_by_role('button',name='Verificar devengo').click()
 await page.get_by_role('button',name='Contabilizar asiento').wait_for(state='visible')
 assert '5300' in await page.locator('#creator-journal-list').inner_text()
 assert '1045' in await page.locator('#creator-journal-list').inner_text()
 assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
 await page.get_by_role('button',name='Contabilizar asiento').click()
 await page.wait_for_function("document.querySelector('#creator-journal-status').textContent !== 'Consultando comisiones…'")
 await page.locator('[data-business-section="inicio"]').click()
 await page.locator('#business-home').wait_for(state='visible')
 await page.goto(ORIGIN+'/creator-portal.html?lang=es')
 assert await page.locator('#admin').is_hidden()
 # Fixture-only display; the server authorization is tested independently.
 await page.evaluate("document.querySelector('#admin').hidden=false")
 await page.locator('#simulador-rentabilidad summary').click()
 await page.locator('#net-simulation-example').click()
 await page.locator('#net-simulation-form button[type=submit]').click()
 await page.locator('#net-simulation-results').wait_for(state='visible')
 assert len(requests)==1 and requests[0]['regularPriceCents']==1199 and requests[0]['morFeeCents']==98
 assert 'Base comercial neta' in await page.locator('#net-simulation-results').inner_text()
 assert 'Simulación, no liquidable' in await page.locator('#net-simulation-status').inner_text()
 assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
 await page.locator('#net-simulation-form button[type=reset]').click()
 assert await page.locator('#net-simulation-results').is_hidden()
 await page.locator('#net-review-refresh').click()
 await page.get_by_role('button',name='Verificar y calcular').click()
 await page.get_by_role('button',name='Confirmar conciliación').wait_for(state='visible')
 assert 'Base neta' in await page.locator('#net-review-list').inner_text()
 assert requests[-1]['confirm'] is False
 await page.get_by_role('button',name='Confirmar conciliación').click()
 await page.wait_for_function("document.querySelector('#net-review-status').textContent !== 'Consultando ventas…'")
 assert requests[-1]['confirm'] is True
 assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
 await ctx.close()
 print(f'{width}: 6 módulos, enlace heredado, ingreso inicial oculto, simulador y limpieza OK',flush=True)
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/tmp/chromium'),args=['--no-sandbox'])
  for w in [1440,390]:await check(b,w)
  await b.close()
asyncio.run(main())
