"""Extrae el presupuesto inicial 2026 de las planillas oficiales A y H."""
import json
from pathlib import Path
import re
import sys

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
INPUT = Path(sys.argv[1])
OUTPUT = ROOT / 'data'
AMOUNT = r'-?[0-9][\d.]*'


def pages(name):
    for page in PdfReader(INPUT / name).pages:
        yield page.extract_text(extraction_mode='layout').splitlines()


def peso(value):
    return int(value.replace('.', ''))


purpose_ids = ['administration', 'security', 'social', 'economic', 'debt']
purpose = {}
for page in list(pages('consolidadas-2026.pdf'))[:2]:
    for line in page:
        match = re.match(r'^\s*([1-5])\.0\.0\s+-\s+.+?\s{2,}(' + AMOUNT + r')\s{2,}', line)
        if match:
            purpose_id = purpose_ids[int(match[1]) - 1]
            purpose.setdefault(purpose_id, peso(match[2]))
project = json.loads((OUTPUT / 'project.json').read_text(encoding='utf-8'))
assert set(purpose) == set(purpose_ids)
assert sum(purpose.values()) == project['prior']['spending']

district_ids = {d['id'] for d in json.loads((OUTPUT / 'municipios.json').read_text(encoding='utf-8'))['districts']}
amounts = r'\s{2,}' + r'\s{2,}'.join([f'({AMOUNT})'] * 4) + r'\s*$'
district_line = re.compile(r'^\s*TOTAL\s+(\d{1,3})\s+-\s+(.+?)' + amounts)
project_line = re.compile(r'^\s*(\d{1,6})\s+(\d+)\s+(\d+)\s+(\d+)\s+(.+?)' + amounts)
all_line = re.compile(r'^\s*TOTAL GENERAL' + amounts)
districts = {}
unallocated = {}
total = None
group = None
last_title = None
organism = ''
for page_no, page in enumerate(pages('proyectos-partido-2026.pdf'), 1):
    for line in page:
        district_match = district_line.match(line)
        row_match = project_line.match(line)
        general_match = all_line.match(line)
        organ_match = re.match(r'^\s+\d\.\d\.\d\.\d{2}\.\d{2}\.\d{3}\s+-\s+(.+?)' + amounts, line)
        if district_match:
            part_code = {'217': '218'}.get(district_match[1], district_match[1])
            district_id = '06' + part_code.zfill(3)
            group = {'totals': [peso(x) for x in district_match.groups()[2:]], 'items': []}
            if district_id in district_ids:
                assert district_id not in districts
                districts[district_id] = group
            else:
                assert district_match[1] in {'889', '999'}, district_match.groups()
                unallocated[district_match[2]] = group
            last_title = None
            organism = ''
        elif general_match:
            total = [peso(x) for x in general_match.groups()]
        elif organ_match:
            organism = ' '.join(organ_match[1].strip(' -').split())
            last_title = None
        elif row_match and group is not None:
            code, _, _, fund, name, *credits = row_match.groups()
            last_title = [code, fund, ' '.join(name.split()), [peso(x) for x in credits], page_no, organism]
            group['items'].append(last_title)
        elif last_title and 22 <= len(line) - len(line.lstrip()) <= 36 and re.match(r'^[A-ZÁÉÍÓÚÑ0-9(\-]', line.strip()):
            part = line.strip()
            if not re.match(r'^(PROVINCIA|DIRECCI[ÓO]N PROVINCIAL|PRESUPUESTO GENERAL|PROYECTOS POR PARTIDO|PLANILLA|PROY\s+INC|FUN\s+FIN)', part):
                last_title[2] += ' ' + ' '.join(part.split())
            last_title = None

assert total and len(districts) >= 125, (total, len(districts))
groups = list(districts.values()) + list(unallocated.values())
for g in groups:
    observed = [sum(r[3][i] for r in g['items']) for i in range(4)]
    assert g['items'] and observed == g['totals'], (g['totals'], observed)
assert [sum(g['totals'][i] for g in groups) for i in range(4)] == total
out = {
    'purpose': purpose,
    'projects': districts,
    'projectTotals': total,
    'projectUnallocated': {k: v['totals'] for k, v in unallocated.items()},
    'projectLines': sum(len(g['items']) for g in groups),
}
(OUTPUT / 'budget2026.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print(len(districts), out['projectLines'], total)
