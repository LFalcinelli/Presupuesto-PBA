"""Extrae los esquemas ahorro-inversión de septiembre de los informes de PBA."""
import csv
import json
from pathlib import Path
import re
from statistics import mean
import sys

from lxml import html
from openpyxl import load_workbook
from pypdf import PdfReader

DATA = Path(__file__).resolve().parents[1] / 'data'
REPORTS = Path(sys.argv[1])
IPC = Path(sys.argv[2])
EXTRA = Path(sys.argv[3])

KEYS = """
currentIncome tax ownTax grossTax propertyTax stampTax vehicleTax otherTax nationalTax
socialContributions nonTax sales operation rents currentTransfersIn
current consumptionTotal staff consumption services interest benefits transfers
privateTransfers publicTransfers municipalities otherPublic external losses
economicResult capitalIncome ownCapital capitalTransfersIn capitalFinancial
capital investment capitalTransfers privateCapital publicCapital externalCapital
financialInvestment income spending primaryResult financialResult
""".split()
ROW = re.compile(r'^\s*(\S.*?)\s{5,}(-?[\d.]+)\s{5,}(-?[\d.]+)(?:\s{5,}.*)?$')


def read_report(year, page):
    path, = REPORTS.glob(f'*{year}*.pdf')
    content = PdfReader(path).pages[page-1].extract_text(extraction_mode='layout')
    table = [ROW.match(line) for line in content.splitlines()]
    rows = [match.groups() for match in table if match and match[1] != 'Concepto']
    assert len(rows) == len(KEYS), (year, len(rows))
    before, after = {}, {}
    for key, (label, previous, current) in zip(KEYS, rows):
        if key in ('currentIncome', 'current', 'economicResult', 'capitalIncome', 'capital',
                   'income', 'spending', 'primaryResult', 'financialResult'):
            assert re.match(r'^[IVX]+\.', label), (year, key, label)
        before[key] = int(previous.replace('.', ''))
        after[key] = int(current.replace('.', ''))
    return before, after


a23, original24 = read_report(2024, 14)
a24, original25 = read_report(2025, 16)
a25, a26 = read_report(2026, 14)
report23, = REPORTS.glob('*2023*.pdf')
original23 = '\n'.join(PdfReader(report23).pages[i].extract_text() for i in [3, 4, 5, 9])
for k in ('income', 'spending', 'primaryResult', 'financialResult'):
    assert f'{abs(a23[k]):,}'.replace(',', '.') in original23.replace('\n', ' ')
for key in ('income', 'spending', 'financialResult'):
    assert original24[key] == a24[key] and original25[key] == a25[key]

with IPC.open(encoding='latin-1') as file:
    monthly = {int(row['Periodo']): float(row['Indice_IPC'].replace(',', '.'))
               for row in csv.DictReader(file, delimiter=';')
               if row['Codigo'] == '0' and row['Region'] == 'Pampeana'}
series = {year: {'amounts': amounts,
                 'ipc': mean(monthly[year * 100 + month] for month in range(1, 10))}
          for year, amounts in zip(range(2023, 2027), [a23, a24, a25, a26])}
for year, record in series.items():
    a = record['amounts']
    for actual, expected in [(a['income'], a['currentIncome'] + a['capitalIncome']),
                             (a['spending'], a['current'] + a['capital']),
                             (a['financialResult'], a['income'] - a['spending']),
                             (a['primaryResult'], a['financialResult'] + a['interest']),
                             (a['economicResult'], a['currentIncome'] - a['current']),
                             (a['ownTax'], sum(a[k] for k in ('grossTax', 'propertyTax', 'stampTax', 'vehicleTax', 'otherTax'))),
                             (a['capital'], sum(a[k] for k in ('investment', 'capitalTransfers', 'financialInvestment')))]:
        assert abs(actual - expected) <= 2, (year, actual, expected)
def read_supplement():
    workbook = load_workbook(EXTRA / 'lrf-2026-09.xlsx', read_only=True, data_only=True)
    sheet = workbook['Planilla 1.4 AIF']
    rows = list(sheet.iter_rows(max_col=6, values_only=True))
    workbook.close()
    assert 'III TRIMESTRE 2026' in rows[3][1]
    cols = {'secondaryDistribution': (20, 'Distribución Secundaria'), 'educationLaw': (26, 'Financiamiento Educativo'),
            'nationalTransfers': (39, 'De Gobierno Nacional'), 'municipalCapitalTransfers': (90, 'Municipios'),
            'construction': (82, 'Construcciones'), 'machines': (81, 'Maquinaria y Equipo'),
            'exactIncome': (100, 'INGRESOS TOTALES'), 'exactSpending': (101, 'GASTOS TOTALES'),
            'exactPrimary': (107, 'RESULTADO PRIMARIO'), 'exactFinancial': (109, 'RESULTADO FINANCIERO')}
    out = {}
    for key, (row, label) in cols.items():
        assert label in rows[row-1][1]
        out[key] = round(rows[row-1][5] * 1_000_000)
    for key, total in [('Income', 'income'), ('Spending', 'spending'),
                       ('Primary', 'primaryResult'), ('Financial', 'financialResult')]:
        assert round(out['exact'+key]/1_000_000) == a26[total]
    return out


def read_organizations():
    menu = html.fromstring((EXTRA / 'Cuerpo.htm').read_bytes().decode('latin-1'))
    groups = ('central', 'decentralized', 'pensions', 'unconsolidated')
    names = {}
    for group, select in zip(groups, menu.xpath('//select')[1:]):
        for option in select.xpath('./option'):
            match = re.search(r'DGA_(\d+)\.htm$', option.get('value', ''))
            if match:
                assert match[1] not in names
                names[match[1]] = (group, ' '.join(option.text_content().split()))
    organizations = []
    for code, (group, name) in names.items():
        path = EXTRA / 'cgp-organismos' / f'{code}_Econ2.htm'
        doc = html.fromstring(path.read_bytes().decode('latin-1'))
        assert '30 DE SEPTIEMBRE DE 2026' in ' '.join(doc.text_content().split()), code
        headings = {'GASTOS CORRIENTES': 'current', 'GASTOS DE CAPITAL': 'capital', 'TOTAL GTOS. CTES. + GTOS. CAP.': 'total'}
        amounts = {}
        for row in doc.xpath('//tr'):
            cells = [' '.join(c.text_content().split()) for c in row.xpath('./td')]
            if cells and cells[0] in headings:
                value = next((s for s in cells[1:] if re.fullmatch(r'[\d.]+,\d{2}', s)), '0,00')
                amounts[headings[cells[0]]] = int(value.replace('.', '').replace(',', '')) * 10_000
        assert set(amounts) == set(headings.values()), (code, amounts)
        assert abs(amounts['total'] - amounts['current'] - amounts['capital']) <= 10_000, (code, amounts)
        organizations.append({'code': code, 'name': name, 'group': group, **amounts})
    return organizations


out = {'years': series, 'initial2025': {k: original25[k] for k in ('interest', 'primaryResult')},
       'supplement': read_supplement(), 'organizations': read_organizations()}
(DATA / 'execution-september.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n',
                                               encoding='utf-8')
