# Gasto Público PBA

Sitio independiente de Gasto Público CABA, con identidad tipográfica de La Libertad Avanza · Provincia de Buenos Aires.

Dirección pública: [Gasto Público PBA](https://lfalcinelli.github.io/Presupuesto-PBA/).

- `npm run dev`: vista previa en `http://127.0.0.1:8772/Presupuesto-PBA/`.
- `npm run build`: sincroniza `assets/data.js` con `data/`. El sitio funciona también abriendo `index.html`.
- `npm run build:pages`: prepara los archivos públicos en `dist/`. GitHub Actions valida los datos y publica esa carpeta desde `main`.
- `npm test`: controles de reconciliación, cobertura y referencias.
- `node tests/smoke.cjs`: recorrido visual con Playwright (375 y 1440 px, claro y oscuro); no corre en GitHub Actions.

El sitio muestra el Proyecto 2027, el crédito inicial de 2026 y la ejecución en etapas identificadas. El flujo de portada se puede compartir con la composición, la unidad y las ramas abiertas. Los importes se guardan en pesos enteros, salvo partidas expresamente transcritas en millones. Los originales de trabajo quedan fuera del sitio.

Para regenerar las extracciones con Python (openpyxl, pypdf, xlrd y lxml), descargar [las fuentes de entrada](FUENTES.md) y ejecutar `python scripts/build-data.py /ruta/a/las/fuentes`, `python scripts/import-fiscal.py /ruta/a/las/fuentes`, `python scripts/import-additional-fiscal.py /ruta/a/las/fuentes` y `npm run build`. Verificar contra sus documentos las cifras del Mensaje, del informe municipal y de las obras revisadas.

Tipografía local [DM Sans](https://github.com/googlefonts/dm-fonts) bajo [SIL OFL 1.1](assets/dm-sans-OFL.txt).

## Estructura (rediseño de noviembre de 2026)

- **Inicio:** cifras del proyecto, flujo de recursos y gastos, y cuatro claves enlazadas.
- **Proyecto 2027:** resumen en cascada, composición en rectángulos (finalidad, tipo de gasto y organismo), variaciones reales frente al votado 2026 (en % y en pesos), recursos y planillas.
- **Cuentas 2026:** ingresos, gasto y resultados a septiembre, con series 2023–2026, ejecución por organismo y el primer semestre por separado. Incluye presupuesto votado (Planilla A), modificaciones y deuda. Las rutas anteriores (`#presupuesto?vista=v2026`, `avance`, `deuda`) redirigen acá.
- **Mi municipio:** mapa con cinco indicadores, ranking de los 135 partidos, comparación con otro partido o el promedio y obras de 2026 y 2027. Las cuentas de los 135 municipios en conjunto incluyen el resultado y el gasto de 2016–2025, las principales tasas y el detalle regional de 2025.
- **Historia:** cada serie en pesos de 2025, pesos de cada año, % del PBG o por habitante desde 2005; comparación entre dos años; composición en el tiempo (finalidades, tipo de gasto y recaudación 1984–2025); empleo público y salario medio real.

Los gráficos están en `assets/charts.js` (sin dependencias). Sin Node, `scripts/pack-data.ps1` arma `assets/data.js`; scripts/import-series.ps1 y scripts/import-planillas-2026.ps1 (con scripts/pdf-text.ps1) regeneran los conjuntos nuevos desde las fuentes de [FUENTES.md](FUENTES.md).

La ejecución a septiembre de 2026 reúne ingresos, gastos y resultados en el mismo corte. Incluye cuatro años a septiembre y fichas de los organismos de Contaduría. El semestre y la previsión de cierre anual conservan su propio período y fuente.

Para regenerar ese corte, ejecutar `python scripts/import-execution-september.py /ruta/a/los/pdf /ruta/al/ipc-actualizado.csv /ruta/a/los/cuadros`. Los nombres y los enlaces de entrada están en [FUENTES.md](FUENTES.md).

Para regenerar las series consolidadas y la distribución regional de finanzas municipales, ejecutar `python scripts/import-municipal-report.py /ruta/al/informe-municipal.pdf`.

Tras preparar los datos base, `import-budget2026.py` genera `budget2026.json` (Planilla H completa) y `import-fiscal-update.py` genera `fiscal-update.json` (Contaduría, deuda y finanzas municipales). `import-fiscal.py` genera la recaudación mensual de `fiscal-series.json`. El crédito inicial y la proyección de cierre 2026 se comparan con el proyecto usando el supuesto de inflación promedio anual de 21,1%. Las comparaciones de ejecución usan IPC observado.

Reglas comunes desde el 27/11 (tarde): todas las variaciones reales usan el **IPC Pampeana**; la población es una sola serie (`data/population.json`: INDEC base Censo 2022 desde 2022, proyección provincial antes), con la población de cada año en cada vista. `scripts/import-coherencia.ps1` regenera la población y la ejecución por organismo (ver [FUENTES.md](FUENTES.md)).
