# Ideas por coyuntura · protocolo del analista

La parte principal de **The Many Saints of Wall St** no es un cribador ni una regla de precio. Es un analista que, tres veces al día (9:00, 14:00 y 21:30, hora española, de lunes a viernes), lee lo que ha pasado en el mundo y razona **quién gana y quién pierde** con ello. Lo publica en la pestaña **Ideas** de la web.

## Lo que cambió el 15 de diciembre de 2026 (después de un mes de ediciones)

El balance de las primeras cuatro ideas compradas fue malo: una gana y tres pierden frente al S&P 500. La que gana sale de la regla más fuerte del entrenamiento (pánico con miedo alto, 57 casos). Las que pierden salen de lecciones con poca evidencia (la norma contra los chips, 19 casos; la entrada en el índice, 10) o de un estudio hecho después de ver la operación (las petroleras). Y el diario no explicaba por qué subían sectores enteros, como defensa o biotecnología. De ahí cuatro reglas:

1. **Listón de evidencia.** Cada lección de `data/ideas_playbook.json` lleva `fuerza`: `fuerte` (30 casos o más, t de 2 o más y se cumple en las dos mitades) o `débil`. **Solo una lección fuerte puede dar una idea de compra** («abierta» o «en vigilancia» con disparador). Un caso que solo encaja con una lección débil va a «Temas de fondo» o a descartes, con la cifra y la palabra «débil». Las fuertes que dan compra son `panico`, `miedo`, `europa`, `ventana`, `estructural` (solo el día siguiente al hecho) y `rival`. Esta regla manda sobre la 6b: tratar igual a todos los sectores, sí, pero con el listón alto para todos.
2. **Temas de fondo** (`temas` en `data/ideas.json`, de tres a seis). Son los motores que mueven sectores enteros durante meses: una guerra, un ciclo de tipos, una ola de compras, un rearme. Cada tema lleva:
   - `titulo` y `desde` (cuándo empezó);
   - `que_pasa`: qué ocurre y por qué, en cinco a ocho frases, con hechos y cifras, sin jerga;
   - `ganan` y `pierden`: sectores y valores concretos;
   - `en_precio`: cuánto se han movido ya;
   - `evidencia`: qué dice el entrenamiento de comprar ese motor, con cifra y fuerza;
   - `idea`: qué hecho concreto sí sería una idea y cuándo;
   - `vigilar`: fechas y hechos que lo cambiarían;
   - `actualizado`.
   Se revisan en cada edición y se cambian cuando hay algo nuevo. Una pista del barrido sobre un sector en racha («tendencia») se atiende diciendo a qué tema pertenece. Si es nueva, se abre el tema.
3. **Explicar antes que juzgar.** El `pulso` dice qué ha pasado **y por qué**, en tres a cinco frases: la causa, el efecto en el mercado y lo que viene. Los hechos (`hechos`) explican la cadena: quién gana, quién pierde y cuánto se ha movido. «No es idea (lección X)» no basta: se dice en palabras qué enseña la lección.
4. **Balance a la vista.** La web enseña arriba del marcador el balance de las ideas compradas frente al S&P 500. Los lunes se revisa la `autocritica` de `data/ideas.json`: qué ha fallado, por qué y qué se cambia.
5. **Todo integrado, todos los sectores.** Se siguen **todos** los sectores: 21 de EE. UU. (la tecnología, los chips y el software incluidos) y los 22 europeos de `vp.europa.SECTOR`. `python -m vp.ideas barrido` los recorre todos y añade a cada pista su tema de fondo; `python -m vp.ideas` (o `python -m vp.ideas mapa`) escribe `data/ideas_mapa.json`, cada sector frente a su índice a 1, 5, 20 y 60 sesiones, y la web lo enseña en «Mapa · Todos los sectores» y dentro de cada tema. Reglas:
   - Cada tema lleva `sectores`, una lista de claves «región:sector» (p. ej. «Europa:defensa», «EE. UU.:chips»). **Ningún sector puede quedarse sin tema** (lo comprueba el test, y el barrido avisa con «SECTOR SIN TEMA»). Si un sector se mueve y ningún tema lo explica, se amplía un tema o se crea uno nuevo con hechos buscados en prensa, nunca inventados. Si no se encuentra la causa, se dice («no hemos encontrado una noticia concreta»).
   - Toda idea viva, todo descarte nuevo y todo hecho de la sesión llevan `temas` (lista de ids; un hecho general del mercado puede llevar la lista vacía). La web enlaza cada uno con su tema, y cada tema enseña sus ideas vivas, sus hechos de hoy y sus últimos descartes.
   - En cada edición se miran los números de los sectores de cada tema (`ideas_mapa.json`) y se actualiza el texto del tema si los hechos han cambiado.

## Qué hace cada sesión

1. **Leer el estado**: `data/ideas.json` (ideas vivas, con su disparador y su invalidación) y `data/ideas_playbook.json` (lecciones del entrenamiento).
1b. **Alertas**: ejecutar `python -m vp.ideas alertas`. Mide las condiciones del día (miedo, caída del S&P 500, rachas, tipos, petróleo, grano, oro y las acciones que se mueven un 10 % o más: las 300 grandes de EE. UU. que usa el entrenamiento (`data/ideas_grandes.json`, con sus competidoras de la misma subindustria) más la lista del escaneo; y en Europa, el Euro Stoxx 50, el Ibex 35 y 234 valores europeos (las grandes de la zona euro, el Ibex y la ampliación de `vp/europa.py`, con sus competidoras del mismo sector) que se mueven un 10 %) y dice qué lecciones se activan. Para cada caída o salto del 10 % mide solas a sus competidoras en la misma sesión, así que «rival» (suben ≥ 2 %) y «contagio» (caen ≥ 1 %) ya no dependen de acordarse de mirarlo. Con el miedo alto, lista además las grandes hundidas un 20 % frente al mercado en un mes (lección «miedo») y, en un pánico, propone el fondo de sector no tecnológico más castigado del mes (lección «panico»). En Europa, con el miedo alto, lista las europeas hundidas un 20 % frente al Euro Stoxx 50 en un mes (lección «europa»: +4,2 %); allí el vehículo del pánico es el índice, porque el sector más castigado no rebota más que el resto, y el trasvase a las competidoras no se sostiene. Cada movimiento del petróleo, el trigo, el maíz o el oro se contrasta con su fondo cotizado (USO, WEAT, CORN, GLD): si el fondo apenas se mueve, es un cambio de contrato del futuro continuo de Yahoo y no se atiende. También avisa de las **ventanas abiertas**: un pánico con miedo alto de las últimas dos semanas o una grande castigada con miedo alto en la última semana, que aún se compran (lección «ventana»). **Si Wall Street está en plena sesión (la edición de las 21:30), usa el precio del momento**: la barra de hoy entra aunque no haya cerrado y las caídas o saltos del 10 % se miran ahora mismo, no en el escaneo de la madrugada. La primera línea dice con qué precios se ha medido. Se puede forzar con `alertas vivo` o `alertas cierre`. El miedo previo (VIX) siempre es el del cierre anterior a la sesión que se mide. **Cada alerta se atiende en la edición**: con una idea, un descarte o una línea en `sesion.cambios`. Las alertas no sustituyen al razonamiento; evitan que se olvide una lección.
1c. **Barrido fuera de la tecnología**: ejecutar `python -m vp.ideas barrido`. Recorre los sectores que no son tecnología (en EE. UU., con su fondo y sus grandes valores; en Europa, con los 234 valores de `vp/europa.py`, sin la tecnología) y da las pistas más fuertes frente al índice: un sector castigado en el día o en cinco sesiones (¿hay una norma, un arancel, un dato?), un sector que sube con fuerza (¿hecho estructural u «obvio»?), un valor que cae o sube mucho más que su sector (¿problema propio, rival, contagio?) y los hundidos en veinte sesiones. Cada pista lleva la cifra del entrenamiento que la juzga y cambia con el miedo: un sector que ya sube un 8 % en un mes no sigue (−0,7 %; tampoco con 3, 6 o 12 meses de subida, lección `tendencia`: se explica en su tema de fondo), y un sector o una grande hundidos en un mes solo se recuperan con el VIX en 28 o más. Las pistas europeas llevan cifras europeas: allí un sector hundido en un mes no rebota ni con miedo alto, y un valor hundido sí (+4,2 %). **Son pistas, no ideas**: cada una de las primeras se busca en prensa y se atiende en la edición (idea, descarte o una línea en `sesion.cambios` diciendo que no hay hecho detrás). Sirve para que las ideas no salgan solo del titular del día: la mayoría de las lecciones que mejor aguantan («estructural», «norma», «rival», «ataque», «miedo») valen para cualquier sector.
2. **Hechos**: buscar qué ha pasado desde la última sesión (geopolítica, materias primas, bancos centrales, resultados, escándalos, regulación, catástrofes). Solo cuenta lo confirmado por más de una fuente; un rumor se apunta como rumor.
3. **Revisar las ideas vivas**: ¿ha saltado el disparador? → `abierta`, con `entrada` = fecha de hoy. ¿Ha ocurrido la invalidación o se ha cumplido el horizonte? → `cerrada`, con `salida`. Si no, una nota de seguimiento solo cuando haya algo nuevo que decir.
4. **Barrido amplio antes de elegir**: mirar como mínimo estos frentes, no solo el titular del día: geopolítica · materias primas · tipos y bancos centrales · resultados y guías de la última semana · fusiones y compras · regulación, sentencias y política · aranceles · accidentes, averías y catástrofes · salud y farmacia · tecnología · consumo · **Europa y España** (Euro Stoxx 50, Ibex 35, BCE, Bruselas, Gobierno español). La idea tiene que salir de un hecho reciente, y **cuánto de reciente depende de la lección** (lección «ventana», medido comprando 5 y 10 sesiones después del hecho): el hecho consumado (`estructural`), el split y la entrada en el índice, solo en las **dos primeras sesiones** (después pierden la mitad de la ventaja); la grande castigada con miedo alto, hasta **una semana** después; el pánico con miedo alto y la norma, hasta **dos semanas**. Fuera de su ventana, un tema que ya tuvo su momento no se propone ni se lista como descarte «porque llegamos tarde»: simplemente no está. Y dentro de ella, «ya pasó hace unos días» no es motivo de descarte. Los ejemplos que el usuario pone para explicarse (petróleo y aerolíneas, Nvidia y su competencia) son eso, ejemplos, y no temas a seguir.
5. **Ideas nuevas**: para cada hecho, primer efecto (el obvio) y segundo efecto (el que tarda). Mirar cuánto se ha movido ya cada valor. Pasar el filtro de las lecciones (abajo). **Máximo 2 ideas nuevas por sesión; lo normal es ninguna.** No se rellena por rellenar.
5b. **El vehículo más preciso, no el de siempre.** Para cada idea se elige el valor o el fondo que mejor recoge la lección, mirando todos los sectores: en un pánico con miedo alto, el fondo no tecnológico más castigado del mes ha dado más que el Nasdaq (+10,9 % frente a +8,2 %); la grande castigada con miedo alto, más fuera de la tecnología (+19,7 %) que dentro (+15,8 %); y el trasvase («rival») solo se ha cumplido fuera de la tecnología. Si ya hay una idea abierta con un vehículo, la siguiente de la misma lección usa otro distinto.
6. **Descartes**: las ideas que parecían buenas y no pasan el filtro se publican en `descartes` con la lección que las tumba. Los descartes se acumulan en el fichero (para medirlos), pero la web solo cuenta y enseña abiertos los del día; los anteriores van plegados.
6b. **El mismo hecho, el mismo trato, sea del sector que sea.** Antes de descartar, comprobar: si este caso fuera de chips o de una gran tecnológica, ¿qué habría hecho? Si una lección de veredicto «dar» o «esperar» encaja con sus propias condiciones (las de su cifra: tamaño de la caída, miedo, competidoras, norma que golpea a todo el sector…), el caso se convierte en idea (abierta o en vigilancia con su disparador), no en descarte. No vale descartar con razones que la lección no pone («son pocos casos», «casi todos son de otro sector») si esas mismas razones no frenaron una idea parecida en tecnología. Ejemplo del error: el 17-nov se dio la norma contra los chips como idea y el 19-nov se descartó la norma de Medicare contra las aseguradoras con la misma lección.
6c. **Cada descarte cita la lección que de verdad lo juzga.** Si ninguna lección del entrenamiento mide ese caso (por ejemplo, comprar mineras porque el oro *cae*: «obvio» habla de perseguir al beneficiario de una subida), se dice «sin estudio» en `leccion` y se explica, en vez de forzar una lección que no aplica.
6d. **Lo que no es motivo de descarte.** (1) *No encontrar el motivo de una caída*: la cifra de la grande castigada con miedo alto no filtra por motivo; solo la excluye un problema propio grave y confirmado (escándalo, fraude, investigación, quiebra, unos resultados que hunden el negocio). Si el motivo no aparece, cuenta como sin problema propio. (2) *Tener ya una idea parecida*: si el caso pasa el filtro, se da, con la convicción un punto más baja y el riesgo compartido escrito en `en_contra`; así se mide. Ejemplos del error: CrowdStrike (23-nov, «no he encontrado el motivo») y Nvidia, Broadcom y Micron (20-nov, «sería la tercera apuesta por lo mismo»).
7. **Publicar**: reescribir `sesion` (`titular`: una frase corta de periódico sobre lo más importante del día, con la parte clave entre asteriscos; pulso de 2–4 frases y 3–6 hechos), añadir una línea a `sesiones`, ejecutar `python -m vp.ideas` (precios y marcador), `python tests/test_vp.py ideas` y subir los cambios.

## Lo que lleva cada edición además de las ideas

- **`sesion.hoy`**: la respuesta a «¿qué hago hoy?» en una frase. `accion` es `nada`, `vigilar`, `comprar` o `vender`; `texto` dice qué y cuándo («comprar Indra y Leidos al cierre»). Sale en una caja arriba del todo, así que tiene que poder leerse sola.
- **`sesion.cambios`**: de dos a cinco frases con lo que ha cambiado desde la edición anterior (un disparador que salta, un hecho nuevo, una idea que se rompe, un descarte nuevo). Si no ha cambiado nada, una sola frase que lo diga.
- **`nuevo: true`** en cada hecho, descarte, idea o nota que no estaba en la edición anterior, y se quita en la siguiente. La web lo resalta; nada se pliega ni se esconde.
- **`caduca`** (fecha) en toda idea en vigilancia: el día a partir del cual, si el disparador no ha saltado, la idea se cierra con `motivo_cierre: "no saltó"`. Se elige al darla, según el hecho (una votación, unos resultados, un plazo anunciado), y como norma no más de cuatro semanas. `python -m vp.ideas` avisa de las vencidas.
- **`motivo_cierre`** al cerrar una idea: `no saltó`, `se rompió` (ocurrió la invalidación), `horizonte cumplido` o el hecho concreto.
- **`en_contra`** en cada idea: el mejor argumento para no hacerla, escrito con el mismo cuidado que la tesis y sin rebajarlo. Si el argumento en contra convence más que la tesis, la idea no se da.
- **Hemeroteca**: `python -m vp.ideas` guarda cada edición entera en `data/ediciones/`. No se edita a mano.

## Las tres ediciones

| Edición | Para qué sirve |
|---|---|
| **9:00** | Qué ha pasado desde el cierre de ayer (Asia, apertura europea, noticias de la noche). |
| **14:00** | Preapertura de Wall Street: resultados y datos publicados antes de abrir. |
| **21:30** | Media hora antes del cierre: qué ha pasado **durante la sesión** y qué habría que comprar al cierre para adelantarse a la apertura de mañana. Es la edición en la que una idea puede pasar a «abierta» con entrada al cierre de hoy. |

## Cómo aprende

1. **Cada idea lleva su `tipo`**, que es el `id` de una lección de `data/ideas_playbook.json`: `estructural`, `decision`, `susto`, `panico`, `miedo`, `europa`, `norma`, `ataque`, `demanda`, `rival`, `contagio`, `segundo`, `caido`, `obvio`, `tendencia`, `opa`, `fusion_rota`, `aranceles`, `bruselas`, `recompra`, `empresa`, `impulso_corto`, `bajista`, `agricola`. Se admiten también las variantes con nombre propio en la web (`jefe`, `farmaco`, `activista`, `huelga`, `split`, `indice`, `victima`, `canario`), que se miden con su lección (`empresa`, `impulso_corto`, `norma` u `opa`). **Cada descarte lleva también `tipo` y `valores`** (los tickers que se habrían comprado). Sin eso no se puede medir si descartar fue acertado. Los descartes solo de valores europeos se miden frente al Euro Stoxx 50; el resto, frente al SPY.
2. `python -m vp.ideas` apunta cada idea dada y cada descarte en `data/ideas_casos.json` y, cuando pasan 5, 20 y 60 sesiones, mide lo que hicieron sus valores frente al SPY (o frente al Euro Stoxx 50, si todos son europeos), igual que el entrenamiento (compra en la apertura siguiente). Los casos no se borran nunca.
3. **Cada lunes, en la edición de las 9:00**, se lee el resumen de `ideas_casos.json`. Si un tipo de idea que se viene dando no funciona, o uno que se viene descartando acaba subiendo, se reescribe la lección correspondiente en `data/ideas_playbook.json` (veredicto, texto y cifra) y se dice en la nota de la sesión.
4. **La primera edición de cada mes** se vuelve a ejecutar `python -m vp.ideas_train` (y después `python -m vp.ideas grandes`, que rehace la lista de grandes y competidoras de las alertas), que incorpora las sesiones nuevas del mercado a los ensayos, y se añaden a `CASES` (en `vp/ideas_train.py`) los hechos con nombre propio del mes que hayan sido importantes, con su fecha (el primer día en que el mercado pudo reaccionar), sus valores y su letra de tipo. Los casos con valores europeos se miden solos frente a las grandes europeas. Después se revisan las lecciones con las cifras nuevas: si una cifra citada en una lección (o en la tabla de abajo) ha cambiado, se corrige en los dos sitios.
5. **La convicción también se mide.** `data/ideas_casos.json` guarda la convicción de cada idea dada y si llegó a comprarse, y la sección `calibracion` agrupa las compradas por convicción con su resultado a 20 y 60 sesiones (sale en la pestaña Entrenamiento, en «Casos propios»). En la revisión mensual: si las de convicción 3 no rinden más que las de 2, la convicción está mal puesta; se dice en la nota de la sesión y se corrige el criterio de abajo («La convicción…»).

## Cómo pasar las ediciones a otro chat

Todo lo que hace falta para seguir está en este repositorio: el protocolo (este fichero), las ideas vivas, las lecciones, los casos propios y la hemeroteca. Ningún chat guarda nada que no esté aquí, así que cambiar de chat no pierde nada.

Para pasar el relevo, en un chat nuevo abierto sobre este repositorio basta con escribir: **«Hazte cargo de las ediciones de Many Saints»**. El chat nuevo tiene que:

1. Leer este fichero entero y `data/ideas.json`.
2. Trabajar en su propia rama (`claude/…`). El flujo `ideas-sync` publica en `main` los datos de ideas que suba cualquier rama `claude/…`, así que no hay que tocar nada más.
3. Crear tres tareas programadas que se ejecuten en ese mismo chat, de lunes a viernes, a las 8:39, 13:34 y 21:09 de `Europe/Madrid`, con estos textos:
   - «Edición de la MAÑANA de The Many Saints of Wall St. Sigue el protocolo de IDEAS.md del repositorio vpscanner, en tu rama, después de traer lo último de main. Termina con un resumen breve en español.»
   - «Edición de PREAPERTURA de The Many Saints of Wall St. …» (igual)
   - «Edición de CIERRE de The Many Saints of Wall St. …» (igual; además dice si hay algo que comprar al cierre)
4. Borrar las tres tareas antiguas (las que se llamen «Many Saints …» y pertenezcan al chat anterior), para que no haya dos chats escribiendo a la vez.
5. Hacer una edición de prueba y comprobar que aparece en la web.

Antes de cada edición, el chat que la hace trae lo último: `git fetch origin main && git merge origin/main`.

## Quién hace la lectura

Las lecturas las hace el modelo de IA que esté sirviendo la conversación en ese momento. Este protocolo está escrito para que cualquier modelo capaz lo siga igual: mismos pasos, mismo filtro, misma ficha. Si la lectura no puede hacerse con el rigor que pide (sin acceso a noticias o a precios, o sin poder contrastar los hechos), **no se inventa nada**: se deja la edición anterior y se añade una línea a `sesiones` diciendo que esa edición no se pudo hacer y por qué.

## El filtro: qué ideas se dan y cuáles no

Sale de simular cada tipo de idea sobre hechos pasados desde 2000, en EE. UU. y en Europa (`python -m vp.ideas_train`; cifras en la pestaña **Entrenamiento**):

| Tipo (`tipo`) | Veredicto | Por qué (cifras completas en la lección del mismo nombre) |
|---|---|---|
| Hecho consumado que cambia el mundo: guerra, paz, pandemia, vacuna, vuelco electoral, fármaco que funciona (`estructural`) | **Sí** | 30 casos: +5,1 % sobre el S&P 500 en 20 sesiones comprando al día siguiente y +6,8 % en 60; sube el 60 %. |
| Decisión anunciada: banco central, ley firmada, plan de empresa (`decision`) | **No** | 40 casos: −2,7 % en 20 sesiones; solo sube el 32 %. Se compra antes y se vende cuando llega. (En Europa, las decisiones sí han dado: 12 casos, +6,6 % en 60 sesiones, sobre todo rescates de los bancos centrales y gasto en defensa; lección `europa`.) |
| Susto o anuncio de un día: huracán, atentado, ataque, estímulo prometido (`susto`) | **No** | 65 casos: −0,7 % en 20 sesiones; sube el 45 %. El beneficiario pierde (−2,5 % a 60 sesiones); el castigado apenas gana (+3,4 %). |
| Pánico general (`panico`) | **Solo con el miedo alto** | Con el VIX previo ≥ 28, tras un día de −2 % o una racha de tres días que sume −3 %: +10,7 % y +8,0 % en 60 sesiones. Sin ese miedo, nada: cualquier día de −2 % da +2,3 %, igual que un tramo cualquiera (+2,6 %) desde 2000. Da igual comprar al cierre que en la apertura siguiente. Rebotan casi todos los sectores cíclicos (comercio +10,6 %, constructoras +9,6 %, biotecnología grande +7,7 %, industria +5,2 %, sobre lo normal), y el fondo no tecnológico más castigado del mes, +10,9 %; los refugios (básicos, eléctricas), apenas. |
| El miedo alto como multiplicador (`miedo`) | **Con condiciones** | Ver «Antes de descartar, cruzar con el miedo», abajo. |
| Europa y España (`europa`) | **Sí, solo el pánico con miedo alto** | Euro Stoxx 50 o Ibex 35 tras un −2 % con el VIX previo ≥ 28: +5,6 % y +5,1 % en 60 sesiones sobre lo normal, en las dos mitades del periodo; también tras un −2 % de Wall Street, comprando en la apertura europea. La grande europea que se hunde un 10 % con miedo alto, como en EE. UU. (+18,0 %, sin problema propio). Los hechos consumados también (Ucrania → defensa europea), y la racha de tres días con miedo alto. En calma, los sustos, el gigante caído, lo evidente (petróleo, gas, euro), las competidoras y el contagio: nada, como en EE. UU. El contagio desde Wall Street no se compra (chips de EE. UU. hundidos → ASML e Infineon, −6,6 % en 60 sesiones), ni se repite al día siguiente en Europa lo que hace un sector en Wall Street. Con 234 valores: la europea hundida un 20 % en un mes con miedo alto, +4,2 % en las dos mitades; tras un pánico, el sector más castigado no rebota más (el vehículo es el índice); fuera de las grandes, la caída del 10 % con miedo alto solo funcionó hasta 2013. Son unas 12–16 crisis distintas. |
| Sector castigado por una norma o sanción, comprando el castigo (`norma`) | **Con condiciones** | 19 casos (14 fuera de la tecnología: bancos, tarjetas, aseguradoras, petroleras, cárceles privadas, tabaco): +8,0 % en 60 sesiones (t 2,3). Funciona si el negocio sigue siendo rentable con la norma; falla si la norma acelera un declive (tabaco, las tres veces). Tiene que ser una norma o sanción concreta: un sector que cae ≥ 3 % en un día sin más, en calma, no se recupera (571 casos: −0,1 %). Se puede comprar hasta dos semanas después. |
| Grande que se hunde un 10 % sin miedo alto (`caido`) | **No** | Cerca de máximos, 581 casos: −1,6 % en 20 sesiones; 54 caídas famosas: −6,0 %. Lejos de máximos tampoco (−1,2 % en 60 sesiones en calma), ni cayendo sola (0,0 %, 1.491 casos), ni con todo su subsector (−5,5 %). Con el VIX en 28 o más, manda «miedo». |
| Competencia del que tropieza (`rival`) | **Solo si suben ese día** | Si las competidoras suben ≥ 2 % el mismo día del tropiezo (113 casos): +2,7 % en 20 sesiones (t 2,1) y +6,9 % a 90, donde más se distingue del azar. Sin eso, nada. Es una lección de fuera de la tecnología: tropiezo de una no tecnológica, +6,2 % a 60 (64 casos, en las dos mitades); de una tecnológica, −0,1 %. |
| Ataque informático que obliga a gastar en protección (`ataque`) | **Con condiciones** | 13 casos: +3,9 % en 20 sesiones (77 %) y +4,8 % en 60. Vale para ciberseguridad; las averías físicas (FAA en 2023, la helada de Texas → generadores en 2021) no funcionaron: el primer día ya lo recogió todo. |
| Demanda antimonopolio contra un gigante, comprando al gigante (`demanda`) | **Con condiciones** | 9 casos: +3,7 % a 20 sesiones, +8,1 % a 60, pero sin Coinbase (+44 %) se queda en +3,6 %. Pista con muy pocos casos. |
| Víctimas de la novedad de otro, comprando el castigo (`victima`, se mide con `norma`) | **Con condiciones** | 12 casos: +3,4 % en 60 sesiones, sube el 58 % a 20. |
| Noticias de la propia empresa (`empresa`): nuevo consejero delegado (`jefe`), fármaco aprobado (`farmaco`), entra un activista (`activista`), huelga o bloqueo (`huelga`), unos resultados | **No** | Suben el primer día y lo devuelven: cambio de jefe, 15 casos, −7,2 % en 60 sesiones; fármaco aprobado, 6 casos, −5,3 % en 20. |
| Anuncio de split (`split`) o de entrada en el S&P 500 (`indice`), los dos con la lección `impulso_corto` | **Con condiciones** | Empuje de unas semanas (split: +3,2 % en 20 sesiones, sube el 67 %), que se diluye a tres meses. El día en que entra de verdad en el índice, ya tarde: −0,9 % en 5 sesiones. |
| Informe de un fondo bajista, comprando el castigo (`bajista`) | **Con condiciones** | Sin patrón: unas veces tenía razón y otras no. Solo tras una respuesta seria (auditor, regulador, cuentas a tiempo). |
| Café, cacao, azúcar, ganado (`agricola`) | **No** | Nada que se distinga del azar; el cacao caro sigue castigando al chocolate después. |
| Tras una gran compra, las siguientes candidatas (`opa`) · arrastradas por el aviso de otra (`canario`, se mide con `opa`) | **No** | 16 y 11 casos: las candidatas, +1,1 % a 60 sesiones; las arrastradas, −7,9 %. |
| Fusión u OPA que se rompe, comprando a la que iba a ser comprada (`fusion_rota`) | **No** | 6 casos: −13,3 % el día de la ruptura y −2,0 % en las 20 sesiones siguientes. Unas veces valía más sola y otras el comprador sabía algo. |
| Aranceles anunciados, comprando a los castigados (`aranceles`) | **No** | 5 casos: +1,8 % en 20 sesiones, casi todo por la pausa del «Día de la Liberación»; en Europa, 3 casos, −5,0 %. Depende de una pausa o un acuerdo que nadie sabe el día del anuncio. Si llegan en pleno pánico, manda `panico`. |
| Multa o norma de Bruselas contra un gigante (`bruselas`) | **No** | 9 casos: +0,3 % el día de la multa. No hay castigo que comprar ni motivo para vender. |
| Gran recompra de acciones (`recompra`) | **No, sola** | 8 casos, casi todos junto a los resultados; la media la sostienen dos. Suma si acompaña a un hecho que ya es idea. |
| Beneficiario evidente de una materia prima o de los tipos (`obvio`) | **No** | Ni en un día ni en una semana: después del movimiento no queda nada. Tampoco en Europa (IAG tras un −4 % del petróleo: −0,3 %). |
| Segundo efecto (`segundo`) | **Con condiciones** | Solo en pares concretos: trigo → fertilizantes, tipos a la baja → constructoras. |
| El líder se dispara (`contagio`) | **Solo al revés y con miedo alto** | Las competidoras no suben por contagio. Si el mercado las castiga ese día (≥ 1 % abajo) lo recuperan, pero solo en plena tormenta: con el VIX en 25 o más, +8,9 % en 60 sesiones (127 casos); en calma, −1,7 % (92), y con nervios, −0,6 % (141). |
| Cuánto tarde se puede llegar (`ventana`) | **Sí, según la lección** | Pánico con miedo alto → Nasdaq comprando 10 sesiones después: +7,8 % en 60 (al día siguiente, +8,2 %), en las dos mitades. Grande castigada con miedo alto, 5 sesiones después: +16,5 % (a las 10, desde 2014 solo +3,0 %). Hecho consumado, 5 sesiones después: +2,4 % en 20 (al día siguiente, +5,5 %). Sector más castigado tras un pánico: +11,0 % con 10 sesiones de retraso, +8,0 % con 20 y +6,1 % con 30; el plazo es una norma prudente, no un corte. |

Antes de dar una idea de tipo `estructural`, comprobar que no es en realidad una `decision`: si el hecho es que alguien **decide o anuncia** algo que se veía venir (un banco central, un parlamento, una empresa), es `decision` y no se da. Si es algo que **ha ocurrido** y nadie descontaba, es `estructural`.

**Antes de descartar, cruzar con el miedo.** Al combinar lecciones (validando cada combinación por separado en 2000–2013 y en 2014–2026) sale un multiplicador común: el índice del miedo (VIX). Con el VIX en 28 o más:

- Pánico del mercado: comprar **semiconductores (SMH)** ha dado más que el Nasdaq entero (+10,4 % frente a +8,9 % en 60 sesiones).
- Una acción grande que cae un 10 % en un día de tormenta, **sin un problema propio** detrás: +18,6 % en 60 sesiones (fuera de la tecnología, +19,7 %). También la que se hunde despacio, un 20 % frente al mercado en un mes: +8,5 % (en calma, −2,0 %). En calma, lo contrario (−1,3 %). En Europa se repite: +18,0 % (87 casos), aunque después de 2014 solo hay 16; y la europea hundida un 20 % en un mes con miedo alto, +4,2 % (533 casos).
- Competidoras castigadas el día en que el líder se dispara: +8,9 %.
- El castigado de un susto: +4,8 % (16 casos).

Así que un descarte de tipo `caido`, `susto` (comprar al castigado) o `contagio` se revisa si ese día el VIX está en 28 o más. Si la caída es por un problema propio grave y confirmado (escándalo, fraude, investigación, unos resultados que hunden el negocio), sigue siendo «no» aunque haya tormenta; no encontrar el motivo no cuenta como problema propio (paso 6d).

El umbral de 28 está bien puesto (revisión de diciembre de 2026): con el VIX entre 25 y 28, la grande castigada da +2,6 % en 60 sesiones sin sostenerse en las dos mitades, y el pánico entre 24 y 28, +0,8 %. Pero la media de +18,6 % la ponen sobre todo las crisis de verdad: con el VIX entre 28 y 35, +8,4 %; con 35 o más, +26,3 %. La convicción lo refleja.

La pregunta que separa un cambio duradero de un susto: ¿el motivo puede desaparecer con el siguiente titular, o cambia lo que esas empresas ganarán durante varios trimestres?

La **convicción** (1–5) dice cuánto encaja la idea con un tipo de veredicto «sí» y cuánto queda sin recoger en el precio. Se mide (ver «Cómo aprende», punto 5).

## Cuándo salir

Sale de seguir día a día cada tipo de idea que funciona durante sus 60 sesiones (lección `salidas`, grupo «Salidas» de los ensayos):

- **Las ideas buenas caen por el camino antes de dar fruto.** Comprar el Nasdaq en un pánico con miedo alto ha caído de mediana un 4 % antes de subir (una de cada cinco veces, más de un 13 %); los semiconductores, un 5 % (más de un 16 %); la grande castigada en plena tormenta, un 18 %.
- **Un stop de precio las estropea:** con un stop al −10 %, el pánico con miedo alto pasa de +10,7 % a +7,4 %, y la grande castigada en plena tormenta, de +23,6 % a +7,1 %. Por eso **se sale por un hecho (la invalidación) o por el horizonte, no por el precio**.
- **El horizonte importa y depende del tipo** (grupo «Horizontes» de los ensayos, medido de 5 a 120 sesiones). No se recogen beneficios por un buen primer día.

  | Tipo | Horizonte | Por qué |
  |---|---|---|
  | `panico`, `miedo` (y la grande europea castigada con miedo) | **90 sesiones** (unos 4 meses) | Sobre lo normal, el Nasdaq pasa de +8,2 % a 60 sesiones a +11,4 % a 90, y es donde más se distingue del azar; la grande castigada, de +18,6 % a +21,1 %. |
  | `rival` (competidoras con trasvase) | **90 sesiones** | +3,6 % a 60 y +6,9 % a 90. |
  | `norma` | **60 sesiones** | Es donde se distingue del azar (+8,0 %, t 2,3, 19 casos); a 90 da +13,2 % (t 2,4). |
  | `europa`: Ibex 35 tras un pánico | **60 sesiones** | +4,7 % a 60; después devuelve algo. El Euro Stoxx 50 da lo más fiable la primera semana y sigue despacio hasta 90. |
  | `estructural` | **20 a 40 sesiones** | +6,1 % a 20 y +8,7 % a 40; a 60 ya no añade. |
  | `impulso_corto` (split, entrada en el índice) | **De 2 a 4 semanas** | El split da lo suyo en 10–20 sesiones y lo devuelve a 40. |
- **La señal de alarma es la caída en calma:** de las grandes castigadas que caen otro 10 % después de comprarlas, en calma solo acaba en positivo una de cada cuatro; en plena tormenta, la mitad.

Cada idea viva lleva en **`camino`** la caída que es normal esperar según su tipo (de la lección `salidas`), para que una caída de ese tamaño no se confunda con una idea rota.

## Ficha de una idea (`data/ideas.json`)

`id`, `fecha`, `estado` (`vigilancia` · `abierta` · `cerrada`), `conviccion`, `tipo` (uno de los de «Cómo aprende»), `caduca`, `en_contra`, `camino` (la caída normal por el camino y cuándo se sale), `indice` (solo si no es el SPY: `^STOXX50E` o `^IBEX` para las ideas europeas), `motivo_cierre`, `titulo`, `resumen`, `hecho`, `cadena` (pasos de la lógica), `valores` (`sym`, `nombre`, `papel`, `por_que`), `en_precio`, `disparador`, `invalidacion`, `no_hacer`, `horizonte`, `precedentes` (`caso`, `que_paso`), `ref` (precio de cada valor y de su índice el día que se dio), `entrada`, `salida`, `notas` (`fecha`, `texto`), `fuentes` (`t`, `u`).

Reglas del registro:

- Una idea **no se borra ni se retoca** aunque salga mal: solo cambia de estado y gana notas. (Excepciones: el 16-nov-2026 se retiraron a petición del usuario las dos ideas de arranque, que eran sus ejemplos y no temas del día; y el horizonte puede cambiar si el entrenamiento demuestra otro mejor, siempre con una nota que lo diga y sin tocar el marcador.)
- La invalidación es un **hecho**, no un stop de precio. No hay tope de ganancia.
- El marcador (`data/ideas_track.json`) compara cada idea con su índice (el SPY, o el Euro Stoxx 50 o el Ibex 35 si la ficha lleva `indice`): abierta, desde el cierre del día de entrada; en vigilancia, desde la referencia (solo orientativo).
- Cada descarte: `fecha`, `titulo`, `por_que`, `leccion`, `tipo` y `valores` (lista de tickers).
- No es asesoramiento personalizado: es un razonamiento público con su registro.
