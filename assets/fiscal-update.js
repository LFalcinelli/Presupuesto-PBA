'use strict';

const fiscalUpdate = PBA_DATA['fiscal-update'];
const september = PBA_DATA['execution-september'];
const municipalReport = PBA_DATA['municipal-report'];
const originalBudget = PBA_DATA.budget2026;
const inflationAdjustedChange = (amount, base, factor) => base > 0 ? 100 * (amount / base / factor - 1) : null;
const ipcThrough = month => fiscalUpdate.ipcRatios[month];
const quarterLabels = {
  administration:'Administración gubernamental', security:'Seguridad y justicia', social:'Servicios sociales',
  economic:'Servicios económicos', debt:'Servicios de la deuda pública'
};

function changeLabel(value){
  if(value===null) return '<span class="small">Sin base</span>';
  if(Math.abs(value)<0.05) return '<strong>sin cambio real</strong>';
  return '<strong class="'+(value<0?'red':value>0?'green':'')+'">'+signedPct(value)+'</strong>';
}

function comparisonTable(rows, columns, factor, label){
  return '<div class="table-wrap" tabindex="0" role="region" aria-label="'+esc(label)+'"><table class="comparison-table"><thead><tr>'+
    '<th scope="col">Rubro</th>'+columns.map(col=>'<th scope="col" class="num">'+esc(col)+'</th>').join('')+
    '<th scope="col" class="num">Cambio real</th></tr></thead><tbody>'+
    rows.map(([name,before,after])=>'<tr><th scope="row">'+esc(name)+'</th><td class="num" data-column="'+esc(columns[0])+'" title="'+esc(exact(before))+'">'+money(before).replaceAll('\u00a0',' ')+'</td>'+
      '<td class="num" data-column="'+esc(columns[1])+'" title="'+esc(exact(after))+'">'+money(after).replaceAll('\u00a0',' ')+'</td><td class="num" data-column="Cambio real">'+changeLabel(inflationAdjustedChange(after,before,factor))+'</td></tr>').join('')+
    '</tbody></table></div>';
}

function changeBars(rows){
  return diverging(rows.filter(([,value])=>value!==null).map(([label,value],id)=>({id,label,value})),
    {format:signedPct,label:'Variaciones reales'});
}

const taxLabels=['Total de impuestos propios','Ingresos Brutos','Inmobiliario','Automotores','Sellos','Otros recursos tributarios'];

function monthlyTax(q){
  const monthly=fiscal.taxes.monthly;
  const selected=Math.max(0,taxLabels.indexOf(q.get('impuesto')));
  const changes=monthly.priceRatios.map((factor,i)=>[
    monthName(i+1),inflationAdjustedChange(monthly[2026][i][selected],monthly[2025][i][selected],factor)
  ]);
  return '<article class="panel section-tight" id="recaudacion-mensual"><h3>Cómo cambió la recaudación mes a mes</h3>'+
    '<p class="small">Cada mes de 2026 frente al mismo mes de 2025, descontando la inflación.</p>'+
    '<label class="field">Qué querés ver<select id="monthly-tax">'+taxLabels.map((label,i)=>
      '<option'+(i===selected?' selected':'')+'>'+label+'</option>').join('')+'</select></label><div class="compact">'+changeBars(changes)+'</div>'+
    '<p class="small compact no-bottom">Cada comparación usa el IPC Pampeana de ese mes. '+source('taxTables','Planillas de recaudación')+' · '+source('ipc','IPC de INDEC')+'</p></article>';
}

function percentBars(rows){
  return '<ul class="fiscal-changes">'+rows.map(([name,value])=>'<li><div><span>'+esc(name)+'</span><strong>'+digits(value,1)+'%</strong></div>'+
    '<span class="track" aria-hidden="true"><span class="fill" style="width:'+value+'%"></span></span></li>').join('')+'</ul>';
}

function latestFiscal(){
  const latest=september.years[2026].amounts;
  const transferTotal=geo.districts.reduce((sum,d)=>sum+d.current[0],0);
  return '<section class="section">'+brief('Al 30 de septiembre de 2026','Las cuentas bonaerenses a septiembre','Ingresos, gastos, deuda y fondos girados a los municipios.')+
    '<div class="paths latest-fiscal">'+[
      [accountsRoute('ejecucion'),money(latest.financialResult*million),'Resultado financiero a septiembre','La Provincia tuvo superávit antes de intereses y déficit después.'],
      [accountsRoute('deuda'),money(fiscalUpdate.debt.september.arsMillions*million),'Deuda provincial a septiembre','Ver en qué monedas se paga y con quién está contraída.'],
      [route('municipio'),money(transferTotal),'Transferencias a los 135 municipios','Consultá tu partido y las obras previstas en el presupuesto 2026.']
    ].map(([href,amount,title,note])=>'<a class="panel story-link" href="'+href+'"><span class="metric">'+amount+'</span><h3>'+title+'</h3><p>'+note+'</p><span class="action">Explorar →</span></a>').join('')+
    '</div></section>';
}

function septemberAccounts(){
  const years=Object.keys(september.years).map(Number);
  const previous=september.years[2025], current=september.years[2026];
  const a=current.amounts, last=previous.amounts, ipc=current.ipc/previous.ipc;
  const detail=september.supplement;
  const delta=key=>inflationAdjustedChange(a[key],last[key],ipc);
  const balanceShare=(year,key)=>100*september.years[year].amounts[key]/september.years[year].amounts.income;
  const resultShare=value=>(value<0?'−':'+')+digits(Math.abs(value),1)+'%';
  const lines=[['primaryResult','Antes de intereses','var(--green)'],['financialResult','Después de intereses','var(--red)']].map(([key,name,color])=>
    ({name,color,values:Object.fromEntries(years.map(year=>[year,balanceShare(year,key)]))}));
  const h1=PBA_DATA['execution-2026'].rows.find(r=>r.id==='financialResult').h1_2026;
  const quarter=a.financialResult-h1;
  const incomeGroups={ownTax:'Impuestos provinciales', nationalTax:'Impuestos de origen nacional',
    socialContributions:'Aportes a la seguridad social', currentTransfersIn:'Transferencias corrientes recibidas', nonTax:'Recursos no tributarios',
    sales:'Venta de bienes y servicios', operation:'Ingresos de operación', rents:'Rentas de la propiedad cobradas',capitalIncome:'Ingresos de capital'};
  return '<section id="cuentas-septiembre" class="section">'+brief('Enero–septiembre de 2026 · provisorio','El déficit se redujo hasta septiembre',
    'La Provincia tuvo superávit antes de los intereses de la deuda. Después de incluirlos, el gasto superó los ingresos.')+
    '<div class="metrics">'+card('Ingresos',money(a.income*million),signedPct(delta('income'))+' real frente a enero–septiembre de 2025')+
    card('Resultado antes de intereses',money(a.primaryResult*million),resultShare(balanceShare(2026,'primaryResult'))+' de los ingresos')+
    card('Resultado después de intereses',money(a.financialResult*million),resultShare(balanceShare(2026,'financialResult'))+' de los ingresos','red')+'</div>'+
    '<div class="grid-two section-tight"><article class="panel"><h3>Cuatro cortes comparables</h3><p class="small">Resultados acumulados de enero a septiembre, como proporción de los ingresos de cada año.</p>'+
    lineChart({years,series:lines,format:resultShare,axisFormat:v=>digits(v)+'%',label:'Resultado primario y financiero a septiembre, 2023 a 2026',narrow:narrow()})+
    '</article><article class="panel"><h3>Qué cambió entre julio y septiembre</h3>'+
    bars([['Déficit acumulado a junio',h1*million,Math.abs(h1*million),'deficit'],
      ['Superávit de julio a septiembre',quarter*million,Math.abs(h1*million),'income'],
      ['Déficit acumulado a septiembre',a.financialResult*million,Math.abs(h1*million),'deficit']])+
    '<p class="small compact no-bottom">La cifra de julio a septiembre surge de restar los dos acumulados publicados. Puede incluir revisiones de meses anteriores. '+source('execution2026','Informe a junio')+'</p></article></div>'+
    '<details class="income-details"><summary>Ver los montos de los cuatro años</summary><div class="table-wrap"><table class="comparison-table q3-year-table"><thead><tr><th scope="col">Año</th>'+
    ['Ingresos','Gastos','Antes de intereses','Después de intereses'].map(label=>'<th scope="col" class="num">'+label+'</th>').join('')+
    '</tr></thead><tbody>'+years.map(year=>'<tr><th scope="row">'+year+'</th>'+Object.entries({income:'Ingresos',spending:'Gastos',primaryResult:'Antes de intereses',financialResult:'Después de intereses'}).map(
      ([key,label])=>'<td class="num" data-column="'+label+'">'+money(september.years[year].amounts[key]*million).replaceAll('\u00a0',' ')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>'+
    '<div class="panel section-tight"><h3>De dónde salieron los ingresos</h3><div class="grid-two"><div>'+
    bars(['ownTax','nationalTax','socialContributions','currentTransfersIn'].map(key=>[incomeGroups[key],a[key]*million,a.income*million,'income']))+
    '</div><div><p class="small">Cambio real frente al mismo corte de 2025.</p>'+changeBars(['ownTax','nationalTax','socialContributions','currentTransfersIn'].map(key=>[incomeGroups[key],delta(key)]))+'</div></div>'+
    '<details class="flow-fold"><summary>Ver los montos de cada rubro</summary>'+
    comparisonTable(Object.entries(incomeGroups).map(([key,name])=>[name,last[key]*million,a[key]*million]),['Ene–sep 2025','Ene–sep 2026'],ipc,'Ingresos a septiembre')+'</details>'+
    '<details class="flow-fold"><summary>Cómo se componen los impuestos de origen nacional</summary>'+
    bars([['Distribución secundaria de coparticipación',detail.secondaryDistribution,a.nationalTax*million,'income'],
      ['Ley de Financiamiento Educativo',detail.educationLaw,a.nationalTax*million,'income'],
      ['Otros regímenes',a.nationalTax*million-detail.secondaryDistribution-detail.educationLaw,a.nationalTax*million,'']])+
    '<p class="small compact no-bottom">Por separado, las transferencias corrientes del Gobierno nacional y sus empresas sumaron '+money(detail.nationalTransfers)+'. '+source('lrfQ3','Responsabilidad Fiscal · planilla 1.4')+'</p></details></div>'+
    '<p class="small compact no-bottom">Las variaciones reales usan el IPC promedio de la región Pampeana de enero a septiembre. '+source('executionQ32026','Informe 2026','#page=14')+
    ' · '+source('executionQ32025','Informe 2025','#page=16')+' · '+source('executionQ32024','Informe 2024','#page=14')+' · '+source('executionQ32023','Informe 2023')+'</p></section>';
}

function septemberSpending(){
  const {2025:previous,2026:current}=fiscalUpdate.september;
  const officialAmounts=year=>({...september.years[year].amounts,total:september.years[year].amounts.spending});
  const amount26=officialAmounts(2026), amount25=officialAmounts(2025);
  const detail=september.supplement;
  const ratio=ipcThrough(9);
  const compare=(key,a=amount26,b=amount25)=>inflationAdjustedChange(a[key],b[key],ratio);
  const econLabels={
    current:'Gasto corriente', capital:'Gasto de capital', staff:'Personal', benefits:'Prestaciones de la seguridad social',
    transfers:'Transferencias corrientes', interest:'Intereses', investment:'Inversión real directa',
    capitalTransfers:'Transferencias de capital', financialInvestment:'Inversión financiera dentro del gasto de capital'
  };
  const categories=Object.entries(quarterLabels).sort(([a],[b])=>current.purpose[b]-current.purpose[a]);
  const columnLabels=['Ene–sep 2025','Ene–sep 2026'];
  return '<section class="section" id="gasto-septiembre">'+brief('Ejecución · enero a septiembre','¿En qué cambió el gasto en 2026?','Obligaciones de gasto registradas por la Provincia en los primeros nueve meses. Se comparan los mismos meses de ambos años.')+
    '<div class="metrics">'+card('Gasto devengado a septiembre',money(amount26.total*million),signedPct(compare('total'))+' tras ajustar por inflación')+
    card('Gasto corriente',money(amount26.current*million),signedPct(compare('current'))+' real frente a 2025')+
    card('Gasto de capital',money(amount26.capital*million),signedPct(compare('capital'))+' real frente a 2025')+'</div>'+
    '<div class="grid-two comparison"><article class="panel"><h3>¿Para qué se gastó?</h3><p class="small">Variación real del gasto por finalidad.</p>'+
    changeBars(categories.map(([k,name])=>[name,compare(k,current.purpose,previous.purpose)]))+
    '</article><article class="panel"><h3>¿Qué tipo de gasto cambió?</h3><p class="small">Rubros seleccionados, ajustados por inflación.</p>'+
    changeBars(['staff','benefits','transfers','interest','investment'].map(k=>[econLabels[k],compare(k)]))+'</article></div>'+
    '<details class="income-details"><summary>Ver los montos por tipo de gasto</summary><p class="small">Personal, prestaciones, transferencias e intereses forman parte del gasto corriente. La inversión, las transferencias de capital y la inversión financiera integran el gasto de capital.</p>'+
    comparisonTable(Object.entries(econLabels).map(([k,name])=>[name,amount25[k]*million,amount26[k]*million]),columnLabels,ratio,'Gasto por clasificación económica')+
    '<p class="small compact no-bottom">El informe 2026 utiliza el dato definitivo de 2025: '+money(amount25.interest*million)+' de intereses. El informe de 2025 mostraba '+money(september.initial2025.interest*million)+'.</p></details>'+
    '<details class="income-details"><summary>Ver las funciones dentro de cada finalidad</summary>'+
    categories.map(([k,name])=>{
      const rows=Object.entries(current.functions[k]).map(([code,[label,amount]])=>[label,previous.functions[k][code]?.[1]??null,amount]);
      rows.sort((a,b)=>b[2]-a[2]);
      return '<h4>'+name+'</h4>'+comparisonTable(rows,columnLabels,ratio,name);
    }).join('')+'</details>'+
    '<div class="grid-two section-tight"><article class="panel"><h3>Inversión real directa</h3><p>De los '+money(amount26.investment*million)+', '+money(detail.construction)+' correspondieron a construcciones.</p>'+
    bars([['Construcciones',detail.construction,amount26.investment*million,''],['Maquinaria y equipo',detail.machines,amount26.investment*million,'']])+'</article>'+
    '<article class="panel"><h3>Transferencias a municipios registradas como gasto</h3>'+
    bars([['Corrientes',amount26.municipalities*million,amount26.municipalities*million,''],['De capital',detail.municipalCapitalTransfers,amount26.municipalities*million,'']])+
    '<p class="small compact no-bottom">Cifras devengadas. Los fondos efectivamente girados se consultan en <a href="#municipio">Mi municipio</a>.</p></article></div>'+
    '<p class="small compact no-bottom">Rubros económicos del informe de ejecución. Finalidades y funciones de Contaduría. '+source('executionQ32026','Informe 2026','#page=14')+' · '+source('cgpFunctions2026','Funciones 2026')+' · '+source('cgpFunctions2025','Funciones 2025')+' · '+source('lrfQ3','Responsabilidad Fiscal')+'</p></section>';
}

function septemberOrganizations(q){
  const rows=september.organizations;
  const groups={central:'Administración Central',decentralized:'Organismos descentralizados',
    pensions:'Instituciones previsionales',unconsolidated:'Organismos fuera del consolidado'};
  const selected=rows.find(row=>row.code===q.get('organismo26'))||rows.find(row=>row.code==='84');
  const guideRoot=new URL('cuadros/guias/TOMO_I/',sources.cgpQuarter[1]).href;
  const dgaHref=guideRoot+'DGA_'+selected.code+'.htm';
  const detail=[['Gasto corriente',selected.current,selected.total,''],['Gasto de capital',selected.capital,selected.total,'income']];
  return '<section class="section" id="organismos-septiembre">'+brief('Contaduría · enero a septiembre','Cuánto registró cada organismo',
    'Elegí una de las '+rows.length+' jurisdicciones y entidades del índice oficial. Cada ficha enlaza a sus cuadros de gasto.')+
    '<article class="panel"><label class="field">Organismo<select id="cgp-organization">'+Object.entries(groups).map(([id,label])=>
      '<optgroup label="'+label+'">'+rows.filter(row=>row.group===id).sort((a,b)=>a.name.localeCompare(b.name,'es-AR')).map(row=>
        '<option value="'+row.code+'"'+(row===selected?' selected':'')+'>'+esc(row.name)+'</option>').join('')+'</optgroup>').join('')+
    '</select></label><div class="grid-two compact"><div><p class="eyebrow">'+groups[selected.group]+'</p><h3>'+esc(selected.name)+'</h3>'+
    '<p class="metric moneyline" title="'+esc(exact(selected.total))+'">'+money(selected.total)+'</p><p class="small">Gastos corrientes y de capital devengados.</p></div>'+
    '<div>'+(selected.total?bars(detail):'<p class="small">El cuadro registra cero en gastos corrientes y de capital.</p>')+'</div></div>'+
    '<div class="actions compact"><a href="'+esc(dgaHref)+'" target="_blank" rel="noopener" class="button">Ver funciones e incisos ↗</a>'+
    '<a href="'+esc(guideRoot+'Html/'+selected.code+'_Econ2.htm')+'" target="_blank" rel="noopener" class="button">Ver cuadro económico ↗</a></div>'+
    '<p class="small compact no-bottom">Los cuadros individuales pueden incluir transferencias entre organismos. La suma de fichas no equivale al gasto consolidado. '+source('cgpQuarter','Abrir el índice de septiembre')+'</p></article></section>';
}

function budgetPurposeComparison(){
  const rows=composition.purpose.map(({id,label,millions})=>[label,fiscalUpdate.closing2026PurposeMillions[id]*million,millions*million]);
  return '<details class="income-details"><summary>Comparar también con el cierre estimado para 2026</summary>'+
    '<p class="small">Otra referencia para las finalidades: el gasto que el Ejecutivo estima para todo 2026. Se usa el mismo supuesto de inflación promedio de '+inflationLabel+' para 2027.</p>'+
    comparisonTable(rows,['Cierre est. 2026','Proyecto 2027'],1+inflation,'Proyecto 2027 frente al cierre estimado')+
    '<p class="small compact no-bottom">'+source('project','Cuadro 8 del Mensaje 2027','#page=88')+'</p></details>';
}

function budgetAmendments(){
  return '<section class="section">'+brief('Modificaciones 2026','Qué cambió después de aprobarse el presupuesto','Resoluciones publicadas en el Boletín Oficial. Cada acto indica qué partida cambia y con qué recursos.')+
    '<ul class="panel work-list">'+[
      ['amendment62','Resolución 62/2026',46616949256,'Amplía créditos de la Administración Provincial.'],
      ['amendment22','Resolución 22/2026',45383688389,'Amplía créditos con remanentes de ejercicios anteriores.'],
      ['amendment501','Resolución 501/2026, art. 4°',1225150365000,'Amplía el presupuesto de gastos del IPS. El acto también modifica recursos y transferencias internas.'],
      ['amendment529','Resolución 529/2026',null,'Redistribuye partidas dentro del presupuesto. El acto permite rastrear qué créditos cedieron y cuáles recibieron fondos.']
    ].map(([key,title,amount,note])=>'<li><div><strong>'+source(key,title)+'</strong><small>'+note+'</small></div>'+
      (amount?'<strong class="amt" title="'+esc(exact(amount))+'">'+money(amount)+'</strong>':'<span class="small">Reasignación</span>')+'</li>').join('')+
    '</ul><p class="small compact no-bottom">Los actos abarcan distintos organismos y pueden incluir movimientos entre ellos. El crédito vigente consolidado requiere un cuadro que reúna todas las modificaciones del período.</p></section>';
}

function provincialDebt(){
  const d=fiscalUpdate.debt, sep=d.september, jun=d.june, ex=PBA_DATA['execution-sep-2026'];
  const stock=sep.arsMillions*million, real=100*((1+d.vsDecember2025.ars/100)/ex.ipcPampeana.dec2025ToSep2026-1);
  const perPerson=stock/population(2026);
  const interestShare=100*p.interestMillions*million/p.income;
  const years=Object.keys(d.incomeIndicators).map(Number);
  const toPlot=Object.fromEntries(years.map(year=>[year,d.incomeIndicators[year][0]]));
  const scale=Math.max(...d.maturitiesMillions.map(([,principal,interest])=>principal+interest));
  const payments=d.maturitiesMillions.map(([year,principal,interest])=>{
    const total=principal+interest;
    return '<div><div class="bar-meta"><strong>'+year+'</strong><strong>'+money(total*million)+'</strong></div>'+
      '<div class="track maturity-track" aria-hidden="true"><span style="width:'+(100*principal/scale)+'%"></span><span style="width:'+(100*interest/scale)+'%"></span></div>'+
      '<div class="maturity-amounts small"><span>Capital '+money(principal*million)+'</span><span>Intereses '+money(interest*million)+'</span></div></div>';
  }).join('');
  return '<section class="section">'+brief('Deuda pública · 30 de septiembre de 2026','¿Cuánto debe la Provincia?','Saldo de la deuda pública provincial. Es un stock a una fecha: no es gasto del año.')+
    '<div class="metrics four">'+card('Saldo de la deuda',money(stock),'USD '+digits(sep.usdMillions)+' millones al tipo de cambio de la fecha')+
    card('Frente a diciembre de 2025',signedPct(real)+' real',signedPct(d.vsDecember2025.ars)+' en pesos corrientes; '+signedPct(d.vsDecember2025.usd)+' medida en dólares')+
    card('Sobre los ingresos',digits(d.incomeIndicators[2026][0],1)+'%','Ingresos de los últimos 12 meses, según el informe de deuda')+
    card('Por bonaerense','$ '+digits(perPerson),'Saldo dividido por la población 2026 (INDEC)')+'</div>'+
    '<div class="grid-two comparison"><article class="panel"><h3>¿En qué monedas se paga?</h3>'+percentBars(d.currency)+'<p class="small compact no-bottom">Casi tres cuartos se pagan en dólares: el saldo en pesos sube o baja con el tipo de cambio.</p></article>'+
    '<article class="panel"><h3>¿Con quién se contrajo?</h3>'+percentBars(d.instrument)+'</article></div>'+
    '<div class="grid-two section-tight"><article class="panel" id="vencimientos-deuda"><h3>Qué vence entre 2027 y 2030</h3><p class="small">Capital e intereses de la deuda registrada a septiembre de 2026.</p>'+
    '<ul class="chart-legend multi swatch"><li style="--dot:var(--middle)">Capital</li><li style="--dot:var(--c2)">Intereses</li></ul>'+
    '<div class="chart-list">'+payments+'</div><p class="small compact no-bottom">Pesos calculados con el tipo de cambio del 30/09/2026 y las últimas tasas variables pagadas. '+source('debtSeptember','Gráfico 5','#page=9')+'</p></article>'+
    '<article class="panel" id="peso-deuda"><h3>Cómo cambió el peso de la deuda</h3><p class="small">Saldo como porcentaje de los ingresos. El punto de 2026 corresponde a septiembre y usa los últimos 12 meses.</p>'+
    lineChart({years,series:[{name:'Deuda sobre ingresos',values:toPlot}],format:v=>digits(v,1)+'%',axisFormat:v=>digits(v)+'%',label:'Deuda sobre ingresos, 2021 a septiembre de 2026',narrow:narrow()})+
    '<p class="small no-bottom">'+source('debtSeptember','Anexo de indicadores','#page=10')+'</p></article></div>'+
    '<article class="panel comparison"><h3>¿Cuánto cuesta en intereses?</h3>'+
    '<p>En los 12 meses hasta septiembre de 2026, los intereses pagados equivalieron al <strong>'+digits(d.incomeIndicators[2026][1],1)+'% de los ingresos</strong>. Para 2027, el proyecto prevé '+money(p.interestMillions*million)+', el '+formatShare(interestShare)+' de los ingresos proyectados.</p>'+
    '<p class="small no-bottom">'+source('debtSeptember','Anexo de indicadores','#page=10')+' · '+source('project','Cuadro 5 del Mensaje','#page=82')+' · <a href="'+route('evolucion',{serie:'interest'})+'">Ver la serie de intereses devengados</a></p></article>'+
    '<p class="small compact">Saldo al 30 de junio: '+money(jun.arsMillions*million)+' (USD '+digits(jun.usdMillions)+' millones). La variación real usa el IPC Pampeana de diciembre de 2025 a septiembre de 2026 (+'+digits((ex.ipcPampeana.dec2025ToSep2026-1)*100,1)+'%). '+source('debtSeptember')+' · '+source('debtJune')+'</p></section>';
}
function districtInvestment(d){
  const district=originalBudget.projects[d.id];
  const list=rows=>'<ul class="work-list district-project-list">'+rows.map(([code,fund,name,credits,page,organism])=>
    '<li><div><strong>'+esc(pretty(name))+'</strong><small>'+(organism?esc(pretty(organism))+' · ':'')+'Proyecto '+esc(code)+' · Fuente '+esc(fund)+(credits[1]?' · Previsto 2027: '+money(credits[1]):'')+'</small>'+
    '<span class="detail-link">'+source('budgetDistricts','Ver partida en la planilla','#page='+page)+'</span></div>'+
    '<strong class="amt" title="'+esc(exact(credits[0]))+'">'+money(credits[0])+'</strong></li>').join('')+'</ul>';
  if(!district) return '<p>No hay partidas identificadas para <strong>'+esc(d.name)+'</strong> en la Planilla H. Las partidas compartidas se publican por separado.</p>';
  const rows=[...district.items].sort((a,b)=>b[3][0]-a[3][0]);
  const [current,forward]=district.totals;
  return '<div class="metrics two"><div class="mini"><span>Crédito inicial 2026</span><strong>'+money(current)+'</strong></div>'+
    '<div class="mini"><span>Previsión 2027 de la misma planilla</span><strong>'+money(forward)+'</strong></div></div>'+
    '<p class="small compact">'+digits(rows.length)+' partidas para '+esc(d.name)+'.</p>'+list(rows.slice(0,8))+
    (rows.length>8?'<details class="flow-fold"><summary>Ver las '+digits(rows.length-8)+' partidas restantes</summary>'+list(rows.slice(8))+'</details>':'');
}

function districtDecentralizedTaxes(d){
  const series=fiscalUpdate.decentralizedTaxes;
  const previous=series[2024][d.id], current=series[2025][d.id];
  const total=Object.values(current).reduce((sum,v)=>sum+v,0);
  const prior=Object.values(previous).reduce((sum,v)=>sum+v,0);
  const ipc=deflator[2025]/deflator[2024];
  return '<details class="income-details"><summary>Ver tributos provinciales descentralizados en '+esc(d.name)+'</summary>'+
    '<p class="small">Tributos provinciales que administra el municipio bajo la Ley 13.010. Se informan como una serie separada: varios conceptos ya forman parte de las transferencias.</p>'+
    '<p><strong>'+money(total)+'</strong> en 2025 · '+changeLabel(inflationAdjustedChange(total,prior,ipc))+' real frente a 2024.</p>'+
    comparisonTable(Object.entries(current).sort((a,b)=>b[1]-a[1]).map(([label,amount])=>[label,previous[label],amount]),['2024','2025'],ipc,'Tributos descentralizados')+
    '<p class="small compact no-bottom">'+source('decentralizedTaxes')+' · '+source('ipc','IPC Pampeana')+'</p></details>';
}

function municipalInvestmentIntro(){
  const [initial]=originalBudget.projectTotals;
  const [shared]=originalBudget.projectUnallocated['Varios Municipios'];
  const [province]=originalBudget.projectUnallocated['Provincia de Buenos Aires'];
  return '<p class="small compact no-bottom">El total de la planilla es de <strong>'+money(initial)+'</strong>. Incluye '+money(shared)+
    ' bajo «Varios Municipios» y '+money(province)+' bajo «Provincia de Buenos Aires», sin reparto por partido. '+source('budgetDistricts','Planilla H completa')+'</p>';
}

const municipalBalanceShare = row => 100*row.balanceMillions/(row.spendingMillions+row.balanceMillions);
const municipalShareLabel = value => digits(value,Math.abs(value)<0.1&&value!==0?2:1)+'%';

function municipalHistory(q){
  const rows=municipalReport.annual, years=rows.map(row=>row.year);
  const views={
    saldo:{title:'Resultado financiero',hint:'Diferencia entre ingresos y gastos, como porcentaje de los ingresos de cada año.',value:municipalBalanceShare,format:municipalShareLabel,page:35},
    deficit:{title:'Cantidad de municipios con déficit',hint:'Cuántos municipios gastaron más de lo que ingresó en cada ejercicio.',value:row=>row.deficitDistricts,format:v=>digits(v),page:35},
    gasto:{title:'Gasto total ajustado por inflación',hint:'Gasto en billones de pesos de 2025, con el redondeo del gráfico original.',value:row=>row.realSpendingBillions,format:v=>digits(v,1),page:45}
  };
  const key=Object.hasOwn(views,q.get('serieMunicipal'))?q.get('serieMunicipal'):'saldo';
  const selected=views[key];
  const values=Object.fromEntries(rows.map(row=>[row.year,selected.value(row)]));
  return '<article class="panel" id="historia-municipal"><h3>Diez años de cuentas municipales</h3>'+
    '<label class="field">Qué querés ver<select id="municipal-series">'+Object.entries(views).map(([id,view])=>
      '<option value="'+id+'"'+(id===key?' selected':'')+'>'+view.title+'</option>').join('')+'</select></label>'+
    '<p class="small compact">'+selected.hint+'</p>'+
    lineChart({years,series:[{name:selected.title,values}],format:selected.format,label:selected.title+' · 2016–2025',narrow:narrow(),active:2025})+
    '<details class="flow-fold"><summary>Ver la serie completa</summary><table><thead><tr><th scope="col">Año</th><th scope="col" class="num">'+selected.title+'</th></tr></thead><tbody>'+
    rows.map(row=>'<tr><th scope="row">'+row.year+'</th><td class="num">'+selected.format(values[row.year])+'</td></tr>').join('')+
    '</tbody></table></details><p class="small compact no-bottom">'+source('municipalFinance','Informe oficial','#page='+selected.page)+'</p></article>';
}

function municipalFunctionHistory(q){
  const functions=municipalReport.functions, rows=municipalReport.annual;
  const selected=functions.find(row=>row.id===q.get('funcionMunicipal'))||functions.find(row=>row.id==='health');
  const values=Object.fromEntries(rows.map((row,i)=>[row.year,100*selected.annualMillions[i]/row.spendingMillions]));
  return '<article class="panel" id="funcion-municipal"><h3>Cómo cambió el destino del gasto</h3>'+
    '<label class="field">En qué se gasta<select id="municipal-function">'+functions.map(row=>
      '<option value="'+row.id+'"'+(row===selected?' selected':'')+'>'+row.label+'</option>').join('')+'</select></label>'+
    '<p class="small compact">Porcentaje del gasto total de los 135 municipios.</p>'+
    lineChart({years:rows.map(r=>r.year),series:[{name:selected.label,values}],format:municipalShareLabel,
      label:selected.label+' · participación en el gasto municipal',narrow:narrow(),active:2025})+
    '<p class="compact"><strong>'+municipalShareLabel(values[2025])+'</strong> del gasto en 2025 · '+money(selected.annualMillions.at(-1)*million)+'</p>'+
    '<details class="flow-fold"><summary>Ver la participación año a año</summary><table><thead><tr><th scope="col">Año</th><th scope="col" class="num">% del gasto total</th></tr></thead><tbody>'+
    rows.map(row=>'<tr><th scope="row">'+row.year+'</th><td class="num">'+municipalShareLabel(values[row.year])+'</td></tr>').join('')+
    '</tbody></table></details><p class="small compact no-bottom">'+source('municipalFinance','Anexo II','#page=58')+'</p></article>';
}

function municipalCloseDetails(q){
  const data=fiscalUpdate.municipalClose;
  const health=municipalReport.functions.find(r=>r.id==='health');
  const [conurbano,interior]=health.regionsMillions.map((amount,i)=>municipalShareLabel(100*amount/municipalReport.regionTotalsMillions[i]));
  const largestRates=municipalReport.rateShares.slice(0,2).reduce((sum,[,share])=>sum+share,0);
  return '<div class="grid-two comparison">'+municipalHistory(q)+municipalFunctionHistory(q)+'</div>'+
    '<div class="grid-two comparison"><article class="panel"><h3>Gasto e ingresos frente a 2024</h3><p class="small">Cambio real de los 135 municipios en conjunto según el informe provincial.</p>'+
    changeBars(data.changes)+'<p class="small compact no-bottom">'+source('municipalFinance','Informe · clasificación económica','#page=24')+'</p></article>'+
    '<article class="panel"><h3>En qué gastan el conurbano y el interior</h3><p>Salud representó <strong>'+conurbano+'</strong> del gasto municipal en el conurbano y <strong>'+interior+'</strong> en el interior en 2025.</p>'+
    '<details class="flow-fold"><summary>Ver todas las funciones</summary><p class="small">Participación en el gasto total de cada región. Las filas con sangría integran Servicios sociales.</p>'+
    '<table class="municipal-regions"><thead><tr><th scope="col">Función</th><th scope="col" class="num">Conurbano</th><th scope="col" class="num">Interior</th></tr></thead><tbody>'+
    municipalReport.functions.map(row=>'<tr'+(row.withinSocial?' class="social-function"':'')+'><th scope="row">'+row.label+'</th>'+
      row.regionsMillions.map((amount,i)=>'<td class="num" title="'+esc(money(amount*million))+'">'+
      municipalShareLabel(100*amount/municipalReport.regionTotalsMillions[i])+'</td>').join('')+'</tr>').join('')+
    '</tbody></table></details><p class="small compact no-bottom">'+source('municipalFinance','Cuadros 3 y 4','#page=31')+'</p></article></div>'+
    '<div class="grid-two comparison"><article class="panel"><h3>Qué tasas y derechos más recaudan</h3>'+
    '<p class="small">Seguridad e Higiene y Alumbrado, Barrido y Limpieza concentraron el '+largestRates+'% de la recaudación por tasas y derechos en 2025. Porcentajes redondeados.</p>'+
    percentBars(municipalReport.rateShares)+'<p class="small compact no-bottom">'+source('municipalFinance','Gráfico 6','#page=19')+'</p></article>'+
    '<article class="panel"><h3>Deuda registrada de los municipios</h3><p class="metric moneyline">'+money(data.debtMillions*million)+'</p>'+
    '<p class="muted">'+signedPct(data.debtRealChange)+' real frente a 2024. El '+digits(data.debtProvincialShare,1)+'% corresponde a organismos provinciales. El informe trata por separado las obligaciones pendientes de pago a corto plazo.</p>'+
    '<p class="small no-bottom">'+source('municipalFinance','Informe · endeudamiento','#page=32')+'</p></article></div>'+
    '<p class="small compact no-bottom">Para investigar las cuentas propias de un municipio consultá '+source('simco','SIMCo · buscador de ejecución e indicadores municipales')+' y los '+source('bulletin','boletines oficiales municipales')+'.</p>';
}
