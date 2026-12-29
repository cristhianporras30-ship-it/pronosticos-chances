# 🎱 Pronósticos Chances

**👉 Abrir la app: https://cristhianporras30-ship-it.github.io/pronosticos-chances/**

App web para registrar los resultados de los sorteos (Nicaragua y Costa Rica, o los que agreguen) y ver los números más probables según la **jaladera** de cada número. Hecha solo por diversión.

## Cómo funciona el pronóstico

- **Todos los sorteos del día forman una sola cadena por hora, mezclando países:**
  Nica 11:00 AM → CR 12:55 PM → Nica 3:00 PM → CR 4:30 PM → CR 7:30 PM → Nica 9:00 PM.
- Para pronosticar un sorteo se usan **todos los sorteos anteriores del mismo día** con su jaladera.
  Ejemplo: Costa Rica 4:30 PM usa Nica 11:00 AM, CR 12:55 PM y Nica 3:00 PM.
- El **primer sorteo del día** (Nicaragua 11:00 AM) usa **todos los del día anterior**.
- Se juntan todas las jaladeras en una **jaladera unida**, ordenada de más a menos probable.
- **El más probable** sale de un modelo estadístico que aprende de los resultados del grupo (solo con sorteos anteriores al día que se pronostica):
  - mide cuántas veces salió un número según su situación en las jaladeras (en 1, 2 o 3+ listas; en el primer, medio o último tercio de la lista) y según cuántas veces salió en ese país en los últimos 30 días;
  - compara contra lo que daría el azar (1 de 100) y calcula un **efecto** (×1,30 = sale 30% más);
  - un efecto solo se usa si los datos lo confirman (prueba de heterogeneidad, p < 0,05) y se encoge hacia ×1 según la cantidad de datos (empírico-bayesiano, DerSimonian–Laird);
  - la probabilidad de cada número es proporcional al producto de sus efectos. Si no hay ventaja medible, desempata: más listas y más arriba.
- La tabla completa de efectos está en **Estadísticas → Lo que dicen los datos del grupo**.
- Cuando se registra el resultado, la app marca si el número estaba en la lista (✓ Acierto).

## Varias jaladeras

- Se pueden tener varias jaladeras (hasta 12) y cambiar de una a otra con el interruptor **Jaladera en uso** (Hoy, Otros, Historial, Estadísticas y Jaladeras). La elección se guarda en cada equipo; no se la cambia a los demás.
- Al cambiar se recalcula todo con los sorteos anteriores: pronóstico, aciertos, historial y modelo.
- **Estadísticas → ¿Cuál jaladera conviene más?** compara todas con los mismos sorteos: aciertos, efectividad y lo que daría el azar con esa cantidad de números. "Va mejor" es la que más supera al azar; solo se da por segura si la prueba pareada da p < 0,05 (con corrección si hay 3 o más).
- **Hoy → Este sorteo con cada jaladera** muestra el número de cada una y los que coinciden en todas.
- En **Jaladeras** se agregan (pegando la tabla, a mano o con Excel), se les cambia el **alias** y se eliminan. Pide el PIN.
- **Alias:** es el campo `nombre` (hasta 30 letras, sin repetir). Las actuales son **Quirós** (1) y **Viejito** (2). Al agregar una es opcional: si queda vacío se llama "Jaladera N".
- Datos: tabla `jaladera_listas` (una fila por jaladera, `datos` = `{"00": ["55","05"], …}`). La tabla vieja `jaladeras` queda solo como respaldo.

## Uso diario

1. Abre el enlace, pestaña **Hoy**.
2. Toca el sorteo que acaba de jugar, escribe el número y **Guardar**. La app salta al siguiente sorteo y muestra su pronóstico.
3. La primera vez que se guarda algo se crea el **PIN del grupo**; luego se pide a quien registre datos (se puede recordar en cada equipo).

4. **Compartir pronóstico** y **Compartir resultados** (en Hoy y en Otros) abren WhatsApp con el mensaje escrito; quien comparte escoge el chat y lo envía. Se puede elegir una jaladera o todas, incluir la lista completa y copiar el texto. Los textos se arman en `js/compartir.js`.

5. Si un sorteo ya jugó y su resultado no llegó, sale el aviso **Faltan N resultados**: con **Registrar** se escriben varios de una vez, con enlaces a las páginas donde verlos. Si alguno se registró mientras tanto, no se cambia. **No se jugó** quita el aviso solo en ese equipo.

Todos ven lo mismo y en vivo: los datos están en Supabase.

## Carga automática de resultados

Cada 5 minutos (de 11 AM a 11 PM, hora de CR/NI) el servidor busca los resultados y los guarda solos, con el autor `Auto · <fuente>`:

| País | Fuentes |
|---|---|
| Costa Rica · Nuevos Tiempos | API oficial de la JPS, tiemposhoy.com, lotteryfool.com y loteriaypiramides.com |
| Nicaragua · Loto Diaria | lotteryfool.com, tiemposhoy.com y loteriaypiramides.com |

- Si dos fuentes coinciden, o si responde la API oficial de la JPS, se guarda al momento; con otra fuente sola espera 20 min después del sorteo.
- **28 dic 2026:** los de Costa Rica y Nicaragua tardaban porque la página web de la JPS y yelu.com.ni rechazan al servidor (403) y Lotería y Pirámides dejó de publicar a tiempo. Por eso se cambió a la API de la JPS y se agregaron las otras páginas.
- **Días sin sorteo** (`js/calendario.js`, comprobado con los sorteos de 2023 a 2026): la JPS no juega el 1 de enero, de Jueves a Domingo Santo ni el 25 de diciembre, y el 24 y el 31 de diciembre no hay sorteo de la noche. Esos no se buscan ni se avisan como pendientes. Una suspensión especial (como la de elecciones) se agrega en `SUELTOS`. Hay copias iguales en `sync-resultados` y `sync-monazos`.
- Si las fuentes no coinciden **no guarda nada** y lo avisa en **Ajustes → Carga automática**.
- **Nunca reemplaza** un resultado que alguien registró a mano; si no coincide con la página, solo lo avisa.
- En Ajustes se ve la última revisión y hay un botón **Buscar ahora**. La app también pide una revisión si un sorteo ya pasó hace 15 min y no tiene número.
- Funciona solo para los sorteos cuyo país se llame `Nicaragua` o `Costa Rica`. Otros sorteos se registran a mano.

Piezas: Edge Function `supabase/functions/sync-resultados` (lectores en `parsers.js`), tabla `sync_log` y un job de `pg_cron` (ver final de `supabase/schema.sql`).
Si alguna página cambia su diseño, la revisión dejará de encontrar números (se verá en Ajustes) y basta con ajustar su lector en `parsers.js`.

## 🎁 Gordo Navideño

> **Pestaña desactivada desde el 23 dic 2026** (el sorteo ya pasó). Los datos y el código siguen; para volver a mostrarla, ver `GORDO_ACTIVO` en `js/app.js`.

Pestaña **Gordo**: predicción estadística del premio mayor del Gordo Navideño de la JPS (este año: domingo 20 de diciembre, 7:30 p. m.).

- **Datos:** 66 premios mayores desde 1960 (frecuencia de cada número 00–99) y el número y la serie por año cuando hay al menos dos fuentes que coinciden (tablas `gordo_historico` y `gordo_frecuencia`).
- **Modelo:** bayes empírico Dirichlet–multinomial (el mismo del Lotto). La concentración α se estima con los datos, así que ellos deciden cuánto pesa la historia; se combina número, terminación y decena. Con los 66 sorteos la historia pesa 0 % (varianza/media = 0,96, como el azar puro) y todos los números quedan en 1 %. El *pick del estadístico* es el de mayor probabilidad y, si empatan, el que más veces ha ganado; la serie toma el dígito más frecuente por posición.
- **Pruebas:** chi-cuadrado de terminaciones y decenas y comparación con Poisson. Resultado: el sorteo se comporta como azar puro (cada número tiene 1 en 100; con serie, 1 en 100 000). La app lo dice claramente.
- **Quiniela del grupo:** 6 combinaciones (el pick + 5 sorteadas con el modelo, siempre las mismas en el año).
- **La IA opina:** la Edge Function `supabase/functions/gordo-ia` manda las estadísticas a una IA gratuita ([Pollinations](https://pollinations.ai), sin llave) y guarda su número, serie y razonamiento en `gordo_ia`. Máximo una opinión nueva cada 10 min para todos.
  Opcional: con una llave gratis de Google AI Studio se puede usar Gemini primero: Supabase → Edge Functions → Secrets → `GEMINI_API_KEY`.
- El cálculo está en `js/gordo.js` (la función usa una copia: `supabase/functions/gordo-ia/gordo.js`; si cambias uno, copia el otro).
- **Cada año:** después del sorteo, agregar el resultado en `gordo_historico`, sumar 1 en `gordo_frecuencia` y cambiar `GORDO_2026` en `js/gordo.js` (ver final de `supabase/schema.sql`).

## 🌎 Honduras y El Salvador

Pestaña **Otros**: La Diaria de Loto **Honduras** (11 AM, 3 PM y 9 PM) y **El Salvador** (11 AM, 6 PM desde el 24 de agosto de 2026, y 9 PM). Va aparte de la cadena principal (CR/Nica): cada país forma su propia cadena.

- **Pronóstico:** igual que en Hoy, con la misma jaladera y el mismo modelo estadístico, entrenado solo con los resultados de ese país. El primer sorteo del día usa los del día anterior; los demás, los anteriores del mismo día.
- **Estadísticas:** los que más salen (con la línea del azar), mapa 00–99, calientes y fríos (sorteos sin salir), los más repetidos por horario, terminaciones y decenas con prueba chi-cuadrado, y la tabla del modelo. Periodo de 30 días, 90 días o todo.
- **Resultados:** tabla por día; tocar un número abre su pronóstico. Se pueden corregir o registrar a mano con el PIN.
- **Historial:** todo 2026 cargado y comparado entre fuentes (Honduras: DataLoto, Resultados Loterías, magayo y Bolita Sabia; El Salvador: API oficial de loto.sv, DataLoto SV, Resultados Loterías y magayo). Donde no coincidían se usó el dato que confirmaba una tercera fuente. La API oficial de El Salvador devuelve `null` cuando sale el **00**, igual que un sorteo sin publicar: la carga automática lo toma como 00 cuando ya se publicó un sorteo posterior y pasaron 12 horas, porque a veces publican tarde. El 1 de febrero a las 11 AM y el 28 de agosto a las 6 PM son 00 deducidos así: ninguna otra página los tenía. El 16 de diciembre a las 6 PM la oficial dice 73 y magayo 45: se usó la oficial.
- **Carga automática:** Edge Function `supabase/functions/sync-region` cada 5 min (job `sync-region` de pg_cron). Fuentes que responden desde Supabase: El Salvador → API oficial + magayo; Honduras → DataLoto + Bolita Sabia + magayo (loto.hn y otras bloquean a los servidores). Misma regla: 2 fuentes que coinciden se guardan al momento, con una sola se espera 20 min, y nunca reemplaza un resultado guardado.
- **En Hoy:** los resultados de Honduras y El Salvador salen debajo de la cadena del día **solo como información** (`renderInformativos`); no entran en los pronósticos de Nicaragua, Costa Rica ni Papa.
- **Tablas:** `region_resultados` (país `HN`/`SV`, hora, fecha, número) y `region_sync_log`. Escritura manual con las funciones `guardar_resultado_region` y `borrar_resultado_region` (piden el PIN).

## 🥔 Papa Caliente (Costa Rica)

Sale en la cadena de **Hoy**; sus estadísticas y resultados están en la pestaña **Otros**. **No es un juego de la JPS.**

- **Solo recibe (`soloRecibe`):** se pronostica con las jaladeras de los sorteos anteriores del día (Nicaragua, Costa Rica y la misma Papa), pero sus resultados **no cuentan** para los pronósticos, aciertos ni estadísticas de los demás.
- **Horarios:** 11:30 AM y 4 PM todos los días, menos el 1 de enero y el 25 de diciembre. El de las 10 PM (viernes y sábado) se quitó el 28 dic 2026 a pedido del grupo: sus resultados viejos siguen en la base, pero la app no los muestra ni los cuenta.
- **Fuentes:** loteriascostarica.com y resultadosloterias.net (no hay página oficial).
- **Historial 2026:** los resultados se compararon entre las dos páginas. Donde no coinciden (13 ene, 21 y 22 abr y 7 ago) se dejó en blanco; el 23 dic 11:30 AM fue 49, confirmado por el grupo.
- **Carga automática:** `sync-region`, código `PC`. Las dos páginas casi siempre rechazan al servidor (HTTP 403); si falta un resultado, la app muestra los enlaces para registrarlo a mano.

## 🎟️ Lotto (Costa Rica)

Pestaña **Lotto**: el Lotto de la JPS (5 números del 00 al 40, con Revancha), que se juega lunes, miércoles y sábado a las 7:30 p. m.

- **Sugerencias:** 3 secuencias para cada sorteo nuevo. Se congelan en el servidor antes del sorteo (todos ven las mismas) y luego se comparan con el resultado.
- **Modelo:** bayesiano Dirichlet–multinomial con todas las bolas de Lotto y Revancha. Los propios datos deciden cuánto pesa la historia; hoy es 0 % porque ninguna bola muestra ventaja, y lo honesto es tratarlas igual. Sobre eso, se filtran combinaciones con la forma de un sorteo real (suma, pares, bajos, seguidos, decenas). También se descartan las que juega mucha gente (fechas, patrones, progresiones), para no compartir el premio si pegan. Las 3 no repiten números, así cubren 15 de las 41 bolas.
- **Honestidad:** cualquier jugada tiene 1 en 749 398 de pegar los 5 y 10,4 % de tener premio. La simulación de 2026 (447 jugadas) da lo mismo que el azar, y la app lo muestra.
- **¿Cuánto vale la jugada?:** lo que devuelve en promedio cada ₡100 según el acumulado (`valorJugada` en `js/lotto.js`). Usa los precios de `PRECIO` (₡600 Lotto, ₡400 más Revancha), tomados de páginas externas y sin confirmar con la JPS. No descuenta impuestos ni premio compartido.
- **Estadísticas:** por tómbola (Lotto, Revancha o ambas) y periodo (30 sorteos, 2026, 2025–2026).
  - Frecuencias con la línea del azar, mapa 00–40, calientes y fríos.
  - Pruebas chi-cuadrado con corrección de Bonferroni: frecuencia, suma (distribución exacta), pares, bajos y decenas.
  - Persistencia entre mitades.
  - Parejas, con prueba fuera de muestra: el 03-15 salió 10 veces en 2026 pero solo 1 en 2025, así que fue casualidad.
  - Seguidos y repetidos.
- **Revisar:** elegir 5 números y ver cómo le habría ido contra los sorteos de 2025–2026, contra el último sorteo, y si tiene forma de sorteo real o de jugada popular.
- **Resultados:** todos los sorteos, con la mejor de las 3 sugerencias y la marca de cuando alguien pegó los 5. Se pueden registrar a mano con el PIN.
- **Fuentes:** API oficial de la JPS (`integration.jps.go.cr/api/App/lotto/...`) y Lotería y Pirámides. El historial 2025–2026 (304 sorteos) coincide entre las dos en los 10 números y su orden.
- **Carga automática:** Edge Function `supabase/functions/sync-lotto` cada 10 min en la noche de cada sorteo (job `sync-lotto`). Si las 2 fuentes coinciden, guarda al momento; con una sola espera 20 min. Después congela las sugerencias del sorteo siguiente. `js/lotto.js` se copia igual en `supabase/functions/sync-lotto/lotto.js`; si cambias uno, copia el otro.
- **Tablas:** `lotto_resultados`, `lotto_sugerencias` y `lotto_sync_log`. Escritura manual con `guardar_resultado_lotto` y `borrar_resultado_lotto` (piden el PIN).

## 🐒 3 Monazos (Costa Rica)

Pestaña **Monazos**: 3 números del 0 al 9 de la JPS, todos los días a las 12:55, 4:30 y 7:30 p. m.

- **Modalidades y premios** (reglamento de la JPS, por cada colón apostado; de ₡100 a ₡50 000):

| Modalidad | Paga | Gana | Vuelve de cada ₡100 |
|---|---|---|---|
| Orden + 2 últimos | 500× en orden, 15× si solo pegan los 2 últimos | 1 en 100 | ₡63,5 |
| Orden | 650× | 1 en 1000 | ₡65 |
| Orden + desorden | 500× en orden, 25× en otro orden | 1 en 167 | ₡62,5 |
| Desorden | 100× en cualquier orden | 1 en 167 | ₡60 |

- **Jugadas:** 3 por modalidad para el siguiente sorteo, congeladas en el servidor en cuanto se publica el resultado anterior. Después se comparan con lo que salió.
- **Arma la tuya:** genera 6 números al azar para escoger uno, o se arma con flechas o escribiéndolo. Muestra costo, premios, probabilidad (1 sorteo, 1 día, 1 semana o 1 mes) y cómo le ha ido a ese número en 2026.
- **Algoritmo** (`comite` en `js/monazos.js`): 27 estrategias, más 2 por cada jaladera del grupo (hoy 31), compiten entre sí y contra el azar puro. En cada sorteo apuestan solo con lo anterior; la que acierta más gana peso. El *capital* dice cuánto habría multiplicado lo apostado en un juego justo, y solo si pasa de 20 se considera señal (por suerte ocurre menos de 1 vez en 20).
  - Con los 6726 sorteos desde 2019 el capital es 0,29 (máximo 1,10) y el azar tiene el 96 % del peso: **ninguna estrategia le gana al azar**. Tampoco dio nada ninguna de 61 pruebas de aleatoriedad.
  - En simulaciones detecta un juego cargado casi siempre (59 de 60) y se equivoca con azar puro en 3 de 160.
  - Prueba con todo 2026 (`MZ_PRUEBA` en `js/app.js`): 3192 jugadas por modalidad, con los mismos premios que el azar.
- **Estadísticas y Resultados:** desde enero de 2026, por horario y periodo. La base guarda todos los sorteos desde el primero (2 oct 2019).
- **Carga automática:** Edge Function `supabase/functions/sync-monazos` cada 5 min (job `sync-monazos`). La API oficial (`integration.jps.go.cr/api/App/tresmonazos/...`) se guarda al momento y corrige lo registrado a mano; LotteryFool es el respaldo, con 20 min de espera. Si faltan sorteos viejos los recupera sola. Los sorteos #125, #202 y #1645 no existen.
- `js/monazos.js` y `js/calendario.js` se copian iguales en `supabase/functions/sync-monazos/`; si cambias uno, copia el otro.
- **Tablas:** `monazos_resultados`, `monazos_sugerencias` y `monazos_sync_log`. Escritura manual con `guardar_resultado_monazos` y `borrar_resultado_monazos` (piden el PIN).

## Importar la lista de jaladeras (Excel)

Pestaña **Jaladeras → Importar Excel** (.xlsx, .xls o .csv). Se detecta el formato automáticamente:

| Formato | Ejemplo |
|---|---|
| Por filas (recomendado) | `43 · 12 · 34 · 56 · …` (número en la 1ª columna, su lista a la derecha) |
| Lista en una celda | `43 · 12-34-56-78` |
| Por columnas | Encabezados `00..99` y la lista hacia abajo |

Si el archivo tiene **varias hojas** con jaladeras (por ejemplo una por sorteo o por país), se **juntan en una sola lista por número**: primero los números que se repiten en más hojas y luego por su posición. Solo se juntan hojas con 50 o más números.

Antes de importar se muestra una vista previa y se elige si se guarda como **jaladera nueva** o si **reemplaza** una que ya existe. También se puede editar a mano tocando la tarjeta de cada número.

## Estructura

```
index.html          Página
css/styles.css      Estilos
js/app.js           Pantallas e interacción
js/logic.js         Lógica del pronóstico (sin dependencias)
js/gordo.js         Estadística y predicción del Gordo Navideño (sin dependencias)
js/lotto.js         Estadística, sugerencias y pruebas del Lotto (sin dependencias)
js/monazos.js       Reglas, algoritmo y estadística de 3 Monazos (sin dependencias)
js/calendario.js    Días sin sorteo de la JPS
js/compartir.js     Mensajes para compartir por WhatsApp
js/store.js         Datos: Supabase o modo local
js/excel.js         Lector de Excel
js/config.js        URL y llave pública de Supabase
tests/              Pruebas automáticas (y una copia fija del historial de 2026)
supabase/schema.sql Esquema de la base de datos (tablas, RLS, funciones con PIN y cron)
supabase/functions/ Edge Functions: carga automática (sync-resultados, sync-region, sync-lotto y sync-monazos) e IA del Gordo (gordo-ia)
```

Sin build: son archivos estáticos. Al publicar cambios, sube la versión `?v=` de los `import` y de `index.html` (todos iguales) para que nadie quede con archivos viejos en caché. Las librerías (supabase-js, SheetJS, canvas-confetti) se cargan desde CDN.

## Probar en tu PC

```
python -m http.server 5173
```

y abre http://localhost:5173. Con `?local` al final de la URL funciona sin Supabase (datos solo en ese navegador).

## Pruebas automáticas

Con Node 22 o más nuevo, sin instalar nada:

```
npm test
```

Comprueban, con una copia fija del historial de 2026, que los aciertos y pronósticos ya calculados no cambien; que Papa Caliente, Honduras y El Salvador no influyan donde no deben; las reglas de la cadena; los lectores de páginas; el calendario de la JPS; el Lotto; los premios y el algoritmo de 3 Monazos; los mensajes de WhatsApp, y descuidos al publicar (versiones `?v=`, copias del servidor y horarios). **Correrlas antes de publicar.**

Si una regla se cambia a propósito, `npm run test:actualizar` muestra qué aciertos y pronósticos cambian y los guarda como los nuevos esperados.

## Publicar en GitHub Pages

1. Sube esta carpeta a un repositorio de GitHub.
2. En el repositorio: **Settings → Pages → Source: Deploy from a branch → `main` / root → Save**.
3. En 1–2 minutos queda en `https://<tu-usuario>.github.io/<repositorio>/`.

## Seguridad

- La llave de `js/config.js` es la **publishable key** de Supabase: es pública por diseño.
- La base solo permite **leer** desde la web. Escribir pasa por funciones que validan el PIN (guardado con hash bcrypt).
- **Bloqueo por intentos fallidos:** 8 PIN incorrectos seguidos desde un mismo equipo lo bloquean 15 min; 60 fallos en 24 h entre todos bloquean a todos hasta que pase el plazo. Así no se puede adivinar el PIN probando combinaciones. Se usa la IP real que da Cloudflare (`cf-connecting-ip`), que no se puede falsificar.
- Para desbloquear antes de tiempo: en Supabase → SQL Editor ejecuta `delete from privado.pin_fallos;`
- Recomendado: un PIN de 6 o más caracteres y verificación en dos pasos (2FA) en GitHub y Supabase.
- Si olvidan el PIN: en Supabase → SQL Editor ejecuta `delete from public.ajustes;` y el siguiente que guarde algo crea uno nuevo.
