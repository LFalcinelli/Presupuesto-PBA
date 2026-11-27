# Genera data/population.json (una sola regla de población) y data/execution-sep-2026.json
# (gasto devengado a septiembre por organismo frente al crédito inicial 2026).
# Fuentes: base_estimaciones_pob_deptos_2022_2035.csv (INDEC), proyecciones-poblacion-2010_2025.csv (PBA),
# serie_ipc_aperturas.csv (INDEC) y los cuadros «<código>_Econ2.htm» del Tomo I de la Contaduría a septiembre 2026.
# Uso: powershell -File scripts/import-coherencia.ps1 -Raw C:\ruta\a\las\fuentes [-Fetch]
param([Parameter(Mandatory)][string]$Raw, [switch]$Fetch)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$inv = [Globalization.CultureInfo]::InvariantCulture
function Save($name, $obj) {
  $json = $obj | ConvertTo-Json -Depth 8 -Compress
  [IO.File]::WriteAllText((Join-Path $root "data\$name.json"), $json, (New-Object Text.UTF8Encoding $false))
  "data/$name.json: {0:N0} bytes" -f $json.Length
}
$geo = Get-Content -Raw -Encoding UTF8 (Join-Path $root 'data\municipios.json') | ConvertFrom-Json
$ids = @($geo.districts | ForEach-Object id)

# --- Población: proyección provincial 2010–2021 (base Censo 2010) e INDEC desde 2022 (base Censo 2022) ---
$province = [ordered]@{}; $districts = @{}
foreach ($id in $ids) { $districts[$id] = [ordered]@{} }
foreach ($r in Import-Csv (Join-Path $Raw 'poblacion-pba.csv') -Encoding UTF8) {
  foreach ($y in 2010..2021) {
    $v = 0; if (-not [int]::TryParse(("" + $r."$y").Trim(), [ref]$v)) { continue }
    if ($r.municipio_id -eq '06') { $province["$y"] = $v }
    elseif ($districts.ContainsKey($r.municipio_id)) { $districts[$r.municipio_id]["$y"] = $v }
  }
}
$indec = @{}
foreach ($l in [IO.File]::ReadLines((Join-Path $Raw 'base_estimaciones_pob_deptos_2022_2035.csv'), [Text.Encoding]::UTF8)) {
  $p = $l.Split(';'); if ($p[0] -ne '06') { continue }
  $y = [int]$p[7]; $id = $p[2].PadLeft(5, '0'); $v = [int]$p[6]
  $province["$y"] = [int]$province["$y"] + $v
  if ($y -le 2027 -and $districts.ContainsKey($id)) { $districts[$id]["$y"] = [int]$districts[$id]["$y"] + $v }
}
$gaps = @(foreach ($id in $ids) { foreach ($y in 2010..2027) { if (-not $districts[$id]["$y"]) { "$id/$y" } } }); if ($gaps.Count) { "Sin dato de población (quedan vacíos): " + ($gaps -join ', ') }
$sortedProvince = [ordered]@{}; foreach ($k in ($province.Keys | Sort-Object { [int]$_ })) { $sortedProvince[$k] = $province[$k] }
Save 'population' ([ordered]@{
  rule = 'Desde 2022: estimaciones de INDEC (base Censo 2022), 1° de julio, ambos sexos. 2010–2021: proyección provincial (base Censo 2010). Las dos bases no se empalman: el cambio de 2021 a 2022 combina crecimiento y cambio de fuente.'
  province = $sortedProvince
  districts = $districts
})

# --- IPC Pampeana: cocientes usados en Cuentas 2026 ---
$ipc = @{}
foreach ($l in [IO.File]::ReadLines((Join-Path $Raw 'serie_ipc_aperturas.csv'), [Text.Encoding]::UTF8)) {
  $p = $l.Split(';'); if ($p[0] -eq '0' -and $p[7] -eq 'Pampeana' -and $p[2] -match 'Nivel general') { $ipc[$p[3]] = [double]::Parse($p[4].Replace(',', '.'), $inv) }
}
$avg = { param($y, $a, $b) ($a..$b | ForEach-Object { $ipc[('{0}{1:D2}' -f $y, $_)] } | Measure-Object -Average).Average }
$ratios = [ordered]@{
  janJun = [math]::Round((& $avg 2026 1 6) / (& $avg 2025 1 6), 6)
  janSep = [math]::Round((& $avg 2026 1 9) / (& $avg 2025 1 9), 6)
  dec2025ToSep2026 = [math]::Round($ipc['202609'] / $ipc['202512'], 6)
}

# --- Gasto devengado a septiembre 2026 por organismo (Contaduría, Tomo I) ---
$csv = Join-Path $Raw 'cgp-organismos-2026-09.csv'
if ($Fetch) {
  $base = 'https://www.cgp.gba.gov.ar/static/ejecucion/2026/09/cuadros/guias/TOMO_I/'
  $map = (Invoke-WebRequest ($base + 'Mapa_Sitio.htm') -UseBasicParsing).Content
  $es = [Globalization.CultureInfo]::GetCultureInfo('es-AR')
  $rows = foreach ($m in [regex]::Matches($map, '(?is)<a[^>]+href\s*=\s*"DGA_(\d+)\.htm"[^>]*>(.*?)</a>')) {
    $code = $m.Groups[1].Value
    $t = ((Invoke-WebRequest ($base + "Html/$($code)_Econ2.htm") -UseBasicParsing).Content -replace '<[^>]+>', ' ' -replace '&nbsp;', ' ' -replace '\s+', ' ')
    $num = { param($rx) $x = [regex]::Match($t, $rx); if ($x.Success) { [double]::Parse($x.Groups[1].Value, $es) } else { 0 } }
    [pscustomobject]@{ code = $code; name = ($m.Groups[2].Value -replace '<[^>]+>', '' -replace '\s+', ' ').Trim(); current = (& $num 'GASTOS CORRIENTES ([\d\.]+,\d+)'); capital = (& $num 'GASTOS DE CAPITAL ([\d\.]+,\d+)') }
  }
  $rows | Export-Csv $csv -NoTypeInformation -Encoding UTF8
}
$cgp = @{}; foreach ($r in Import-Csv $csv -Encoding UTF8) { $cgp[$r.code] = [double]$r.current + [double]$r.capital }
# Correspondencia entre los 48 organismos del art. 5° y los códigos de la Contaduría.
$match = [ordered]@{
  'poder-judicial' = @('10', '11'); 'fiscalia-de-estado' = @('12'); 'junta-electoral' = @('13'); 'tribunal-de-cuentas' = @('14')
  'gobernacion' = @('18', '134', '135'); 'ministerio-de-economia' = @('116'); 'contaduria-general-de-la-provincia' = @('35'); 'tesoreria-general-de-la-provincia' = @('36')
  'ministerio-de-produccion-ciencia-e-innovacion-tecnologica' = @('37'); 'ministerio-de-salud' = @('124'); 'ministerio-de-desarrollo-agrario' = @('49')
  'ministerio-de-infraestructura-y-servicios-publicos' = @('53'); 'consejo-de-la-magistratura' = @('72'); 'ministerio-de-justicia-y-derechos-humanos' = @('73')
  'ministerio-de-seguridad' = @('74'); 'ministerio-de-desarrollo-de-la-comunidad' = @('78'); 'ministerio-de-gobierno' = @('80'); 'ministerio-de-trabajo' = @('88')
  'asesoria-general-de-gobierno' = @('91'); 'defensoria-del-pueblo' = @('92'); 'ministerio-de-comunicacion-publica' = @('129'); 'ministerio-de-mujeres-y-diversidad' = @('133')
  'ministerio-de-ambiente' = @('139'); 'ministerio-de-habitat-y-desarrollo-urbano' = @('140'); 'ministerio-de-transporte' = @('141'); 'servicio-de-la-deuda-publica' = @('127')
  'obligaciones-a-cargo-del-tesoro' = @('128'); 'instituto-cultural-de-la-provincia-de-buenos-aires' = @('103'); 'agencia-de-recaudacion-de-la-provincia-de-buenos-aires-arba' = @('26')
  'comision-de-investigaciones-cientificas' = @('98'); 'ente-administrador-astillero-rio-santiago' = @('39'); 'corporacion-de-fomento-del-valle-bonaerense-del-rio-colorado' = @('51')
  'direccion-de-vialidad' = @('55'); 'organismo-de-control-de-energia-electrica-de-la-provincia-de-buenos-aires-oceba' = @('59'); 'autoridad-del-agua' = @('61')
  'comite-de-cuenca-del-rio-reconquista-comirec' = @('62'); 'comite-de-cuenca-del-rio-lujan-comilu' = @('137'); 'patronato-de-liberados-bonaerense' = @('17')
  'instituto-universitario-policial-provincial-comisario-general-honoris-causa-juan-vucetich' = @('136'); 'organismo-provincial-de-la-ninez-y-adolescencia' = @('138')
  'direccion-general-de-cultura-y-educacion' = @('84'); 'universidad-provincial-del-sudoeste' = @('85'); 'universidad-provincial-de-ezeiza' = @('87')
  'organismo-provincial-de-integracion-social-y-urbana-opisu' = @('130'); 'instituto-de-la-vivienda' = @('57'); 'instituto-provincial-de-asociativismo-y-cooperativismo' = @('142')
  'caja-de-retiros-jubilaciones-y-pensiones-de-las-policias-de-la-provincia-de-buenos-aires' = @('76'); 'instituto-de-prevision-social' = @('90')
}
$areas = Get-Content -Raw -Encoding UTF8 (Join-Path $root 'data\areas.json') | ConvertFrom-Json
if ($match.Count -ne $areas.Count) { throw "Correspondencia incompleta: $($match.Count) de $($areas.Count)" }
$organisms = [ordered]@{}
foreach ($k in $match.Keys) {
  $sum = 0.0; foreach ($c in $match[$k]) { if (-not $cgp.ContainsKey($c)) { throw "Falta el código $c" }; $sum += $cgp[$c] }
  $organisms[$k] = [ordered]@{ devengadoMillions = [math]::Round($sum, 2); codes = $match[$k] }
}
$consolidated = 0.0; foreach ($c in $cgp.Keys) { if ($c -notin '27', '32', '46', '82') { $consolidated += $cgp[$c] } }
Save 'execution-sep-2026' ([ordered]@{
  source = 'Contaduría General de la Provincia, Ejecución presupuestaria al 30 de septiembre de 2026 (datos provisorios), Tomo I, cuadro de clasificación económica de cada organismo. Gasto devengado, millones de pesos.'
  consolidatedMillions = [math]::Round($consolidated, 2)
  legislatureMillions = [math]::Round($cgp['100'] + $cgp['102'], 2)
  ipcPampeana = $ratios
  organisms = $organisms
})
