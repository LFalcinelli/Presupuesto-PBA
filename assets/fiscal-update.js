'use strict';

const fiscalUpdate = PBA_DATA['fiscal-update'];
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

function percentBars(rows){
  return '<ul class="fiscal-changes">'+rows.map(([name,value])=>'<li><div><span>'+esc(name)+'</span><strong>'+digits(value,1)+'%</strong></div>'+
    '<span class="track" aria-hidden="true"><span class="fill" style="width:'+value+'%"></span></span></li>').join('')+'</ul>';
}

function latestFiscal(){
  const latest=fiscalUpdate.september[2026].economic;
  const transferTotal=geo.districts.reduce((sum,d)=>sum+d.current[0],0);
  return '<section class="section">'+brief('Actualizado al 27 de noviembre','Los nuevos datos de las cuentas bonaerenses','Los informes de septiembre permiten comparar el gasto y los fondos girados con el mismo período de 2025.')+
    '<div class="paths latest-fiscal">'+[
      [accountsRoute('ejecucion'),money(latest.total),'Gasto ejecutado a septiembre','Ver qué subió y qué bajó tras descontar la inflación.'],
      [accountsRoute('deuda'),money(fiscalUpdate.debt.september.arsMillions*million),'Deuda provincial a septiembre','Ver en qué monedas se paga y con quién está contraída.'],
      [route('municipio'),money(transferTotal),'Transferencias a los 135 municipios','Consultá tu partido y las obras previstas en el presupuesto 2026.']
    ].map(([href,amount,title,note])=>'<a class="panel story-link" href="'+href+'"><span class="metric">'+amount+'</span><h3>'+title+'</h3><p>'+note+'</p><span class="action">Explorar →</span></a>').join('')+
    '</div></section>';
}

function septemberSpending(){
  const {2025:previous,2026:current}=fiscalUpdate.september;
  const ratio=ipcThrough(9);
  const compare=(key,a=current.economic,b=previous.economic)=>inflationAdjustedChange(a[key],b[key],ratio);
  const econLabels={
    current:'Gasto corriente', capital:'Gasto de capital', staff:'Personal', benefits:'Prestaciones de la seguridad social',
    transfers:'Transferencias corrientes', interest:'Intereses', investment:'Inversión real directa',
    capitalTransfers:'Transferencias de capital', financialInvestment:'Inversión financiera dentro del gasto de capital'
  };
  const categories=Object.entries(quarterLabels).sort(([a],[b])=>current.purpose[b]-current.purpose[a]);
  const columnLabels=['Ene–sep 2025','Ene–sep 2026'];
  return '<section class="section" id="gasto-septiembre">'+brief('Ejecución · enero a septiembre','¿En qué cambió el gasto en 2026?','Obligaciones de gasto registradas por la Provincia en los primeros nueve meses. Se comparan los mismos meses de ambos años.')+
    '<div class="metrics">'+card('Gasto devengado a septiembre',money(current.economic.total),signedPct(compare('total'))+' tras ajustar por inflación')+
    card('Gasto corriente',money(current.economic.current),signedPct(compare('current'))+' real frente a 2025')+
    card('Gasto de capital',money(current.economic.capital),signedPct(compare('capital'))+' real frente a 2025')+'</div>'+
    '<div class="grid-two comparison"><article class="panel"><h3>¿Para qué se gastó?</h3><p class="small">Variación real del gasto por finalidad.</p>'+
    changeBars(categories.map(([k,name])=>[name,compare(k,current.purpose,previous.purpose)]))+
    '</article><article class="panel"><h3>¿Qué tipo de gasto cambió?</h3><p class="small">Rubros seleccionados, ajustados por inflación.</p>'+
    changeBars(['staff','benefits','transfers','interest','investment'].map(k=>[econLabels[k],compare(k)]))+'</article></div>'+
    '<details class="income-details"><summary>Ver los montos por tipo de gasto</summary><p class="small">Personal, prestaciones, transferencias e intereses forman parte del gasto corriente. La inversión, las transferencias de capital y la inversión financiera integran el gasto de capital.</p>'+
    comparisonTable(Object.entries(econLabels).map(([k,name])=>[name,previous.economic[k],current.economic[k]]),columnLabels,ratio,'Gasto por clasificación económica')+'</details>'+
    '<details class="income-details"><summary>Ver las funciones dentro de cada finalidad</summary>'+
    categories.map(([k,name])=>{
      const rows=Object.entries(current.functions[k]).map(([code,[label,amount]])=>[label,previous.functions[k][code]?.[1]??null,amount]);
      rows.sort((a,b)=>b[2]-a[2]);
      return '<h4>'+name+'</h4>'+comparisonTable(rows,columnLabels,ratio,name);
    }).join('')+'</details>'+
    '<p class="small compact no-bottom">La inflación se calcula con el IPC promedio de la región Pampeana de enero a septiembre. '+source('cgp2026')+' · '+source('cgp2025')+' · '+source('cgpFunctions2026','Funciones 2026')+' · '+source('cgpFunctions2025','Funciones 2025')+'</p></section>';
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
  const income2026=budgetRefs[0].income, perPerson=stock/population(2026);
  const interestShare=100*p.interestMillions*million/p.income;
  return '<section class="section">'+brief('Deuda pública · 30 de septiembre de 2026','¿Cuánto debe la Provincia?','Saldo de la deuda pública provincial. Es un stock a una fecha: no es gasto del año.')+
    '<div class="metrics four">'+card('Saldo de la deuda',money(stock),'USD '+digits(sep.usdMillions)+' millones al tipo de cambio de la fecha')+
    card('Frente a diciembre de 2025',signedPct(real)+' real',signedPct(d.vsDecember2025.ars)+' en pesos corrientes; '+signedPct(d.vsDecember2025.usd)+' medida en dólares')+
    card('Sobre los ingresos del año',formatShare(100*stock/income2026),'De los '+money(income2026)+' que el Ejecutivo estima recaudar en 2026')+
    card('Por bonaerense','$ '+digits(perPerson),'Saldo dividido por la población 2026 (INDEC)')+'</div>'+
    '<div class="grid-two comparison"><article class="panel"><h3>¿En qué monedas se paga?</h3>'+percentBars(d.currency)+'<p class="small compact no-bottom">Casi tres cuartos se pagan en dólares: el saldo en pesos sube o baja con el tipo de cambio.</p></article>'+
    '<article class="panel"><h3>¿Con quién se contrajo?</h3>'+percentBars(d.instrument)+'</article></div>'+
    '<article class="panel comparison"><h3>¿Cuánto cuesta en intereses?</h3><p>El Proyecto 2027 prevé <strong>'+money(p.interestMillions*million)+'</strong> de intereses: '+formatShare(interestShare)+' de los ingresos previstos. A septiembre de 2026 se devengaron '+money(fiscalUpdate.september[2026].economic.interest)+' en intereses. '+sectionLink(route('evolucion',{serie:'interest'}),'Ver la serie de intereses')+'</p></article>'+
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

function municipalCloseDetails(){
  const data=fiscalUpdate.municipalClose;
  return '<div class="grid-two comparison"><article class="panel"><h3>Gasto e ingresos frente a 2024</h3><p class="small">Cambio real de los 135 municipios en conjunto según el informe provincial.</p>'+
    changeBars(data.changes)+'<p class="small compact no-bottom">'+source('municipalFinance','Informe · clasificación económica','#page=24')+'</p></article>'+
    '<article class="panel"><h3>Tres funciones del gasto municipal por región</h3><p class="small">Participación de cada función en el gasto municipal total de la región, 2025. Son tres funciones seleccionadas del informe: no suman 100%.</p>'+
    '<table><thead><tr><th scope="col">Función</th><th scope="col" class="num">Conurbano</th><th scope="col" class="num">Interior</th></tr></thead><tbody>'+
    data.purpose.map(([label,a,b])=>'<tr><th scope="row">'+label+'</th><td class="num">'+digits(a,1)+'%</td><td class="num">'+digits(b,1)+'%</td></tr>').join('')+
    '</tbody></table><p class="small compact no-bottom">'+source('municipalFinance','Informe · cuadros 3 y 4','#page=31')+'</p></article></div>'+
    '<div class="grid-two comparison"><article class="panel"><h3>Cuántos municipios cerraron en rojo</h3>'+
    percentBars([['2024 · '+data.deficitDistricts2024+' de 135 municipios',100*data.deficitDistricts2024/135],
      ['2025 · '+composition.municipalClose2025.deficitDistricts+' de 135 municipios',100*composition.municipalClose2025.deficitDistricts/135]])+
    '<p class="small compact no-bottom">'+source('municipalFinance','Informe · resultados fiscales','#page=36')+'</p></article>'+
    '<article class="panel"><h3>Deuda registrada de los municipios</h3><p class="metric moneyline">'+money(data.debtMillions*million)+'</p>'+
    '<p class="muted">'+signedPct(data.debtRealChange)+' real frente a 2024. El '+digits(data.debtProvincialShare,1)+'% corresponde a organismos provinciales. El informe trata por separado las obligaciones pendientes de pago a corto plazo.</p>'+
    '<p class="small no-bottom">'+source('municipalFinance','Informe · endeudamiento','#page=32')+'</p></article></div>'+
    '<p class="small compact no-bottom">Para investigar las cuentas propias de un municipio consultá '+source('simco','SIMCo · buscador de ejecución e indicadores municipales')+' y los '+source('bulletin','boletines oficiales municipales')+'.</p>';
}
