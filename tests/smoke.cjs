'use strict';
// Recorrido visual con Playwright (no corre en GitHub Actions): npx playwright install chromium && node tests/smoke.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const base=process.env.PBA_URL||pathToFileURL(path.join(__dirname,'../index.html')).href;
const output=process.env.PBA_SCREENSHOTS;
async function check(page, hash){
  await page.goto(base+hash);
  await page.locator('h1').first().waitFor();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),hash+' con desborde');
}
async function checkListInset(page){
  const list=page.locator('ul.panel.work-list').first();
  assert(await list.evaluate(el=>{
    const row=el.querySelector('li');
    const left=row.firstElementChild.getBoundingClientRect().left-el.getBoundingClientRect().left;
    const padding=parseFloat(getComputedStyle(row).paddingRight);
    return left>=16&&padding>=16;
  }));
  return list;
}
const mainChart=page=>page.locator('section.panel .chart').first();
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined});
  try{
    for(const width of [375,1440]){
      const page=await browser.newPage({viewport:{width,height:970},reducedMotion:'reduce'});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      for(const theme of ['light','dark']){
        // Inicio: cifras, flujo y claves
        await check(page,'#inicio');
        if(theme==='dark')await page.getByRole('button',{name:'Cambiar tema'}).click();
        assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
        await page.getByRole('heading',{name:'Gasto Público PBA'}).waitFor();
        assert(await page.evaluate(async()=>{
          await document.fonts.load('700 16px "DM Sans"');
          return [...document.fonts].some(font=>font.family==='DM Sans'&&font.status==='loaded');
        }));
        assert((await page.locator('.metrics').innerText()).includes('58,65'));
        assert.equal(await page.locator('.key-card').count(),4);
        const flow=page.locator('#flujo-fiscal');
        assert.equal(await page.locator('.metrics + #flujo-fiscal').count(),1);
        assert.equal(await flow.locator('.flow-ribbons path').count(),width===375?0:11);
        await flow.getByRole('button',{name:/Impuestos provinciales/}).click();
        await flow.getByRole('button',{name:/Servicios sociales/}).click();
        assert.equal(await flow.locator('[aria-expanded="true"]').count(),2);
        await flow.getByRole('button',{name:'Cada $100',exact:true}).click();
        assert.match(await flow.locator('.flow-in').innerText(),/39,01/);
        await page.reload();
        assert.equal(await flow.locator('[aria-expanded="true"]').count(),2);
        if(output){fs.mkdirSync(output,{recursive:true});await flow.screenshot({path:path.join(output,`flujo-${width}-${theme}.png`)});}

        // Presupuesto 2027
        await check(page,'#presupuesto');
        assert.equal(await page.locator('.subnav a').count(),5);
        assert.equal(await page.locator('.waterfall rect').count(),6);
        await check(page,'#presupuesto?vista=gasto');
        assert.equal(await page.locator('.tm-tile').count(),5);
        assert.equal(await page.locator('.area-card').count(),48);
        await page.getByRole('button',{name:'Quién lo administra',exact:true}).click();
        assert.equal(await page.locator('.tm-tile').count(),48);
        assert(page.url().includes('composicion=who'));
        await page.locator('.tm-tile[data-area="direccion-general-de-cultura-y-educacion"]').click();
        await page.getByRole('dialog').waitFor();
        assert.match(await page.getByRole('dialog').innerText(),/14\.469\.635\.870\.000/);
        await page.keyboard.press('Escape');
        await page.getByRole('dialog').waitFor({state:'hidden'});
        await check(page,'#provincia?vista=gastos&area=ministerio-de-salud');
        await page.getByRole('dialog').getByRole('heading',{name:'Ministerio de Salud'}).waitFor();
        await page.getByRole('button',{name:'Cerrar'}).click();
        await check(page,'#presupuesto?vista=cambios');
        assert.equal(await page.locator('.diverging li').count(),16);
        assert.match(await page.locator('.metrics').innerText(),/\+12,6% real/);
        assert.match(await page.locator('main').innerText(),/21,1%/);
        await page.getByRole('button',{name:'Finalidades',exact:true}).click();
        assert.equal(await page.locator('.diverging li').count(),5);
        await check(page,'#provincia?vista=ingresos');
        assert.equal(await page.locator('.tm-tile').count(),10);
        assert.match(await page.locator('main').innerText(),/12,94\s+billones/);
        assert.match(await page.locator('main').innerText(),/14,92\s+billones/);
        await check(page,'#provincia?vista=avance');
        assert(page.url().includes('#provincia')||page.url().includes('#cuentas'));
        assert.equal(await page.locator('.subnav a').count(),3);
        const previousCuts=page.locator('.previous-cuts');
        assert.equal(await previousCuts.getAttribute('open'),null);
        assert.equal(await page.locator('#ejecucion-organismos .exec-list li').count(),12);
        await page.getByRole('button',{name:'Menor % ejecutado',exact:true}).click();
        assert(page.url().includes('orden=low'));
        await page.getByRole('link',{name:'Ver los 48 organismos'}).click();
        assert.equal(await page.locator('#ejecucion-organismos .exec-list li').count(),48);
        assert.match(await page.locator('#cuentas-septiembre').innerText(),/717\.433\s+millones/);
        assert.match(await page.locator('#cuentas-septiembre').innerText(),/158\.624\s+millones/);
        assert.equal(await page.locator('#cuentas-septiembre svg.chart circle').count(),8);
        assert.equal(await page.locator('#cgp-organization option').count(),57);
        await page.locator('#cgp-organization').selectOption('53');
        assert(page.url().includes('organismo26=53'));
        assert.match(await page.locator('#organismos-septiembre').innerText(),/541\.183\s+millones/);
        assert.match(await page.getByRole('link',{name:/Ver cuadro económico/}).getAttribute('href'),/53_Econ2\.htm$/);
        await page.locator('#monthly-tax').selectOption('Automotores');
        assert.equal(await page.locator('#recaudacion-mensual .diverging li').count(),9);
        assert(page.url().includes('impuesto=Automotores'));
        await previousCuts.locator('summary').click();
        assert.match(await previousCuts.innerText(),/876\.057\s+millones/);
        await previousCuts.getByRole('button',{name:'Diferencia en pesos de 2026',exact:true}).click();
        assert(page.url().includes('medida26=amount'));
        assert.notEqual(await previousCuts.getAttribute('open'),null);
        assert.match(await page.locator('#gasto-septiembre').innerText(),/33,15\s+billones/);
        await page.getByText('Ver las funciones dentro de cada finalidad',{exact:true}).click();
        assert.match(await page.locator('#gasto-septiembre').innerText(),/Vivienda y Urbanismo/);
        if(output)await page.locator('#gasto-septiembre').screenshot({path:path.join(output,`gasto-septiembre-${width}-${theme}.png`)});
        await check(page,'#presupuesto?vista=deuda');
        assert.match(await page.locator('main').innerText(),/18,47\s+billones/);
        assert.match(await page.locator('main').innerText(),/72,4%/);
        assert.match(await page.locator('main').innerText(),/−16% real/);
        assert.match(await page.locator('#vencimientos-deuda').innerText(),/3,47\s+billones/);
        assert.equal(await page.locator('#peso-deuda .chart circle').count(),6);
        await check(page,'#cuentas?vista=votado');
        assert.match(await page.locator('main').innerText(),/Resolución 501\/2026/);
        const amendments=await checkListInset(page);
        if(output)await amendments.screenshot({path:path.join(output,`modificaciones-${width}-${theme}.png`)});
        await check(page,'#presupuesto?vista=anexos');
        assert.match(await page.locator('main').innerText(),/531\.425/);
        assert.match(await page.getByRole('link',{name:'Abrir planillas'}).getAttribute('href'),/\.pdf#page=131$/);
        const documents=await checkListInset(page);
        if(output)await documents.screenshot({path:path.join(output,`planillas-${width}-${theme}.png`)});

        // Mi municipio
        await check(page,'#inicio');
        await page.getByRole('link',{name:'Buscar mi municipio'}).click();
        await page.getByRole('heading',{level:1,name:'¿Qué llega a mi municipio?'}).waitFor();
        assert.equal(await page.locator('.map path').count(),135);
        assert.equal(await page.locator('#district-select option').count(),135);
        await page.getByRole('heading',{name:'La Plata',exact:true}).waitFor();
        assert.match(await page.locator('#district-fiscal').innerText(),/Enero–julio/);
        assert.match(await page.locator('#district-works').innerText(),/Presupuesto 2026/);
        assert.match(await page.locator('#district-info').innerText(),/Enero–septiembre 2026/i);
        await page.locator('#district-decentralized summary').click();
        assert.match(await page.locator('#district-decentralized').innerText(),/Inmobiliario Rural/);
        await page.locator('#district-decentralized summary').click();
        assert(await page.locator('#district-ranking li').count()>=20);
        if(output)await page.screenshot({path:path.join(output,`municipios-${width}-${theme}.png`),fullPage:true});
        await page.locator('#district-select').selectOption({label:'Bahía Blanca'});
        await page.getByRole('heading',{name:'Bahía Blanca',exact:true}).waitFor();
        await page.locator('#district-indicator').selectOption('real');
        await page.reload();
        await page.getByRole('heading',{name:'Bahía Blanca',exact:true}).waitFor();
        assert.equal(await page.locator('#district-indicator').inputValue(),'real');
        await page.locator('#district-compare-select').selectOption({label:'La Plata'});
        assert.match(await page.locator('#district-compare').innerText(),/La Plata/);
        await page.getByRole('link',{name:'Ver las cuentas de los 135 municipios'}).click();
        const municipalAccounts=page.locator('#municipal-accounts');
        assert.match(await municipalAccounts.innerText(),/213\.059\s+millones/);
        assert.match(await municipalAccounts.innerText(),/28,8%/);
        assert.equal(await page.locator('#historia-municipal .chart circle').count(),10);
        await page.locator('#municipal-series').selectOption('deficit');
        await page.locator('#municipal-function').selectOption('waste');
        assert.match(await page.locator('#funcion-municipal').innerText(),/11,2% del gasto en 2025/);
        await page.getByText('Ver todas las funciones',{exact:true}).click();
        assert.equal(await page.locator('.municipal-regions tbody tr').count(),13);
        if(output)await municipalAccounts.screenshot({path:path.join(output,`cuentas-municipales-${width}-${theme}.png`)});
        await page.reload();
        assert.equal(await page.locator('#municipal-series').inputValue(),'deficit');
        assert.equal(await page.locator('#municipal-function').inputValue(),'waste');
        assert.equal(await page.locator('#district-select').inputValue(),'06056');

        // Historia
        await check(page,'#evolucion');
        assert.equal(await mainChart(page).locator('circle').count(),23);
        assert.equal(await mainChart(page).locator('circle.hollow').count(),2);
        await page.getByRole('button',{name:'% del PBG',exact:true}).click();
        assert.equal(await mainChart(page).locator('circle').count(),20);
        await check(page,'#evolucion?serie=pbgShare');
        assert.equal(await page.getByRole('button',{name:'% del PBG',exact:true}).getAttribute('aria-pressed'),'true');
        await page.locator('#history-metric').selectOption('staffCount');
        assert.equal(await mainChart(page).locator('circle').count(),39);
        await page.locator('#history-from').selectOption('2005');
        assert.match(await page.locator('.compare-years').innerText(),/2005 → 2025/);
        await page.getByRole('button',{name:'Recaudación propia',exact:true}).click();
        assert.equal(await page.locator('#composicion-historica .stacked path.area').count(),5);
        assert.equal(await page.locator('#empleo .ranking li').count(),24);
        if(output)await page.screenshot({path:path.join(output,`historia-${width}-${theme}.png`),fullPage:true});

        // Fuentes
        await check(page,'#fuentes');
        // budget2026 y works2026 repiten las fichas de las planillas consolidadas y de la Planilla H.
        assert.equal(await page.locator('.source-list a').count(),Object.keys(require('../data/sources.json')).filter(k=>!['budget2026','works2026'].includes(k)).length);
        assert.equal(await page.locator('.source-list p').filter({hasText:'undefined'}).count(),0);
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close();}
  console.log('Cinco secciones, rutas anteriores, mapa e indicadores, composición, variaciones y series: 375/1440 px, claro/oscuro, sin errores.');
})().catch(e=>{console.error(e);process.exitCode=1;});
