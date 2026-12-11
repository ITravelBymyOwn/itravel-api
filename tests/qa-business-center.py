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
 report_requests=[]
 authenticated=False
 async def serve(route):
  u=urlsplit(route.request.url)
  if u.netloc!='itbmo.fixture':return await route.abort()
  if u.path.startswith('/api/'):
   try: body=route.request.post_data_json
   except: body={}
   if authenticated and body and body.get('action')=='list':
    return await route.fulfill(json={'ok':True,'documents':[],'more':False})
   if body and body.get('action')=='configuration':
    return await route.fulfill(json={'ok':True,'entities':[{'entity_key':'itbmo-cr','display_name':'ITBMO QA','legal_form':'individual','home_country':'CR','config_version':1,'can_edit':False,'accounting_entity_currencies':[{'currency':'CRC','usage':'operating'},{'currency':'USD','usage':'operating'}],'accounting_entity_jurisdictions':[],'accounting_entity_providers':[]}]})
   if body and body.get('action')=='financial_summary':
    return await route.fulfill(json={'ok':True,'report':{'opening_posted':False,'position':dict.fromkeys(['assets','liabilities','equity','accumulated_result','difference','other_net'],'0.00')|{'rows':[]},'results':dict.fromkeys(['income','costs','expenses','net'],'0.00')|{'rows':[]},'funds':dict.fromkeys(['initial','opening','inflows','outflows','closing','difference'],'0.00'),'equity_changes':dict.fromkeys(['initial','opening','contributed','withdrawn','other','net','closing','difference'],'0.00')|{'rows':[]}}})
   if body and body.get('action')=='period_report':
    report_requests.append(body)
    if body.get('code'): return await route.fulfill(json={'ok':True,'report':{'initial':'0.00','closing':'100.00','rows':[{'id':'QA-ASIENTO','date':'2026-12-10','source':'opening','debit':'100.00','credit':'0.00','balance':'100.00'}],'more':False}})
    return await route.fulfill(json={'ok':True,'report':{'history':[],'rows':[{'code':'1100','name':'Bancos','initial':'0.00','debit':'100.00','credit':'0.00','closing':'100.00'},{'code':'3100','name':'Aportes','initial':'0.00','debit':'0.00','credit':'100.00','closing':'-100.00'}],'debit':'100.00','credit':'100.00','closing_debit':'100.00','closing_credit':'100.00'}})
   if body and body.get('action')=='chart_list':
    return await route.fulfill(json={'ok':True,'accounts':[{'code':'1100','name':'Bancos','postable':True},{'code':'1200','name':'Clientes','postable':True},{'code':'3100','name':'Aportes','postable':True}]})
   if body and body.get('action')=='payables_report':
    report_requests.append(body)
    return await route.fulfill(json={'ok':True,'report':{'total':'0.00','aging':dict.fromkeys(['days_0_30','days_31_60','days_61_90','days_over_90'],'0.00'),'overdue':'0.00','without_due_date':'0.00','count':0,'suppliers':0,'ledger':'0.00','documented':'0.00','difference':'0.00','rows':[]}})
   if body and body.get('action')=='receivables_report':
    report_requests.append(body)
    return await route.fulfill(json={'ok':True,'report':{'total':'0.00','accounts':[{'code':'1200','name':'Clientes','balance':'0.00','assigned':'0.00','difference':'0.00'},{'code':'1210','name':'Afiliados','balance':'0.00','assigned':'0.00','difference':'0.00'}],'count':0,'rows':[]}})
   if body and body.get('action')=='formal_journal':
    report_requests.append(body)
    return await route.fulfill(json={'ok':True,'entries':[{'id':'QA-ASIENTO','entry_date':'2026-12-10','currency':'CRC','total':'100.00','lines':[{'code':'1100','debit':'100.00','credit':'0.00','account':{'name':'Bancos'}},{'code':'3100','debit':'0.00','credit':'100.00','account':{'name':'Aportes'}}]}],'more':False})
   if body and body.get('action')=='tax_worksheet':
    report_requests.append(body)
    annual=body['tax']=='isu'
    if body.get('operation')=='calculate':
     return await route.fulfill(json={'ok':True,'sheet':{'status':'calculated','result':{'payable':'0.00','credit_balance':'0.00'}}})
    sheet={'status':'detail','starts':'2026-01-01' if annual else body['period']+'-01','ends':'2026-12-31' if annual else body['period']+'-31','supported':True,'revision':1 if annual else 0,'evidence':'QA' if annual else '', 'can_edit':False,'expense_review_count':0,'unposted_sales':0,'accounting':[],'inputs':{'base':'0.00','used_exemption':'0.00','credits':'0.00','payments':'0.00'} if annual else {},'result':{'exemption':'0.00','gross':'0.00','after_credits':'0.00','payable':'0.00','excess_payments':'0.00'} if annual else None}
    return await route.fulfill(json={'ok':True,'sheet':sheet,'crc':{'status':'ok','entries':0,'missing':0,'rows':[]},'events':{'status':'detail','can_edit':False,'declaration':None,'period_end':sheet['ends'],'payments':[]}})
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
 for section,card in [('ingresos','ventas'),('gastos','comprobantes'),('tesoreria','pago-colaborador'),('contabilidad','configuracion-contable'),('tributacion','tipo-cambio'),('declaraciones','iva-renta'),('documentos','archivo')]:
  await page.locator(f'[data-business-section="{section}"]').click();await page.locator(f'#{card}').wait_for(state='visible')
  assert await page.locator('#business-home').is_hidden()
  assert await page.locator(f'[data-business-section="{section}"]').get_attribute('aria-current')=='page'
  assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
 await page.locator('[data-business-section="estados"]').click()
 await page.get_by_role('heading',name='Estado de situación financiera (balance general)').wait_for()
 await page.locator('#report-tab-resultados').click()
 await page.get_by_role('heading',name='Estado de resultados').wait_for()
 assert await page.locator('#report-balance').is_hidden()
 async with page.expect_download() as dl:
  await page.locator('#report-resultados').get_by_role('button',name='Descargar PDF').click()
 assert (await dl.value).suggested_filename.endswith('.pdf')
 async with page.expect_download() as dl:
  await page.locator('#report-resultados').get_by_role('button',name='Descargar Excel editable').click()
 assert (await dl.value).suggested_filename.endswith('.xlsx')
 await page.locator('#report-tab-patrimonio').click()
 await page.get_by_role('heading',name='Cambios en el patrimonio').wait_for()
 assert 'BORRADOR' in await page.locator('#informes-estados').inner_text()
 await page.locator('#report-tab-comprobacion').click()
 await page.get_by_role('heading',name='Balance de comprobación').wait_for()
 assert await page.locator('#configuracion-contable').is_hidden()
 await page.locator('#report-comprobacion').get_by_role('region',name='Balance de comprobación por cuenta').wait_for()
 assert '1200 · Clientes' in await page.locator('#report-comprobacion').inner_text()
 await page.locator('#report-tab-mayor').click()
 await page.get_by_role('region',name='Libro mayor por cuenta').wait_for()
 assert '1100 · Bancos' in await page.locator('#report-mayor').inner_text()
 assert '3100 · Aportes' in await page.locator('#report-mayor').inner_text()
 await page.get_by_role('button',name='Ver movimientos de 1100 · Bancos').click()
 await page.get_by_role('region',name='Mayor general de la cuenta').wait_for()
 await page.locator('#report-mayor select').select_option('')
 await page.get_by_role('region',name='Libro mayor por cuenta').wait_for()
 assert '3100 · Aportes' in await page.locator('#report-mayor').inner_text()
 await page.locator('#report-tab-diario').click()
 await page.get_by_role('region',name='Libro diario por partida doble').wait_for()
 assert 'QA-ASIENTO' in await page.locator('#report-diario').inner_text()
 assert '3100 · Aportes' in await page.locator('#report-diario').inner_text()
 await page.locator('#report-tab-cobrar').click()
 await page.get_by_role('region',name='Saldos de cuentas por cobrar').wait_for()
 assert '1200 · Clientes' in await page.locator('#report-cobrar').inner_text()
 await page.locator('#report-tab-pagar').click()
 await page.get_by_role('region',name='Detalle de cuentas por pagar').wait_for()
 assert 'Sin comprobantes pendientes' in await page.locator('#report-pagar').inner_text()
 for action in ['formal_journal','receivables_report','payables_report']:
  queries=[r for r in report_requests if r.get('action')==action]
  assert len(queries)==1 and queries[0]['currency']=='CRC'

 assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
 await page.locator('[data-business-section=declaraciones]').click()
 await page.locator('#tax-iva').wait_for()
 assert await page.locator('#tax-isu').is_hidden()
 await page.get_by_role('region',name='Importes del borrador iva').wait_for()
 await page.get_by_role('region',name='Resultado del borrador iva').wait_for()
 assert 'Pendiente de cálculo' in await page.locator('#tax-iva').inner_text()
 assert await page.locator('#tax-iva').get_by_role('button',name='Copiar importe interno').first.is_disabled()
 await page.locator('#tax-tab-isu').click()
 await page.get_by_role('region',name='Importes del borrador isu').wait_for()
 assert await page.locator('#tax-isu').is_visible() and await page.locator('#tax-iva').is_hidden()
 assert '0.00 CRC' in await page.get_by_role('region',name='Resultado del borrador isu').inner_text()
 assert await page.locator('#tax-isu').get_by_role('button',name='Copiar importe interno').first.is_enabled()
 for tax in ['iva','isu']:
  assert len([r for r in report_requests if r.get('action')=='tax_worksheet' and r.get('tax')==tax and not r.get('operation')])==1
 await page.locator('#tax-tab-iva').click()
 await page.locator('#tax-iva input[type=month]').fill('2026-10')
 await page.get_by_role('region',name='Importes del borrador iva').wait_for()
 assert any(r.get('period')=='2026-10' and r.get('tax')=='iva' for r in report_requests)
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
 authenticated=True
 await page.goto(ORIGIN+'/accounting.html#bc-estados')
 await page.get_by_role('heading',name='Estado de situación financiera (balance general)').wait_for()
 assert await page.locator('#ledger').is_visible()
 assert await page.locator('[data-business-section="estados"]').get_attribute('aria-current')=='page'
 await page.goto(ORIGIN+'/accounting.html#informes-diario')
 await page.get_by_role('button',name='Consultar libro diario').wait_for()
 assert await page.locator('#ledger').is_visible()
 assert await page.locator('[data-business-section="estados"]').get_attribute('aria-current')=='page'
 await ctx.close()
 print(f'{width}: 6 módulos, enlace heredado, ingreso inicial oculto, simulador y limpieza OK',flush=True)
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/tmp/chromium'),args=['--no-sandbox'])
  for w in [1440,390]:await check(b,w)
  await b.close()
asyncio.run(main())
