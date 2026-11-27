"""Importa los cortes comparables de septiembre y las referencias oficiales verificadas."""
import csv
from decimal import Decimal
import json
from pathlib import Path
import re
from statistics import mean
import sys
from unicodedata import normalize

from lxml import html
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
INPUT = Path(sys.argv[1])
DATA = ROOT / 'data'
PURPOSE = ['administration', 'security', 'social', 'economic', 'debt']
NUM = re.compile(r'[\d.]+,\d{2}')


def key(label):
    return ' '.join(re.findall('[a-z0-9]+', normalize('NFKD', label).encode('ascii', 'ignore').decode().lower()))


def rows(name, year):
    page = html.fromstring((INPUT / name).read_bytes().decode('latin-1'))
    assert f'30 DE SEPTIEMBRE DE {year}' in page.text_content()
    for row in page.xpath('//tr'):
        yield [' '.join(cell.text_content().split()) for cell in row.xpath('./th|./td')]


def money(cells):
    first = next(c for c in cells if NUM.fullmatch(c))
    return int(Decimal(first.replace('.', '').replace(',', '.')) * 1_000_000)


def economic(name, year):
    labels = {
        'GASTOS CORRIENTES': 'current',
        'GASTOS DE CAPITAL': 'capital',
        'TOTAL GTOS. CTES. + GTOS. CAP.': 'total',
        'PRESTACIONES A LA SEG. SOCIAL': 'benefits',
        'TRANSFERENCIAS CORRIENTES': 'transfers',
        'Intereses': 'interest',
        'INVERSION REAL DIRECTA': 'investment',
        'TRANSFERENCIAS DE CAPITAL': 'capitalTransfers',
        'INVERSION FINANCIERA': 'financialInvestment',
    }
    results = {}
    for row in rows(name, year):
        for i, cell in enumerate(row):
            if cell in labels and labels[cell] not in results:
                results[labels[cell]] = money(row[i + 1:])
                if cell == 'GASTOS CORRIENTES':
                    results['staff'] = money(row[i + 2:])
    assert abs(results['total'] - results['current'] - results['capital']) <= 10_000
    return results


def functional(name, year):
    totals = {}
    functions = {}
    category = None
    for row in rows(name, year):
        if not row:
            continue
        if row[0] == 'TOTAL':
            break
        heading = re.match(r'^([1-5])-\s', row[0])
        total = re.match(r'^TOTAL - ([1-5])-\s', row[0])
        if total:
            totals[PURPOSE[int(total[1])-1]] = money(row[1:])
            category = None
        elif heading:
            category = PURPOSE[int(heading[1])-1]
            functions[category] = {}
        if category:
            i = 1 if heading else 0
            sub = re.match(r'^(\d0)-\s(.+)$', row[i])
            if sub:
                functions[category][sub[1]] = [sub[2], money(row[i+1:])]
    assert len(totals) == 5
    for category, amount in totals.items():
        assert abs(sum(row[1] for row in functions[category].values()) - amount) <= 50_000
    return totals, functions


execution = {}
for yr, econ_file in [(2025, 'nov27-cgp2509.html'), (2026, 'nov27-cgp09.html')]:
    econ = economic(econ_file, yr)
    purpose, functions = functional(f'nov27-fun{yr}.html', yr)
    assert abs(sum(purpose.values()) - econ['total']) <= 50_000
    execution[yr] = {'economic': econ, 'purpose': purpose, 'functions': functions}

with (INPUT / 'ipc-actualizado.csv').open(encoding='latin-1') as f:
    monthly = {int(r['Periodo']): float(r['Indice_IPC'].replace(',', '.'))
               for r in csv.DictReader(f, delimiter=';') if r['Codigo'] == '0' and r['Region'] == 'Pampeana'}
ratios = {n: mean(monthly[202600+m] for m in range(1, n+1))
          / mean(monthly[202500+m] for m in range(1, n+1)) for n in (9, 10)}

districts = json.loads((DATA / 'municipios.json').read_text(encoding='utf-8'))['districts']


def transfer_tables(name, year):
    with (INPUT / name).open('rb') as f:
        workbook = load_workbook(f, read_only=True, data_only=True)
        sheet = list(workbook['Acumulado'].values)
        workbook.close()
    assert f'SEPTIEMBRE {year}' in sheet[3][0] and sheet[6][13] == 'Total'
    assert key(sheet[6][3]) == 'descentralizacion'
    transfer_names = {key(row[0]): [round(row[i]) for i in [13, 1, 9, 3]] for row in sheet[7:142]}
    aliases = {'9 de julio': 'nueve de julio', '25 de mayo': 'veinticinco de mayo'}
    values = {d['id']: transfer_names[aliases.get(key(d['name']), key(d['name']))] for d in districts}
    assert len(values) == 135 and abs(sum(x[0] for x in values.values()) - sheet[142][13]) <= 70
    assert all(r[0] >= sum(r[1:]) for r in values.values())
    return values


transfers = transfer_tables('nov27-transfer0925.xlsx', 2025)
current_transfers = transfer_tables('muni.xlsx', 2026)
assert all(current_transfers[d['id']][:3] == d['current'] for d in districts)

population = {}
with (INPUT / 'nov27-pop.csv').open(encoding='utf-8-sig') as f:
    for row in csv.DictReader(f, delimiter=';'):
        if row['Jurisdicción'] != '06' or row['Fecha'] != '2026':
            continue
        code = row['Código departamento']
        sex = row['Sexo']
        counts = population.setdefault(code, {})
        assert sex not in counts
        counts[sex] = int(row['Población'])
assert set(population) == set(transfers)
assert all(set(counts) == {'1', '2'} for counts in population.values())

decentralized = {year: {code: {} for code in transfers} for year in ('2024', '2025')}
with (INPUT / 'nov27-tributos.csv').open(encoding='utf-8-sig') as f:
    for row in csv.DictReader(f):
        if row['anio'] not in decentralized:
            continue
        concept = row['concepto']
        dest = decentralized[row['anio']][row['municipio_id'].zfill(5)]
        assert concept not in dest
        dest[concept] = round(Decimal(row['monto']))
assert all(len(concepts) == 4 for year in decentralized.values() for concepts in year.values())

out = {
    'september': execution,
    'ipcRatios': ratios,
    'transfersSep2025': transfers,
    'transfersSep2026': current_transfers,
    'population2026': {code: sum(counts.values()) for code, counts in population.items()},
    'decentralizedTaxes': decentralized,
    'closing2026PurposeMillions': {
        'administration': 9217987, 'security': 4444710, 'social': 28808642,
        'economic': 2410473, 'debt': 1639925,
    },
    'initial2026Staffing': {'permanent': 364825, 'temporary': 166097},
    'debt': {
        'june': {'arsMillions': 17950608, 'usdMillions': 12112},
        'september': {'arsMillions': 18465135, 'usdMillions': 12172},
        'vsDecember2025': {'ars': 3.0, 'usd': -1.2},
        # Informe a septiembre de 2026, PDF pp. 9–10: gráfico 5 y anexo.
        'maturitiesMillions': [
            [2027, 2202656, 1266693], [2028, 2486585, 975282],
            [2029, 1471132, 760701], [2030, 1541493, 674058],
        ],
        'incomeIndicators': {
            '2021': [55.2, 2.1], '2022': [51.3, 2.4], '2023': [103.5, 2.7],
            '2024': [49.5, 2.9], '2025': [52.4, 3.5], '2026': [43.8, 4.3],
        },
        'currency': [['Dólares pagaderos en dólares', 72.4], ['Pagadera en pesos (incluye CER y deuda vinculada al dólar)', 22.1],
                     ['Euros', 5.1], ['Otras monedas', 0.4]],
        'instrument': [['Bonos bajo ley internacional', 57.6], ['Bonos bajo ley local', 22.1],
                       ['Organismos multilaterales', 19.2], ['Otros préstamos', 1.0]],
    },
    'municipalClose': {
        'deficitDistricts2024': 33, 'surplusDistricts2024': 102,
        'changes': [['Recursos corrientes', 7], ['Recursos propios corrientes', 14],
                    ['Gasto total', 19], ['Gasto en personal', 19], ['Gasto de capital', 49]],
        'purpose': [['Salud', 16.7, 28.8], ['Administración gubernamental', 20.9, 16.8], ['Seguridad', 6.5, 5.2]],
        'debtMillions': 40812, 'debtRealChange': -26, 'debtProvincialShare': 66.1,
    },
}
(DATA / 'fiscal-update.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print('Ejecución:', [r['economic']['total'] for r in execution.values()], 'IPC:', ratios, 'Partidos:', len(transfers))
