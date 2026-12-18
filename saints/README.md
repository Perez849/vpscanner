# The Many Saints of Wall St.

[Portada](https://perez849.github.io/vpscanner/) · [Escáner anterior](https://perez849.github.io/vpscanner/scanner.html) · [Ediciones en GitHub Actions](https://github.com/Perez849/vpscanner/actions/workflows/saints.yml)

La publicación es pública. No hay órdenes de bróker. Los favoritos quedan en el navegador. El registro recoge las candidaturas del sistema y su evolución teórica, sin datos de carteras personales.

## Operación

- El flujo de la rama principal se programa a las 08:17, 16:17 y 23:17 de Madrid de lunes a viernes. También admite ejecución manual. El horario del proveedor puede retrasarse.
- La portada carga la edición de Pages y la de la rama principal en paralelo. Se queda con la más reciente. Los commits de datos de GitHub Actions no requieren reconstruir Pages. La web vuelve a consultar cada cinco minutos mientras esté visible.
- Si faltan SPY, suficientes activos o datos recientes, el cálculo falla y el último fichero válido se conserva. La web avisa cuando han pasado 12 horas. Una fecha anterior en la referencia significa que aún no hay vela estadounidense de hoy. Los festivos no generan nuevas entradas al cierre.
- El histórico del escáner se mantiene en la raíz y su sincronización comprueba ahora scanner.html. Los únicos datos que escribe el nuevo flujo son latest.json y ledger.json en esta carpeta. No borres el registro al actualizar código.
- Para cambiar el universo, edita universe.py y comprueba la disponibilidad de los históricos y la moneda. El primer activo de cada grupo es su ETF. Los grupos son temáticos y pueden diferir de una clasificación sectorial oficial.
- Se emplean datos diarios de Yahoo Finance mediante el lector de vp.data. Los datos pueden tener retrasos, errores o interrupciones. Revisa las condiciones del proveedor antes de redistribuir o utilizar comercialmente la información. Los indicadores y comentarios de los otros proyectos no entran en el entrenamiento.

## Reproducción desde la raíz con Python 3.12

```sh
python -m pip install numpy==2.3.5 pandas==2.2.3 scikit-learn==1.8.0
export PYTHONPATH=. OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
python saints/test_model.py
python saints/edition.py
python -m http.server 8000
```

Para revisar sólo el diseño basta el servidor HTTP con los datos ya guardados. La ejecución de edition.py requiere red y modifica el registro local. No subas un registro de pruebas a producción.

## Lectura del modelo

La pestaña Modelo detalla señales, filtros, costes, muestreo y límites. La selección usa tendencia ajustada por volatilidad salvo evidencia previa a favor del combinado. Los percentiles de aceleración permiten explorar giros en el radar aunque la señal no pase todos los filtros. Un 100 indica la primera posición por tendencia. No equivale a certeza.

El laboratorio simula carteras de hasta cuatro activos cada 15 sesiones. La evaluación diaria guarda cada señal al cierre, evita duplicar un mismo activo abierto y mide el retorno individual desde la apertura siguiente. Por ello, la cartera histórica y el registro prospectivo responden a preguntas distintas. El resumen de señales cerradas se calcula por operación y no supone una cartera totalmente invertida.

La prueba histórica utiliza el universo disponible en la fecha del cálculo, con sesgos de selección y supervivencia. Se revisó el diseño con resultados preliminares. Una réplica independiente con componentes históricos, costes observados, dividendos y una nueva muestra temporal sería necesaria para afirmar una ventaja persistente.
