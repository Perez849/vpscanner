# Auditoría de The Many Saints of Wall St. · 19 de diciembre de 2026

> Actualización del 24 de diciembre de 2026. Los siete planes, sus calendarios, las curvas y las comparaciones de Mi plan utilizan una sola entrada cada 15 sesiones. Los resultados de esta auditoría corresponden a la versión del 19 de diciembre. Consulta [Mi plan](https://perez849.github.io/vpscanner/#Plan) para simular la versión actual.

[Mi plan](https://perez849.github.io/vpscanner/#Plan) · [Registro](https://perez849.github.io/vpscanner/#Seguimiento) · [Ejecuciones](https://github.com/Perez849/vpscanner/actions/workflows/saints-editions.yml)

## Qué cambia

| Área | Hallazgo | Control aplicado |
| --- | --- | --- |
| Fechas | El desplazamiento original cambiaba las señales que se compraban. | D+0 fija la lista. D+1 a D+15 solo desplazan la compra y su venta. Los distintos inicios se usan para evaluar sensibilidad. |
| Composición | El tamaño fijo impedía aislar el coste de diversificar. | El Top k toma los primeros k del mismo ranking con el mismo capital. Cada tamaño exige precios para la lista completa. No se reentrena el modelo al quitar valores. |
| Señales | El archivo auxiliar agrupaba cada símbolo abierto y solo cubría Adaptativo. | Registro por cierre, modelo, demora y símbolo. Las listas de ambos modelos conservan el orden. El control antiguo se identifica aparte. |
| Repeticiones | Una nueva edición podía recalcular candidatos, riesgo y selección después de confirmar. | Se reutiliza la primera lista confirmada para activos y riesgo. Las puntuaciones actuales del radar pueden evolucionar. Los nuevos cierres guardan también las puntuaciones de selección y pesos originales en el registro. |
| Vencimientos | Una revisión histórica de precios podía cambiar la rentabilidad diferida. | Se conserva la apertura observada y se sella cada retorno con los dos extremos ajustados del mismo corte al vencer. Las siguientes ejecuciones comprueban que se conserva lo ya registrado. |
| Renovaciones | Faltaba separar saldo desconocido y apertura ya pasada. | Si falta el cierre anterior no se imputa una nueva inversión. Si el saldo se conoce después de la apertura se omite ese turno. Las partes no se financian entre sí. |
| Configuración | Finalizar podía eliminar el seguimiento. | Archivo local de las entradas, CSV por posición y copia JSON. Se conserva el modelo, tamaño y coste de lo ya abierto. Los borradores del simulador requieren confirmación para aplicarse. |
| Pantallas | Había etiquetas de demora contradictorias, cursores con identificadores repetidos y avisos de retraso en fin de semana. | Etiqueta de la simulación activa, cursores separados, avisos según sesión y distinción entre último cierre y preapertura. |
| Publicación | Un registro ausente podía reiniciarse en blanco. | Fallo explícito ante registro ausente, revisión de sesiones previas o cambio de datos sellados. Python y las pruebas de JavaScript se ejecutan antes de guardar cada edición. |

## Resultado reproducible por tamaño

[Edición utilizada](https://github.com/Perez849/vpscanner/blob/99005c7ae79629d08cf5a7ba9d873c1f171a0edc/saints/latest.json). Periodo del 2 de enero de 2024 al 18 de diciembre de 2026. Compra D+3 en la tercera apertura posterior a la señal. Salida al cierre de la sesión 15 contando la de entrada. Una sola parte de 10.000 USD al inicio, posiciones fraccionadas y equiponderadas. Se reinvierte su saldo. Cada orden cuesta 1 USD más el 0,10 % sobre el importe negociado en cada sentido. Se mantienen los mismos 48 cierres de señal en cada variante. El neto es acumulado y las caídas se miden con valores diarios de liquidación.

| Modelo | Valores | Bruto | Neto | Caída máxima | Órdenes | Fijo USD | Variable USD | Inicios mejores que la cesta completa |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Tendencia | 1 | 227,44 % | 195,95 % | −36,96 % | 96 | 96 | 2.323,31 | 14/15 |
| Tendencia | 2 | 307,68 % | 267,27 % | −29,34 % | 192 | 192 | 2.705,73 | 12/15 |
| Tendencia | 3 | 157,04 % | 129,81 % | −25,72 % | 288 | 288 | 1.916,99 | 9/15 |
| Tendencia | 4 | 116,82 % | 92,41 % | −31,25 % | 384 | 384 | 1.667,64 | Base |
| Adaptativo | 1 | 91,41 % | 72,63 % | −43,54 % | 96 | 96 | 1.390,00 | 5/15 |
| Adaptativo | 2 | 119,31 % | 96,22 % | −32,58 % | 192 | 192 | 1.300,47 | 8/15 |
| Adaptativo | 3 | 69,48 % | 50,48 % | −28,24 % | 288 | 288 | 1.261,87 | 7/15 |
| Adaptativo | 4 | 72,27 % | 51,62 % | −29,39 % | 384 | 384 | 1.211,86 | 8/15 |
| Adaptativo | 5 | 94,16 % | 70,60 % | −34,11 % | 480 | 480 | 1.469,85 | Base |

Las 15 fechas iniciales evaluadas se solapan y cada una compara la misma secuencia para ambos tamaños. El resultado depende del periodo y de las fechas concretas. Entre 2018 y 2023, con el primer inicio de ese intervalo y 99 cestas, Tendencia Top 2 rindió un 355,93 % frente al 434,36 % de cuatro. Adaptativo Top 2 obtuvo un 410,86 % frente al 167,53 % de cinco.

En el periodo completo desde enero de 2018 hubo 149 cestas por calendario base. El Top 2 superó a la lista completa en 12 de 15 inicios con Tendencia y en 9 de 15 con Adaptativo. Con la misma tarifa fija, esos 149 ciclos redujeron los costes fijos en 596 y 894 USD respectivamente. El coste proporcional se aplica al capital efectivamente negociado.

Otra comprobación usa las 2.225 señales diarias completas, solapadas, con presupuesto constante por señal. La mejora media de Top 2 frente a la cesta completa fue de 0,41 puntos porcentuales en Tendencia y 0,34 en Adaptativo. Los intervalos aproximados del 95 % con 29 retardos incluyen cero en ambos casos (−0,04 a 0,85 y −0,03 a 0,70). No hay corrección por selección múltiple. El universo actual introduce sesgo de supervivencia. Esta prueba exploratoria no acredita una ventaja futura.

## Cómo reconstruir una posición

1. Buscar el cierre en el registro de señales. La primera confirmación disponible es del 18 de diciembre de 2026. El identificador público combina fecha, modelo, demora y símbolo. El registro privado añade plan y parte. Una nueva aparición del mismo título conserva su propio vencimiento.
2. Consultar en [ledger.json](https://github.com/Perez849/vpscanner/blob/main/saints/ledger.json) la lista ordenada de confirmedBaskets y su hora. Las nuevas confirmaciones incluyen la referencia de código y la ejecución de GitHub. El primer registro anterior a esta mejora conserva la hora y los nombres originales, sin inventar procedencia.
3. En fills, localizar fecha de compra y símbolo. La apertura se incorpora en la primera edición con sesión completa. El cierre y los extremos ajustados se sellan una vez al vencer. La razón de adjusted entre basis menos uno es el bruto. Observations recoge la ejecución que observó el precio. Se comparten precios entre señales que compran el mismo símbolo en la misma apertura.
4. En Seguimiento, exportar el CSV personal para cruzar importes. El beneficio por valor es el importe vendido menos el comprado y menos los dos gastos. Los precios nominales pueden diferir de los ajustados por dividendos y desdoblamientos. Un campo vacío indica que el dato falta o todavía no corresponde. El archivo público incluye todas las demoras, incluso si ninguna corresponde al plan personal.

El seguimiento es una simulación. La web no recibe ejecuciones del bróker. No se estiman impuestos, cambio de moneda, horquilla, deslizamiento ni limitaciones para negociar fracciones. Un cierre sin señal confirmada no genera una compra retroactiva. El histórico reconstruido puede variar si cambia el proveedor. Las correcciones del registro sellado requieren revisión manual en Git. La copia JSON es privada y se restaura en un navegador sin plan ni historial. Si se elimina el almacenamiento local sin copia, el servidor solo puede recuperar las señales públicas. Revisar el calendario de [NYSE](https://www.nyse.com/trade/hours-calendars) antes de octubre de 2028.

## Pruebas

Desde la raíz, con las dependencias de la [automatización](../.github/workflows/saints-editions.yml) y Node moderno, ejecutar lo siguiente.

```bash
OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1 python saints/test_model.py
for suite in saints/test_*.cjs; do node "$suite" || exit 1; done
```

El corte revisado incluye 12 pruebas Python, controles de información futura, 96 configuraciones gráficas, seis vistas con DOM simulado y 156 fichas. Para la serie completa se contrastaron 405 configuraciones de cartera. Se reprodujeron por posición las 376 viables y 29 se interrumpieron al no cubrir gastos en alguna parte. Se probaron también 405 identificadores sintéticos con símbolos repetidos, cierres ausentes, retrasos, revisiones y cambios de plan. La cantidad de casos viables depende de la edición. Estas comprobaciones no cubren todos los navegadores, eventos extraordinarios o posibles errores del proveedor.
