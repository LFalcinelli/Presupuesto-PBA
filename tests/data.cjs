'use strict';
const t=require('node:test'), assert=require('node:assert/strict');
const dataset=n=>require('../data/'+n+'.json');
t('La apertura por organismo reconcilia con el art. 4° del proyecto',()=>{
  const rows=dataset('areas'),p=dataset('project');
  assert.equal(rows.length,48);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.equal(rows.reduce((x,r)=>x+r.amount,0),p.spending);
  assert.equal(p.income-p.spending,-2152699127000);
  assert(Math.abs(p.income-p.spending-(p.primaryMillions-p.interestMillions)*1e6)<1e6);
  assert(Math.abs(p.income-p.incomeGroups.reduce((x,r)=>x+r.millions*1e6,0))<1e6);
  const taxes=p.incomeGroups[0];
  assert.equal(taxes.children.reduce((x,r)=>x+r[1],0),taxes.millions);
});
t('Las transferencias están conciliadas con los consolidados oficiales',()=>{
  const {districts}=dataset('municipios');
  assert.equal(districts.length,135);
  assert.equal(new Set(districts.map(r=>r.id)).size,135);
  for(const [period,total] of [['current',4388820396897.65],['previous',4639756001222.50]]){
    assert(Math.abs(districts.reduce((x,r)=>x+r[period][0],0)-total)<70);
    for(const d of districts)assert(d[period][0]>=d[period][1]+d[period][2]);
  }
  const works=dataset('works'),names=new Set(districts.map(d=>d.name));
  assert.equal(new Set(works.map(w=>w.code)).size,works.length);
  for(const w of works)assert(w.towns.every(n=>names.has(n)));
});
t('Los cortes de ejecución cierran y el IPC tiene nueve promedios anuales',()=>{
  const rows=dataset('history'),h1=dataset('advance');
  assert.equal(rows.length,21);
  assert.equal(rows.filter(r=>r.ipc).length,9);
  for(const [i,r] of rows.entries())assert.equal(r.year,2005+i);
  for(const r of [...rows,h1])assert(Math.abs(r.balance-(r.income-r.spending))<=1);
  assert.equal(h1.balance,-917484236979);
});
t('El flujo y la comparación real mantienen las bases de sus documentos',()=>{
  const {purpose,economic,inflation2027}=dataset('composition');
  const prior=dataset('prior-areas'), p=dataset('project');
  assert.deepEqual(Object.keys(prior).sort(),dataset('areas').map(r=>r.id).sort());
  assert.equal(Object.values(prior).reduce((a,b)=>a+b,0),p.prior.spending);
  assert.equal(inflation2027,.211);
  assert.equal(Math.round(p.spending/1e6),purpose.reduce((a,r)=>a+r.millions,0));
  assert.equal(p.spending,economic.reduce((a,r)=>a+Math.round(r.millions*1e6),0));
  for(const r of economic.filter(x=>x.children)){
    assert.equal(Math.round(r.millions*1e6),r.children.reduce((total,[,m])=>total+Math.round(m*1e6),0));
  }
  assert.equal((100*(p.spending/(1+inflation2027)/p.prior.spending-1)).toFixed(1),'12.6');
});
t('Las referencias nuevas mantienen sus coberturas y valores de origen',()=>{
  const {closing2026,ipc2026,ronAnnual,ronRecent,ioma}=dataset('additional-fiscal');
  const p=dataset('project');
  assert.equal(closing2026.spendingMillions,46521737);
  assert.equal(closing2026.incomeMillions-closing2026.spendingMillions,closing2026.balanceMillions);
  assert.equal(ipc2026.length,10);
  assert.equal(ipc2026.at(-1),12783.6887);
  assert.equal(p.staffing.permanent+p.staffing.temporary,531425);
  assert.equal(p.multiYear[0].balanceMillions,Math.round((p.income-p.spending)/1e6));
  assert.equal(ronRecent[2026].totalMillions,14915314);
  assert(ronRecent[2026].totalMillions>ronRecent[2026].cfiMillions);
  assert.equal(Object.keys(ronAnnual).length,23);
  assert.equal(Object.values(ioma[2024]).reduce((total,v)=>total+v,0),1381571123292);
});
t('Las nuevas series conservan unidades, cortes y cobertura',()=>{
  const f=dataset('fiscal-series');
  const districts=dataset('municipios').districts.map(d=>d.id).sort();
  for(const series of [f.coparticipation,f.schools])assert.deepEqual(Object.keys(series).sort(),districts);
  assert.equal(f.coparticipation['06007'][2021],undefined);
  assert.equal(f.schoolMonths,7);
  assert(Object.values(f.schools).every(d=>d[2025]>0&&d[2026]>0));
  assert.equal(f.taxes.recent.months,9);
  assert.equal(f.taxes.recent[2026][0],12936287860835);
  assert.equal(f.taxes.annual[2025][0],13947322809570);
  const {monthly,recent}=f.taxes;
  assert.equal(monthly.priceRatios.length,recent.months);
  assert(monthly.priceRatios.every(ratio=>ratio>1));
  for(const year of [2025,2026]){
    assert.equal(monthly[year].length,recent.months);
    for(const [i,amount] of recent[year].entries()){
      assert(Math.abs(monthly[year].reduce((total,month)=>total+month[i],0)-amount)<=18);
    }
  }
  assert.equal(Object.keys(f.taxes.annual).length,27);
  for(const [total,...parts] of [...Object.values(f.taxes.annual),f.taxes.recent[2025],f.taxes.recent[2026]]){
    assert.equal(parts.reduce((a,b)=>a+b,0),total);
  }
  assert.equal(f.pbg[2024],197133921439300);
  assert.equal(f.pbg[2025],undefined);
  for(const r of dataset('history')){
    const {purpose,economic}=f.execution[r.year];
    const sum=purpose.administration+purpose.security+purpose.social+purpose.economic+purpose.debt;
    assert(Math.abs(purpose.total-sum)<1.1e6);
    if(r.year===2024)assert.equal(purpose.total,25634518010610);
    else assert(Math.abs(purpose.total-r.spending)<1.1e6);
    assert(economic.staff>economic.goods);
  }
});
t('Los vencimientos mantienen la apertura publicada de capital e intereses',()=>{
  const {maturitiesMillions,incomeIndicators}=dataset('fiscal-update').debt;
  assert.deepEqual(maturitiesMillions.map(([year,principal,interest])=>[year,principal+interest]),[
    [2027,3469349],[2028,3461867],[2029,2231833],[2030,2215551]
  ]);
  assert.deepEqual(incomeIndicators[2026],[43.8,4.3]);
});
t('El informe municipal mantiene los cierres y la apertura de gastos de los 135 partidos',()=>{
  const {annual,functions,regionTotalsMillions,rateShares}=dataset('municipal-report');
  const close=dataset('composition').municipalClose2025;
  assert.deepEqual(annual.map(r=>r.year),Array.from({length:10},(_,i)=>2016+i));
  assert.equal(annual.at(-1).balanceMillions,close.balanceMillions);
  assert.equal(annual.at(-1).deficitDistricts,100);
  assert.equal(annual.at(-2).deficitDistricts,33);
  assert.equal(annual.at(-2).balanceMillions,628812);
  assert.equal(Math.max(...annual.map(row=>row.realSpendingBillions)),13.1);
  assert.equal(regionTotalsMillions.reduce((a,b)=>a+b,0),annual.at(-1).spendingMillions);
  for(const row of functions){
    assert.equal(row.annualMillions.length,annual.length);
    assert(Math.abs(row.regionsMillions.reduce((a,b)=>a+b,0)-row.annualMillions.at(-1))<=2);
  }
  assert.equal(rateShares.reduce((total,[,value])=>total+value,0),100);
});

t('Las planillas 2026 cierran y coinciden con el votado',()=>{
  const b=dataset('budget-2026'),p=dataset('project');
  const total=b.rows.find(r=>r.code==='total');
  assert.equal(total.total,p.prior.spending);
  const keys=Object.keys(b.objects);
  for(const r of b.rows)assert(Math.abs(keys.reduce((s,k)=>s+r[k],0)-r.total)<=2,r.code);
  const finalidades=b.rows.filter(r=>/^\d\.0\.0$/.test(r.code));
  assert.equal(finalidades.length,5);
  assert(Math.abs(finalidades.reduce((s,r)=>s+r.total,0)-total.total)<=5);
  const w=dataset('works-2026'),ids=new Set(dataset('municipios').districts.map(d=>d.id));
  assert(w.works.length>900);
  for(const o of w.works){assert(ids.has(o.district));assert(o.name.length>3);assert(o.a2026>=0&&o.a2027>=0);}
  assert.deepEqual([...new Set(w.works.map(o=>o.district))].sort(),[...w.districts].sort());
});
t('Las series nuevas conservan cobertura y unidades',()=>{
  const d=dataset('deflator').index,h=dataset('history');
  for(let y=2005;y<=2025;y++)assert(d[y]>0,String(y));
  for(const r of h.filter(r=>r.ipc))assert.equal(d[r.year],r.ipc);
  const e=dataset('employment');
  assert.equal(e.years.length,39);
  for(const k of ['staff','per1000','salary'])assert.equal(e[k].length,39);
  assert.equal(Object.keys(e.per1000Provinces2025).length,24);
  assert.equal(e.per1000.at(-1),e.per1000Provinces2025['BUENOS AIRES']);
  const top=dataset('tax-history').taxes;
  assert.equal(Object.keys(top['ingresos brutos']).length,42);
  const m=dataset('municipal-plus');
  assert.equal(Object.keys(m.districts).length,135);
  assert(m.priceRatio>1&&m.priceRatio<2);
  for(const x of Object.values(m.districts)){
    assert(x.pop2022>0);
    for(const k of ['jan_aug_2025','jan_aug_2026'])assert(x[k][0]>=x[k][1]+x[k][2]);
  }
  assert.equal(m.provincePopulation[2022],17523996);
  const s=dataset('sources');
  for(const k of ['budget2026','works2026','top','employment','muniMonthly','population','deflatorSplice'])assert(s[k]?.[1]?.startsWith('https://'),k);
});

t('La ejecución provincial del semestre cierra en sus identidades',()=>{
  const e=dataset('execution-2026'),v=id=>e.rows.find(r=>r.id===id);
  for(const k of ['h1_2025','h1_2026']){
    const near=(a,b)=>assert(Math.abs(a-b)<=2,k+': '+a+' vs '+b);
    near(v('income')[k],v('currentIncome')[k]+v('capitalIncome')[k]);
    near(v('spending')[k],v('current')[k]+v('capital')[k]);
    near(v('financialResult')[k],v('income')[k]-v('spending')[k]);
    near(v('primaryResult')[k],v('financialResult')[k]+v('interest')[k]);
    near(v('ownTax')[k],['grossTax','propertyTax','stampTax','vehicleTax','otherTax'].reduce((s,id)=>s+v(id)[k],0));
    near(v('capital')[k],v('investment')[k]+v('capitalTransfers')[k]+v('financialInvestment')[k]);
  }
  assert(e.priceRatio>1.2&&e.priceRatio<1.5);
  assert.equal(dataset('sources').execution2026[1].slice(0,8),'https://');
});
t('Los gastos de septiembre mantienen el corte, el total y la apertura de Contaduría',()=>{
  const {september,ipcRatios}=dataset('fiscal-update');
  assert.equal(september[2026].economic.total,33153890800000);
  assert.equal(september[2025].economic.total,26209682470000);
  assert.equal(september[2026].economic.interest,1363924250000);
  assert.equal((100*(september[2026].economic.total/september[2025].economic.total/ipcRatios[9]-1)).toFixed(1),'-4.7');
  for(const {economic,purpose,functions} of Object.values(september)){
    assert.equal(economic.current+economic.capital,economic.total);
    assert(Math.abs(Object.values(purpose).reduce((a,b)=>a+b,0)-economic.total)<=50_000);
    for(const [key,amount] of Object.entries(purpose)){
      assert(Math.abs(Object.values(functions[key]).reduce((sum,[,v])=>sum+v,0)-amount)<=50_000);
    }
  }
});
t('El esquema ahorro-inversión a septiembre concilia los saldos y las revisiones',()=>{
  const {years,initial2025,supplement,organizations}=dataset('execution-september');
  const current=years[2026].amounts, prior=years[2025].amounts;
  assert.deepEqual(Object.keys(years),['2023','2024','2025','2026']);
  assert.equal(current.income,32436458);
  assert.equal(current.spending,33153891);
  assert.equal(current.primaryResult,646491);
  assert.equal(current.financialResult,-717433);
  assert.equal(prior.interest,979885);
  assert.equal(initial2025.interest,881523);
  assert.equal(current.financialResult-dataset('execution-2026').rows.find(r=>r.id==='financialResult').h1_2026,158624);
  assert.equal(Math.round(supplement.exactFinancial/1e6),current.financialResult);
  assert(Math.abs(supplement.exactIncome-supplement.exactSpending-supplement.exactFinancial)<=1);
  assert(supplement.construction+supplement.machines<current.investment*1e6);
  for(const {amounts:a} of Object.values(years)){
    assert(Math.abs(a.income-a.spending-a.financialResult)<=2);
    assert(Math.abs(a.financialResult+a.interest-a.primaryResult)<=2);
  }
  assert.equal(organizations.length,57);
  assert.equal(new Set(organizations.map(row=>row.code)).size,57);
  assert.equal(organizations.find(row=>row.code==='84').total,8443059170000);
  assert(organizations.every(row=>Math.abs(row.total-row.current-row.capital)<=10_000));
});
t('Las obras y la comparación municipal reconcilian sus totales y coberturas',()=>{
  const {purpose,projects,projectTotals,projectUnallocated,projectLines}=dataset('budget2026');
  const {transfersSep2025,transfersSep2026,population2026,closing2026PurposeMillions,decentralizedTaxes}=dataset('fiscal-update');
  const {districts:records}=dataset('municipios');
  const districts=records.map(d=>d.id).sort();
  assert.deepEqual(Object.keys(transfersSep2025).sort(),districts);
  assert.deepEqual(Object.keys(population2026).sort(),districts);
  assert.deepEqual(Object.keys(transfersSep2026).sort(),districts);
  assert(Object.values(population2026).every(x=>x>0));
  for(const {id,current} of records){
    assert.deepEqual(transfersSep2026[id].slice(0,3),current);
    assert(transfersSep2026[id][0]>=transfersSep2026[id].slice(1).reduce((a,b)=>a+b,0));
  }
  for(const series of Object.values(decentralizedTaxes)){
    assert.deepEqual(Object.keys(series).sort(),districts);
    assert(Object.values(series).every(concepts=>Object.keys(concepts).length===4));
  }
  assert(Math.abs(Object.values(transfersSep2025).reduce((sum,r)=>sum+r[0],0)-3347475495296.2256)<70);
  assert.equal(Object.values(purpose).reduce((sum,v)=>sum+v,0),dataset('project').prior.spending);
  assert.equal(Object.values(closing2026PurposeMillions).reduce((sum,v)=>sum+v,0),dataset('additional-fiscal').closing2026.spendingMillions);
  assert.equal(Object.keys(projects).length,129);
  assert(Object.keys(projects).every(id=>districts.includes(id)));
  assert.equal(projectLines,1320);
  assert.equal(projectTotals[0],1936921348198);
  for(const [i,total] of projectTotals.entries()){
    for(const group of Object.values(projects)){
      assert.equal(group.items.reduce((sum,item)=>sum+item[3][i],0),group.totals[i]);
    }
    assert.equal(Object.values(projects).reduce((sum,g)=>sum+g.totals[i],0)+
        Object.values(projectUnallocated).reduce((sum,g)=>sum+g[i],0),total);
  }
});

t('Una sola regla de población y ejecución por organismo conciliada',()=>{
  const pop=dataset('population'),ids=dataset('municipios').districts.map(d=>d.id);
  for(let y=2010;y<=2035;y++)assert(pop.province[y]>15e6,'provincia '+y);
  for(const id of ids)for(let y=2022;y<=2027;y++)assert(pop.districts[id][y]>0,id+' '+y);
  for(let y=2022;y<=2027;y++){
    const sum=ids.reduce((s,id)=>s+pop.districts[id][y],0);
    assert.equal(sum,pop.province[y],'suma de partidos '+y);
  }
  const fu=dataset('fiscal-update');
  for(const id of ids)assert.equal(pop.districts[id][2026],fu.population2026[id]);
  const ex=dataset('execution-sep-2026'),areas=dataset('areas');
  assert.deepEqual(Object.keys(ex.organisms).sort(),areas.map(a=>a.id).sort());
  const total=Object.values(ex.organisms).reduce((s,o)=>s+o.devengadoMillions,0);
  assert(Math.abs(total+ex.legislatureMillions-ex.consolidatedMillions)<1,'48 organismos + Legislatura = consolidado');
  assert(Math.abs(ex.consolidatedMillions*1e6-fu.september[2026].economic.total)<2e6,'consolidado = total devengado a septiembre');
  assert(Math.abs(ex.ipcPampeana.janSep-fu.ipcRatios[9])<1e-5);
  assert(Math.abs(dataset('execution-2026').priceRatio-ex.ipcPampeana.janJun)<1e-6);
});
