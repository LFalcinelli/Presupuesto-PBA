"""Extrae las series de Finanzas Municipales 2016–2025 del informe de agosto de 2026."""
from io import BytesIO
import json
from pathlib import Path
import re
import sys

from pypdf import PdfReader

DATA = Path(__file__).resolve().parents[1] / 'data'
REPORT = PdfReader(BytesIO(Path(sys.argv[1]).read_bytes().removeprefix(b'\xef\xbb\xbf')))
YEARS = range(2016, 2026)
TABLE_VALUE = re.compile(r'(\d[\d.]*)\s+\d+,\d+\s*%\s+-?\d+,\d+\s*%')

# El orden de este diccionario corresponde al Anexo II. En las siete filas
# de servicios sociales se preserva la relación con su subtotal.
FUNCTIONS = {
    'HCD (P. Legislativo)': ('council', 'Concejos deliberantes'),
    'Administración Gubernamental (P.': ('government', 'Administración gubernamental · Ejecutivo'),
    'Seguridad': ('security', 'Seguridad'),
    'Servicios Sociales': ('social', 'Servicios sociales'),
    'Salud': ('health', 'Salud'),
    'Promoción y Asistencia Social': ('assistance', 'Promoción y asistencia social'),
    'Educación, Cultura y Deportes': ('education', 'Educación, cultura y deportes'),
    'Vivienda': ('housing', 'Vivienda'),
    'Alumbrado Público': ('lighting', 'Alumbrado público'),
    'Recolección de Residuos, Barrido y': ('waste', 'Recolección de residuos, barrido y limpieza'),
    'Obras Públicas y resto de Urbanismo (*)': ('publicWorks', 'Obras públicas y resto de urbanismo'),
    'Transporte, Ecología, Medio Ambiente,': ('economic', 'Transporte, ambiente, comercio y otras funciones'),
    'Deuda Pública (intereses)': ('interest', 'Intereses de la deuda pública'),
    'TOTAL': ('total', 'Total'),
}

table = REPORT.pages[57].extract_text(extraction_mode='layout')
assert 'ANEXO II - GASTO POR FINALIDAD Y FUNCIÓN 2016 - 2025' in table
values = {}
for line in table.splitlines():
    cells = TABLE_VALUE.findall(line)
    if not cells:
        continue
    label = line[:TABLE_VALUE.search(line).start()].strip()
    code, _ = FUNCTIONS[label]
    assert code not in values and len(cells) == len(YEARS), label
    values[code] = [int(x.replace('.', '')) for x in cells]

# Transcripción de los gráficos 18 y 28 y los cuadros 3 y 4.
balances = [11136, -1760, 11310, -9596, 26813, 30395, 55968, -779, 628812, -213059]
deficits = [15, 92, 36, 113, 26, 45, 49, 81, 33, 100]
real_spending = [10.6, 12.8, 11.9, 11.9, 10.3, 12.4, 13.1, 13.0, 9.8, 11.6]
region_amounts = {
    'council': (93251, 61235),
    'government': (1538413, 718777),
    'security': (478225, 222646),
    'social': (4917861, 2958886),
    'health': (1229403, 1228963),
    'assistance': (677299, 278193),
    'education': (636157, 392878),
    'housing': (66528, 36928),
    'lighting': (174591, 100021),
    'waste': (983556, 321686),
    'publicWorks': (1150327, 600217),
    'economic': (336319, 303901),
    'interest': (1962, 2211),
    'total': (7366031, 4267656),
}

social_keys = ['health', 'assistance', 'education', 'housing', 'lighting', 'waste', 'publicWorks']
top_keys = ['council', 'government', 'security', 'social', 'economic', 'interest']
assert set(region_amounts) == set(values)
for i in range(len(YEARS)):
    assert abs(sum(values[key][i] for key in top_keys) - values['total'][i]) <= 5
    assert abs(sum(values[key][i] for key in social_keys) - values['social'][i]) <= 5
for code, amounts in region_amounts.items():
    assert abs(sum(amounts) - values[code][-1]) <= 2, code

close = json.loads((DATA / 'composition.json').read_text(encoding='utf-8'))['municipalClose2025']
assert close['balanceMillions'] == balances[-1] and close['deficitDistricts'] == deficits[-1]
assert sum(close[key] for key in ['ownCurrentMillions', 'otherCurrentMillions', 'capitalIncomeMillions']) == values['total'][-1] + balances[-1]

out = {
    'annual': [{'year': year, 'spendingMillions': spending, 'balanceMillions': balance,
                'deficitDistricts': deficit, 'realSpendingBillions': real}
               for year, spending, balance, deficit, real in zip(YEARS, values['total'], balances, deficits, real_spending)],
    'functions': [{'id': code, 'label': name, 'withinSocial': code in social_keys,
                   'annualMillions': values[code], 'regionsMillions': region_amounts[code]}
                  for code, name in FUNCTIONS.values() if code != 'total'],
    'regionTotalsMillions': region_amounts['total'],
    # Gráfico 6, recaudación en concepto de tasas y derechos.
    'rateShares': [
        ['Tasa de Inspección de Seguridad e Higiene', 43],
        ['Alumbrado, Barrido y Limpieza', 29],
        ['Servicios de salud', 5], ['Red vial', 4], ['Servicios sanitarios', 2], ['Otras tasas y derechos', 17],
    ],
}
(DATA / 'municipal-report.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
