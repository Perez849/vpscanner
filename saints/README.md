# The Many Saints of Wall St.

[Portada](https://perez849.github.io/vpscanner/) · [Comparador](https://perez849.github.io/vpscanner/#Modelo) · [Ediciones](https://github.com/Perez849/vpscanner/actions/workflows/saints-editions.yml)

[Morning](https://perez849.github.io/vpscanner/#Mercados) reúne crónicas propias generadas por reglas a partir de cotizaciones, cálculos del radar y publicaciones oficiales. Se conservan las últimas nueve ediciones y se sustituye la anterior si se repite la misma franja en la fecha de Madrid. Los datos del mercado estadounidense se comparan solo entre observaciones de la misma sesión. En la edición previa a la apertura, las lecturas nuevas de Asia, futuros y divisas requieren la fecha de Madrid de la edición. Las hipótesis de impacto no intervienen en la selección de activos. El escáner previo sigue disponible en [su propia página](https://perez849.github.io/vpscanner/scanner.html). No hay conexión al bróker. Los favoritos se guardan en el navegador.

## Contexto de Morning

Las tres ediciones consultan las notas y actuaciones de la Casa Blanca, la Reserva Federal, el BCE, el BLS (empleo, IPC y precios de producción) y el BEA (PIB y gasto). El módulo `dispatch.py` interpreta fuentes RSS y Atom mediante reglas en español. Admite hasta dos asuntos distintos con enlace al organismo y fecha de publicación dentro de las 96 horas anteriores al corte. La fecha del documento se distingue de la hora de la edición. No cubre todas las declaraciones ni interpreta entrevistas. Si falta una fuente, se omite. Si no hay un documento reconocido, se mantiene la crónica de mercado. Los movimientos se miden por sesión y no prueban una reacción al anuncio. Una nota editorial añadida después se identifica de forma separada y queda vinculada únicamente a su edición.

## Respaldo de cotizaciones

El generador guarda en `ledger.recentBars` hasta seis sesiones estadounidenses cerradas con apertura, máximo, mínimo, cierre, volumen nominal y distribución. Ante un hueco, consulta otras ventanas de Yahoo y después la copia guardada. Si sigue faltando una sesión completa, consulta [Market History](https://getmarkethistory.com/data/stocks/us/) para esa acción o ETF. Contrasta los cierres comunes anteriores con una tolerancia del 0,5 % para detectar escalas distintas. Si hay un cierre publicado, exige que se encuentre dentro del rango de la sesión y respeta su precio con la misma tolerancia. Descarta barras de relleno, incompatibles o incompletas. La fuente de cada recuperación queda en el log de Actions. Los volúmenes y precios del segundo proveedor pueden diferir. El histórico largo, los eventos corporativos y las cotizaciones en curso siguen dependiendo de Yahoo.

Las ediciones comprueban los cierres pendientes contra el calendario de NYSE. Para cada sesión pendiente se recortan todas las series a esa fecha, se comprueba la cobertura y se registra el cierre con la hora de recuperación. El estado «Cierre recuperado» distingue esa lista de una publicada puntualmente. Si la entrada ya pasó, la lista no activa una operación retroactiva del plan. El Morning exige referencias nuevas. Los festivos completos de NYSE se excluyen del intradiario y del cierre. Se conservan las aperturas ya publicadas cuando el cierre ajustado sigue siendo el mismo.

## Lectura diaria

Hoy muestra la lectura del mercado, la situación del plan y las listas de candidatos. Morning contiene la crónica, el mapa global y la rotación sectorial. Radar permite filtrar activos. Mi plan reúne el editor de estrategia, el calendario con importes y el simulador interactivo. El registro distingue las entradas personales simuladas del registro de señales de los siete modelos y del control auxiliar de Adaptativo. El panel de oportunidades distingue cinco candidatos del modelo adaptativo, cuatro líderes de tendencia, recuperaciones semanales y ETF por sector. El percentil 100 indica el primer puesto del panel correspondiente. Los precios pueden llegar con retraso y el volumen de la sesión parcial está incompleto.

Las fichas incluyen hasta 60 casos similares anteriores. Desde 2018 se toma un activo por cada bloque no solapado de 15 sesiones, siempre con resultado vencido antes del corte. Se ordenan por distancia cuadrática media en diez dimensiones normalizadas. Se emplean cinco puntuaciones, fuerza a seis meses, proximidad al máximo, volatilidad, beta y amplitud. No se usa el resultado futuro para buscar vecinos. Son referencias descriptivas que abarcan otros activos, sin calibración probabilística ni validación como señal independiente.

## Modelo adaptativo

- **Tendencia** ordena por la combinación de rendimientos de 60 y 20 sesiones, con pesos del 65 % y 35 %, dividida por la volatilidad diaria de 20 sesiones con suelo del 0,3 %. Como estrategia independiente mantiene cuatro activos.
- **Persistencia** pondera el avance ajustado a seis y doce meses excluyendo las últimas 10 y 21 sesiones, la eficiencia de la trayectoria y la distancia al máximo de seis meses.
- **Rotación** combina el impulso mediano del grupo, el retorno residual frente al mercado, la aceleración, el flujo de volumen, la compresión y el liderazgo dentro del grupo.
- **Retroceso** busca debilidad de uno y cinco días dentro de una tendencia alcista más larga.
- **Aprendizaje** estima el rango de retorno mediante Ridge y árboles de gradiente, y el signo del retorno neto con otro conjunto de árboles. Combina los dos percentiles al 60 % y 40 %. Los 26 predictores se construyen exclusivamente con datos disponibles en la sesión. Cada 63 sesiones se vuelve a entrenar con hasta 1.260 sesiones, muestreo cada cinco días y exclusión de cualquier operación que termine en o después de la fecha de reentrenamiento.

Las últimas cuatro estrategias simulan cinco posiciones cada una. Las ponderaciones adaptativas emplean las últimas 504 señales diarias vencidas de cada estrategia. A la media del exceso recortado al ±15 % se suma 0,025 veces la desviación de la frecuencia de beneficios sobre el 50 % y se descuenta un cuarto de las pérdidas medias contando ceros. Se divide por la desviación del exceso con suelo del 2,5 %, se multiplica por cinco y se acota a ±1,5. Los pesos finales combinan un 75 % de softmax de estas cifras y un 25 % de equiponderación. Los pesos se aplican a percentiles transversales. La selección toma los cinco primeros sin concentraciones máximas por sector. La portada señala la mayor correlación por pares de la cesta.

## Evaluación

Estudio de referencia independiente de Mi plan. Un bloque empieza en el cierre de la señal. La entrada de los activos se simula en la apertura siguiente y la salida al cierre de la sesión 15. Se descuentan 20 puntos básicos por ida y vuelta. Entre el cierre y la apertura siguiente se permanece en efectivo sin remuneración. SPY se mantiene de cierre a cierre sin costes. Universo reparte el mismo capital entre todos los activos elegibles con los costes de la selección. Los cierres del proveedor incorporan desdoblamientos. Para los valores y SPY se redondean los precios a cuatro decimales y se reinvierten las distribuciones declaradas por el proveedor al cierre de la fecha ex-dividendo. Así se evitan las revisiones pequeñas de la columna de cierre ajustado. No se computa el dividendo de la fecha de entrada si se compra en su apertura. Resultados en USD sin impuestos. Las caídas máximas se calculan sobre cierres diarios. Se comparan los 15 calendarios posibles desplazando la primera señal. Cada uno termina en el último bloque completo disponible. No son muestras independientes.

Se evaluaron las reglas fijadas en el [primer diseño](https://github.com/Perez849/vpscanner/commit/0bdfec1eb0de05b0f67d34c44dd875898bdfd603) sobre 2018–2023 sin utilizar el resultado de ese periodo para elegirlas. El tramo desde 2024 ya se había explorado en la primera versión. Ambos se evalúan cronológicamente con reentrenamiento móvil. El universo de empresas actuales tiene sesgo de supervivencia. Los ETF y sus componentes pueden duplicar exposiciones. Los precios históricos, el efecto de los desdoblamientos en el filtro de dos dólares, la composición actual y la disponibilidad del proveedor pueden introducir diferencias de selección. La prueba no acredita rentabilidad futura.

El [desglose original](original.json) permite reproducir las 196 posiciones de tendencia de la versión anterior. Los resultados iniciales usaban precios sin dividendos y SPY solo durante las ventanas operativas. No mezcles las dos metodologías. El registro prospectivo diario mide cada posición publicada y evita duplicar un ticker abierto. Su frecuencia de entrada diaria es diferente de la simulación por bloques.

## Operación

Las horas objetivo de lunes a viernes son 08:17, 16:17 y 23:17 de Madrid. GitHub despierta en UTC en los minutos 17 y 43, con varias ventanas para incluir los dos horarios de Madrid y tolerar retrasos. Cada ejecución comprueba la hora local y la última crónica de la franja. Solo genera si falta dentro de las tres horas siguientes. El cierre requiere una selección confirmada de esa sesión. Las comprobaciones posteriores a medianoche siguen asociadas al viernes si corresponde. Una actualización de `saints/refresh-request.txt` permite solicitar la misma comprobación desde fuera del programador. El texto es informativo, nunca se ejecuta. La ejecución manual de Actions fuerza una actualización. Cada ejecución deja un resumen con la hora de Madrid y su motivo.

La web consulta Pages y la rama principal, elige la edición más reciente y revisa cambios cada cinco minutos cuando está visible. Una descarga incompleta puede impedir la edición. El registro solo se publica después de superar las pruebas.

Para reproducir el cálculo desde la raíz en un entorno de prueba con Python 3.12 y acceso a Internet, ejecuta los comandos siguientes. La ejecución actualiza la copia local de latest.json y ledger.json. Mantén el registro de producción separado de las pruebas.

```sh
python -m pip install numpy==2.3.5 pandas==2.2.3 scikit-learn==1.8.0
export PYTHONPATH=. OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
python saints/test_model.py
python saints/edition.py
python -m http.server 8000
```

### Rentabilidad de la cartera continua

La tabla anual divide la curva diaria de la cuenta en años sin volver a generar la cartera. Para cada año se calcula el cambio desde el último saldo del año anterior o desde el inicio elegido. La capitalización de esos rendimientos sin redondear reproduce el acumulado. SPY usa las mismas fechas. La caída anual se mide desde el máximo del año, incluido el saldo inicial. La columna de gastos suma órdenes efectivas del simulador por fecha de ejecución. La venta hipotética para valorar posiciones abiertas no se registra como operación. «Desde» cambia la primera señal de la simulación completa. Los estudios de sensibilidad con otros inicios y de demora por señal son independientes.

### Mi Plan

[Mi plan](https://perez849.github.io/vpscanner/#Plan) utiliza una cuenta y una única entrada con el saldo disponible, incluidos los gastos, en los siete modelos. La revisión se realiza cada 15 sesiones de bolsa. Los modelos defensivos pueden permanecer en efectivo. D+0 es el cierre que fija la lista y D+1 la siguiente apertura. Adaptativo y Tendencia también permiten elegir el número de valores y demoras hasta D+15 sin dividir el capital. La web guarda los ajustes en el navegador y no envía órdenes.

La lista del plan se fija con la primera edición confirmada del cierre y se utiliza en la apertura elegida. La cartera vuelve a operar en la apertura que cae 15 sesiones después de su entrada. Si falta la confirmación, conserva sus posiciones y su efectivo hasta el siguiente turno. El registro conserva las listas publicadas de los siete modelos. Las filas activas indican el vencimiento teórico, sin presuponer que el usuario haya hecho operaciones. Se usan sesiones observadas de SPY y la [programación de NYSE](https://www.nyse.com/trade/hours-calendars) para los próximos vencimientos. Revisar la tabla de festivos y cierres anticipados de plan.js antes de octubre de 2028.

La tarifa inicial por compra y por venta es el mayor entre el 0,20 % del efectivo negociado y 23 € por orden. Para cada valor se calcula su propia comisión. Con presupuesto individual B en dólares, tipo r en tanto por uno y mínimo M convertido a dólares, el importe invertido es el menor entre B/(1+r) y B−M. Cada venta de importe V deja V−max(rV,M). Los precios ajustados admiten fracciones. No se incluyen impuestos, deslizamiento ni costes de cambio de moneda. El EUR/USD se usa para traducir el mínimo. Se conserva el dato de la sesión cuando se publica y se toma el último cambio disponible para estimaciones. El CSV personal incluye el mínimo, ambos cambios y los gastos de cada lado. Las antiguas operaciones conservan su propio esquema de costes.

El bloque de suscripción permite elegir el cierre de selección y, por separado, la demora hasta la compra. Al activar el plan se fija la fecha de señal y el navegador selecciona las listas de ese modelo. Cambiar los gastos o el modelo sin cambiar el tamaño de la cesta conserva el calendario, las posiciones en curso y sus condiciones originales. Cambiar el tamaño de una cesta abierta, el capital, la señal inicial o la demora inicia un calendario nuevo con ese presupuesto una vez que haya vencido la cesta anterior. Finalizar detiene las entradas futuras y archiva las operaciones en este navegador. En Seguimiento se puede exportar el detalle a CSV y guardar una copia JSON para restaurarla en un navegador sin plan ni archivo personal. La selección de fechas en el simulador histórico es independiente.

Cada cierre publicado almacena la lista original. El servidor conserva las listas confirmadas y publica el rendimiento de la entrada inmediata y las cotizaciones ajustadas para valorar las entradas diferidas. Se respetan los títulos originales. El navegador aplica los costes personales y reinvierte el saldo disponible. Si falta la valoración se indica que el importe está pendiente. La fecha y las tarifas personales no se publican en GitHub.

### Comparar y suscribir

Al abrir [Mi plan](https://perez849.github.io/vpscanner/#Plan) se trazan las curvas de todos los tamaños viables para la estrategia elegida y la de SPY. La gráfica normaliza cada saldo a 100 y el cursor muestra dólares. Tocar el nombre de una curva o una fila de la tabla elige los primeros k valores de cada ranking. El periodo histórico solo afecta al estudio. La tabla por periodos reinicia cada simulación desde la fecha de su columna. La tabla de costes sigue el intervalo del gráfico.

**Suscribir este plan** guarda la vista previa y abre Hoy. Desde ese momento, Hoy muestra el estado del plan guardado, las salidas, el próximo cierre de selección, los importes y las compras simuladas. Los nuevos ensayos del comparador quedan en borrador hasta pulsar **Actualizar mi suscripción**. Los planes previos conservan su configuración.

[Mi historial](https://perez849.github.io/vpscanner/#Seguimiento) reconstruye las señales que correspondían al plan aunque el navegador estuviera cerrado. Suma el beneficio o pérdida de cada posición al venderla, distinguiendo las valoraciones de posiciones aún abiertas. Un cambio de presupuesto no se contabiliza como rendimiento. La tabla acumulada corresponde a la suscripción vigente. Las suscripciones finalizadas se pueden consultar en el detalle y el CSV. La copia JSON es necesaria para trasladar el registro personal a un navegador sin datos previos. La programación de GitHub actualiza el registro de mercado, sin enviar órdenes ni notificaciones al usuario.

### Simular fechas y valores

El estudio independiente de demoras evalúa las mismas listas históricas de Adaptativo y Tendencia en D+1 a D+15. En una señal de índice i se conservan los activos originales. Con demora d, la rentabilidad bruta de cada activo es cierre ajustado de i+d+14 dividido por apertura ajustada de i+d, menos uno. La cartera asigna pesos iguales al entrar. La ventana se desplaza completa, por lo que también cambia la venta. No hay compra al cierre de selección. La prueba general de Modelos y pruebas mantiene D+1.

La comparación diaria exige que i+29 esté dentro del periodo y que haya cotizaciones para todas las variantes. Se informa de las exclusiones por datos incompletos. Cada cesta usa el mismo presupuesto inicial por señal. Se comparan la rentabilidad neta media, las cestas positivas y la diferencia de rentabilidad emparejada frente a D+1. El porcentaje de compras más baratas cuenta las señales en las que la media de ratios de precios ajustados de apertura frente a D+1 quedó por debajo de uno. Las diferencias entre rendimientos incluyen también el desplazamiento de la venta.

Las señales diarias se solapan. Con al menos 120 señales se muestra un intervalo aproximado de la diferencia media con estimación de Newey-West, 29 retardos, pesos de Bartlett y multiplicador 1,96. No hay corrección por búsqueda entre demoras ni garantía de estabilidad. Las filas anuales agrupan por fecha de señal dentro de la muestra seleccionada.

Las gráficas siguen el capital. Cada simulación usa una cuenta con decisiones cada 15 sesiones. Las 15 fechas de inicio se prueban por separado. La siguiente lista puede fijarse antes de vencer la inversión anterior. Se reinvierte el efectivo de las ventas en la misma apertura y se mantienen las posiciones coincidentes sin reajustar sus pesos. Todas las variantes acaban en la misma fecha, con valoración neta de liquidación de las posiciones abiertas. El gráfico incluye la referencia D+1, SPY y, si hay gastos, la curva bruta. Se expresa en base 100 y el cursor muestra dólares. Las señales históricas proceden de reconstrucciones, con sesgo de supervivencia. Estas simulaciones difieren del registro prospectivo de cestas confirmadas.

Para probar los calendarios, importes y rotaciones desde la raíz, después de generar una edición con plan, ejecuta `node saints/test_plan.cjs` y `node saints/test_editor.cjs`.

### Selector experimental entre Adaptativo y Tendencia

[Modelos y pruebas](https://perez849.github.io/vpscanner/#Modelo) muestra un experimento separado. El selector solo lee la edición, sin modificar las cestas, el registro, el calendario ni el modelo del usuario. La lectura se fecha con la última sesión completa que figura en el simulador.

En cada señal clasifica SPY según su cierre frente a la media de 200 sesiones y la volatilidad de 20 frente a 252 sesiones. Usa la desviación estándar muestral de los rendimientos diarios. Compara los dos modelos en bloques anteriores de 15 sesiones con ese perfil inicial. Los bloques se anclan al primer cierre del histórico de 2018, no se solapan y deben haber empezado en las últimas 1260 sesiones y vencido antes de la señal. Se requieren 12 ejemplos como mínimo, al menos un 60 % de victorias y una diferencia media favorable. Sin preferencia se conserva la estrategia anterior.

La prueba comienza en 2024 con cada uno de los dos modelos de partida. Descuenta 0,20 % de coste completo por posición y rota solo al vencer cada bloque. La tabla usa D+1 como entrada y cuenta además en cuántos de los 15 calendarios se superó a las dos estrategias fijas. Los inicios se solapan y sus fechas finales pueden diferir. El diseño se hizo después de ver el histórico, con sesgo de supervivencia y sin validación prospectiva.

Para comprobar que el selector solo utiliza información anterior y que los 15 calendarios fijos reproducen el informe, ejecuta `node saints/test_regime.cjs` desde la raíz.

## Planes al 100 % y primera apertura

[Mi plan](https://perez849.github.io/vpscanner/#Plan) compara Selector, Consenso, Tendencia 10 y dos versiones defensivas. Adaptativo y Tendencia mantienen sus opciones personalizables. La entrada se hace de una vez con el 100 % del saldo, gastos incluidos. Cada 15 sesiones hay una nueva decisión. La comprobación de estabilidad simula los 15 calendarios posibles. La primera apertura tras el cierre de decisión es D+1. Cada pareja se elige de nuevo y puede repetir ambos valores, uno o ninguno. La compra es la sesión 1. Con D+1, todos los modelos revisan la cartera al cierre 15 y operan únicamente los cambios en la siguiente apertura. Con otras demoras, cada lista se fija 15 sesiones después de la anterior y los cambios se ejecutan en la apertura elegida.

- Consenso suma los puntos de los rankings de hace nueve sesiones. Cada puesto recibe uno menos el índice de base cero dividido por la longitud. Se prefiere un grupo diferente para el segundo valor.
- Selector conserva la regla de selección original para aislar el efecto de la ejecución. Elige retrocesos cuando superan al consenso en las últimas 126 cestas de referencia vencidas antes de la decisión. Esas referencias mantienen su demora de tres sesiones y limitan cada diferencia bruta a ±12 puntos. La entrada personal se simula en D+1.
- Tendencia 10 conserva los dos líderes de hace nueve sesiones. Con una sesión hasta la entrada transcurren diez desde el ranking de origen.
- Las versiones defensivas dejan en efectivo toda la cuenta durante el ciclo si SPY no supera su media de 200 sesiones.
- Al leer una configuración antigua con varias entradas, se recalcula la simulación desde la fecha de señal guardada con una entrada única. Los cinco modelos de pareja utilizan D+1. Adaptativo y Tendencia conservan la demora elegida. Abrir la web no sobrescribe la configuración guardada. En Mi historial se puede descargar la copia anterior. Las operaciones archivadas y las listas confirmadas se conservan. Los resultados recalculados son simulaciones.

[Experimental](https://perez849.github.io/vpscanner/#Experimental) separa las pruebas de exposición y refugios. La prueba dinámica asigna 25 puntos por cada condición al cierre de decisión de SPY. Se comprueba si está por encima de las medias de 50 y 200 sesiones, si ha subido en 63 sesiones y si la volatilidad anualizada de las últimas 21 sesiones es inferior al 25 %. El resto queda sin remunerar. Se compara con 100 %, 75 % y el filtro de 200 sesiones. Es una hipótesis exploratoria sin efecto sobre la suscripción.

La segunda prueba sustituye parte de la liquidez defensiva por GLD, IEF, TLT o DBC. Exige retornos positivos a 63 y 126 sesiones, ordenados por su media dividida por la volatilidad anualizada de 63 sesiones con mínimo del 1 %. Se simula la compra del refugio al cierre de D+1 y la salida con la cesta, descontando las dos comisiones. Se admiten fracciones y se excluyen impuestos, divisas y deslizamiento adicional. El universo actual tiene sesgo de supervivencia. Los resultados históricos no predicen la rentabilidad futura.

## Renovación de las siete estrategias

Desde la raíz, ejecutar `node saints/selector-study.cjs`. Se puede indicar como argumentos el JSON, la fecha inicial y el capital en USD. El script usa las mismas listas y precios publicados. Si falta algún precio del calendario se omite su estimación y se muestra el número de inicios válidos.

Los siete modelos conservan coincidencias en Mi plan, Hoy, Modelos y Seguimiento. El primer ciclo divide el capital entre los valores seleccionados y las renovaciones dejan intacta la cantidad de cada valor que se repite, incluso si cambia de puesto. Si no llega a tiempo una señal se conserva la posición hasta la siguiente revisión. Una señal defensiva de liquidez sí cierra las posiciones en la apertura programada. En planes antiguos al 75 %, la primera entrada y las sustituciones completas reservan un cuarto del saldo. Los cambios parciales conservan esa reserva. El archivo de señales públicas conserva como referencia cada cesta de 15 sesiones por separado. Experimental mantiene el cierre 15 para comparar exposiciones con la misma ejecución.

La comparación ensaya ventas al cierre de las sesiones 15, 20, 25, 30 y 40. Para conservar un título repetido hay que conocer el nuevo cierre. Por eso se comparan también dos variantes que operan a la apertura siguiente a la sesión 15. Una liquida y vuelve a equiponderar todo. La otra mantiene las unidades de las coincidencias y distribuye el saldo de las ventas entre los nombres nuevos. Las ponderaciones pueden desviarse del 50 %. Ambas variantes asumen reinversión simultánea del producto de las ventas. El cierre final liquida todas las posiciones para comparar a la misma fecha.

Se publica la mediana de la rentabilidad anual compuesta y de la caída máxima sobre todas las fechas de inicio de cada ciclo. Las ventanas anuales rodantes se solapan y se reinician con el mismo capital. Las bandas de remuestreo por bloques comparan las medianas de los calendarios, conservan los días comunes a todas las estrategias y mantienen fijas las señales históricas. Son una medida de sensibilidad al histórico disponible. No eliminan el sesgo de supervivencia, la búsqueda entre varias reglas ni el riesgo de ejecución.


Las primeras cotizaciones de apertura disponibles para cada revisión se guardan en `ledger.rotation`, con EUR/USD y la relación entre las aperturas ajustadas del instrumento. Al vender, se resta la comisión de entrada original y la de salida. Los movimientos Mantener no pagan comisiones ni realizan beneficios. El registro CSV tiene una fila por movimiento y conserva la fecha de entrada de cada posición. Si falta un precio o el cambio, la ejecución espera la publicación. Al reiniciar el calendario se guarda el historial y se termina el ciclo anterior al cierre de su revisión. Una renovación ordinaria opera solamente los cambios. No se envían órdenes al intermediario.
