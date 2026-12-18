# The Many Saints of Wall St.

[Portada](https://perez849.github.io/vpscanner/) · [Comparador](https://perez849.github.io/vpscanner/#Modelo) · [Ediciones](https://github.com/Perez849/vpscanner/actions/workflows/saints.yml)

[Morning](https://perez849.github.io/vpscanner/#Mercados) reúne crónicas propias generadas por reglas a partir de las cotizaciones de Yahoo Finance y los cálculos del radar. Se conservan las últimas nueve ediciones y se sustituye la anterior si se repite la misma franja en la fecha de Madrid. Los datos del mercado estadounidense se comparan solo entre observaciones de la misma sesión. En la edición previa a la apertura, las lecturas nuevas de Asia, futuros y divisas requieren la fecha de Madrid de la edición. No se asignan causas a noticias ni se utilizan estos textos para puntuar activos. El escáner previo sigue disponible en [su propia página](https://perez849.github.io/vpscanner/scanner.html). No hay conexión al bróker. Los favoritos se guardan en el navegador.

## Lectura diaria

Hoy muestra la lectura del mercado, la situación del plan y las listas de candidatos. Morning contiene la crónica, el mapa global y la rotación sectorial. Radar permite filtrar activos. Mi plan reúne el editor de estrategia, el calendario con importes y el simulador interactivo. El registro distingue las entradas personales simuladas del archivo general de Adaptativo. El panel de oportunidades distingue cinco candidatos del modelo adaptativo, cuatro líderes de tendencia, recuperaciones semanales y ETF por sector. El percentil 100 indica el primer puesto del panel correspondiente. Los precios pueden llegar con retraso y el volumen de la sesión parcial está incompleto.

Las fichas incluyen hasta 60 casos similares anteriores. Desde 2018 se toma un activo por cada bloque no solapado de 15 sesiones, siempre con resultado vencido antes del corte. Se ordenan por distancia cuadrática media en diez dimensiones normalizadas. Se emplean cinco puntuaciones, fuerza a seis meses, proximidad al máximo, volatilidad, beta y amplitud. No se usa el resultado futuro para buscar vecinos. Son referencias descriptivas que abarcan otros activos, sin calibración probabilística ni validación como señal independiente.

## Modelo adaptativo

- **Tendencia** ordena por la combinación de rendimientos de 60 y 20 sesiones, con pesos del 65 % y 35 %, dividida por la volatilidad diaria de 20 sesiones con suelo del 0,3 %. Como estrategia independiente mantiene cuatro activos.
- **Persistencia** pondera el avance ajustado a seis y doce meses excluyendo las últimas 10 y 21 sesiones, la eficiencia de la trayectoria y la distancia al máximo de seis meses.
- **Rotación** combina el impulso mediano del grupo, el retorno residual frente al mercado, la aceleración, el flujo de volumen, la compresión y el liderazgo dentro del grupo.
- **Retroceso** busca debilidad de uno y cinco días dentro de una tendencia alcista más larga.
- **Aprendizaje** estima el rango de retorno mediante Ridge y árboles de gradiente, y el signo del retorno neto con otro conjunto de árboles. Combina los dos percentiles al 60 % y 40 %. Los 26 predictores se construyen exclusivamente con datos disponibles en la sesión. Cada 63 sesiones se vuelve a entrenar con hasta 1.260 sesiones, muestreo cada cinco días y exclusión de cualquier operación que termine en o después de la fecha de reentrenamiento.

Las últimas cuatro estrategias simulan cinco posiciones cada una. Las ponderaciones adaptativas emplean las últimas 504 señales diarias vencidas de cada estrategia. A la media del exceso recortado al ±15 % se suma 0,025 veces la desviación de la frecuencia de beneficios sobre el 50 % y se descuenta un cuarto de las pérdidas medias contando ceros. Se divide por la desviación del exceso con suelo del 2,5 %, se multiplica por cinco y se acota a ±1,5. Los pesos finales combinan un 75 % de softmax de estas cifras y un 25 % de equiponderación. Los pesos se aplican a percentiles transversales. La selección toma los cinco primeros sin concentraciones máximas por sector. La portada señala la mayor correlación por pares de la cesta.

## Evaluación

Un bloque empieza en el cierre de la señal. La entrada de los activos se simula en la apertura siguiente y la salida al cierre de la sesión 15. Se descuentan 20 puntos básicos por ida y vuelta. Entre el cierre y la apertura siguiente se permanece en efectivo sin remuneración. SPY se mantiene de cierre a cierre sin costes. Universo reparte el mismo capital entre todos los activos elegibles con los costes de la selección. Los cierres del proveedor incorporan desdoblamientos. Para los valores y SPY se redondean los precios a cuatro decimales y se reinvierten las distribuciones declaradas por el proveedor al cierre de la fecha ex-dividendo. Así se evitan las revisiones pequeñas de la columna de cierre ajustado. No se computa el dividendo de la fecha de entrada si se compra en su apertura. Resultados en USD sin impuestos. Las caídas máximas se calculan sobre cierres diarios. Se comparan los 15 calendarios posibles desplazando la primera señal. Cada uno termina en el último bloque completo disponible. No son muestras independientes.

Se evaluaron las reglas fijadas en el [primer diseño](https://github.com/Perez849/vpscanner/commit/0bdfec1eb0de05b0f67d34c44dd875898bdfd603) sobre 2018–2023 sin utilizar el resultado de ese periodo para elegirlas. El tramo desde 2024 ya se había explorado en la primera versión. Ambos se evalúan cronológicamente con reentrenamiento móvil. El universo de empresas actuales tiene sesgo de supervivencia. Los ETF y sus componentes pueden duplicar exposiciones. Los precios históricos, el efecto de los desdoblamientos en el filtro de dos dólares, la composición actual y la disponibilidad del proveedor pueden introducir diferencias de selección. La prueba no acredita rentabilidad futura.

El [desglose original](original.json) permite reproducir las 196 posiciones de tendencia de la versión anterior. Los resultados iniciales usaban precios sin dividendos y SPY solo durante las ventanas operativas. No mezcles las dos metodologías. El registro prospectivo diario mide cada posición publicada y evita duplicar un ticker abierto. Su frecuencia de entrada diaria es diferente de la simulación por bloques.

## Operación

GitHub Actions programa tres ejecuciones a las 08:17, 16:17 y 23:17 de Madrid de lunes a viernes, con posibles retrasos. También admite ejecución manual. El sitio consulta las ediciones de Pages y la rama principal, elige la más reciente y revisa cambios cada cinco minutos cuando está visible. Una descarga incompleta puede impedir la edición. No se reemplaza una edición válida por un resultado fallido. Un aviso identifica datos con más de 12 horas de antigüedad.

Para reproducir el cálculo desde la raíz en un entorno de prueba con Python 3.12 y acceso a Internet, ejecuta los comandos siguientes. La ejecución actualiza la copia local de latest.json y ledger.json. Mantén el registro de producción separado de las pruebas.

```sh
python -m pip install numpy==2.3.5 pandas==2.2.3 scikit-learn==1.8.0
export PYTHONPATH=. OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
python saints/test_model.py
python saints/edition.py
python -m http.server 8000
```

### Variante escalonada

Se diseñó al observar la dispersión de los calendarios. Divide el capital inicial en 15 partes iguales. Cada día se invierte una fracción y se deja el resto en efectivo o invertido según su turno. Se reinvierte cada fracción al vencer sus 15 sesiones, incluyendo posibles repeticiones de activos. Se descuenta el coste completo al entrar. La cartera se valora a cierres diarios y las operaciones incompletas se marcan a mercado al terminar el mismo día que el calendario base. Los aciertos se miden sobre posiciones vencidas. Los tramos positivos se calculan sobre la cartera agregada cada 15 sesiones. Las dos medidas tienen denominadores distintos. Esta variante sigue siendo exploratoria. El seguimiento de cada señal única es un registro diferente.

### Mi Plan

[Plan de seguimiento](https://perez849.github.io/vpscanner/#Plan) compara Adaptativo (cinco activos) con Tendencia (cuatro), en dólares. El usuario puede elegir una cesta cada 15 sesiones, tres tramos separados por cinco sesiones o quince tramos diarios. Cada tramo reinvierte su propio saldo y empieza con la misma fracción del presupuesto. Los importes de ejemplo son editables. La configuración y la fecha se conservan en el almacenamiento local del navegador. La web no envía órdenes. Las fechas alternativas solo afectan a la simulación histórica. El día +3 desplaza la primera señal tres sesiones y genera una nueva secuencia de cestas. Nunca retrasa tres días la ejecución de la cesta del día 0.

La selección de cada tramo se fija con la primera edición confirmada del cierre y se toma en la apertura siguiente. Si falta la confirmación, el tramo permanece en efectivo hasta su turno siguiente. El registro conserva las cestas publicadas de ambas estrategias. Las filas activas indican el vencimiento teórico, sin presuponer que el usuario haya hecho operaciones. Se usan sesiones observadas de SPY y la [programación de NYSE](https://www.nyse.com/trade/hours-calendars) para los próximos vencimientos. Revisar la tabla de festivos y cierres anticipados de plan.js antes de octubre de 2028.

El coste individual fijo F y el tipo proporcional r por lado sustituyen la hipótesis estándar del modelo. Con capital C y k activos, se invierte (C − kF) / (1 + r). Cada cierre valora la venta descontando r sobre el valor actual y kF. La comisión se descuenta una sola vez. Las comparaciones mantienen la misma fecha final, incluyendo el valor de liquidación teórico de los tramos parciales. Si un tramo no cubre gastos, se avisa de saldo insuficiente. Se asumen fracciones de acciones, sin compensación de órdenes repetidas, impuestos ni variaciones de divisa.

La pestaña Calendario permite elegir una de las próximas 15 aperturas. Al activar el plan se fija la fecha de señal y el navegador selecciona las listas de ese modelo. Cambiar solo el modelo o los gastos y aplicar conserva el calendario, las posiciones en curso y sus condiciones originales. Cambiar el capital, el reparto o la apertura inicia un calendario nuevo con ese presupuesto una vez que haya vencido la última parte anterior. Finalizar borra el seguimiento local tras confirmación. La selección de fechas en el simulador histórico es independiente.

Cada cierre publicado almacena la lista original. El servidor calcula el rendimiento bruto de esa misma lista con las aperturas y cierres ajustados, sin reemplazar sus títulos por los de una reconstrucción posterior. El navegador aplica los costes personales y reinvierte el saldo de esa parte. Si falta la valoración se indica que el importe está pendiente. La fecha y las tarifas personales no se publican en GitHub.

En el simulador se puede elegir D+0 a D+14 para cualquier reparto o un cierre histórico concreto. Cuando la fecha cae en un día sin sesión se usa el siguiente cierre. En el reparto diario y en tercios ciertos desplazamientos comparten compras posteriores, pero el capital inicial espera en efectivo hasta el comienzo elegido. El periodo anual vuelve a comenzar con el capital inicial. El gráfico muestra la cartera neta, la bruta, el otro modelo y SPY en base 100, con saldos en dólares al desplazar el cursor. Las señales históricas proceden de reconstrucciones, con sesgo de supervivencia. Estas simulaciones difieren del registro prospectivo de cestas confirmadas.

Para probar los calendarios, importes y rotaciones desde la raíz, después de generar una edición con plan, ejecuta `node saints/test_plan.cjs` y `node saints/test_editor.cjs`.

### Selector experimental entre Adaptativo y Tendencia

[Modelos y pruebas](https://perez849.github.io/vpscanner/#Modelo) muestra un experimento separado. El selector solo lee la edición, sin modificar las cestas, el registro, el calendario ni el modelo del usuario. La lectura se fecha con la última sesión completa que figura en el simulador.

En cada señal clasifica SPY según su cierre frente a la media de 200 sesiones y la volatilidad de 20 frente a 252 sesiones. Usa la desviación estándar muestral de los rendimientos diarios. Compara los dos modelos en bloques anteriores de 15 sesiones con ese perfil inicial. Los bloques se anclan al primer cierre del histórico de 2018, no se solapan y deben haber empezado en las últimas 1260 sesiones y vencido antes de la señal. Se requieren 12 ejemplos como mínimo, al menos un 60 % de victorias y una diferencia media favorable. Sin preferencia se conserva la estrategia anterior.

La prueba comienza en 2024 con cada uno de los dos modelos de partida. Descuenta 0,20 % de coste completo por posición y rota solo al vencer cada bloque. La tabla muestra D+0 y cuenta además en cuántos de los 15 calendarios se superó a las dos estrategias fijas. Los inicios se solapan y sus fechas finales pueden diferir. El diseño se hizo después de ver el histórico, con sesgo de supervivencia y sin validación prospectiva.

Para comprobar que el selector solo utiliza información anterior y que los 15 calendarios fijos reproducen el informe, ejecuta `node saints/test_regime.cjs` desde la raíz.
