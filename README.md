# 🎱 Pronósticos Chances

**👉 Abrir la app: https://cristhianporras30-ship-it.github.io/pronosticos-chances/**

App web para registrar los resultados de los sorteos (Nicaragua y Costa Rica, o los que agreguen) y ver los números más probables según la **jaladera** de cada número. Hecha solo por diversión.

## Cómo funciona el pronóstico

- Los sorteos del **mismo país** forman una cadena ordenada por hora.
- Para pronosticar un sorteo se usan **los sorteos anteriores del mismo día** con su jaladera.
  Ejemplo: Costa Rica 7:30 PM usa el 12:55 PM y el 4:30 PM.
- El **primer sorteo del día** (p. ej. Nicaragua 11:00 AM) usa **los del día anterior**.
- Se juntan todas las jaladeras: los números que aparecen en varias listas suben de puesto (×2, ×3…).
  Empates: gana el que está más arriba en su lista.
- Cuando se registra el resultado, la app marca si el número estaba en la lista (✓ Acierto).

## Uso diario

1. Abre el enlace, pestaña **Hoy**.
2. Toca el sorteo que acaba de jugar, escribe el número y **Guardar**. La app salta al siguiente sorteo y muestra su pronóstico.
3. La primera vez que se guarda algo se crea el **PIN del grupo**; luego se pide a quien registre datos (se puede recordar en cada equipo).

Todos ven lo mismo y en vivo: los datos están en Supabase.

## Carga automática de resultados

Cada 10 minutos (de 11 AM a 11 PM, hora de CR/NI) el servidor busca los resultados y los guarda solos, con el autor `Auto · <fuente>`:

| País | Fuentes |
|---|---|
| Costa Rica · Nuevos Tiempos | JPS (oficial) y loteriaypiramides.com |
| Nicaragua · Loto Diaria | loteriaypiramides.com y yelu.com.ni |

- Si dos fuentes coinciden se guarda al momento; con una sola fuente espera 20 min después del sorteo.
- Si las fuentes no coinciden **no guarda nada** y lo avisa en **Ajustes → Carga automática**.
- **Nunca reemplaza** un resultado que alguien registró a mano; si no coincide con la página, solo lo avisa.
- En Ajustes se ve la última revisión y hay un botón **Buscar ahora**. La app también pide una revisión si un sorteo ya pasó hace 15 min y no tiene número.
- Funciona solo para los sorteos cuyo país se llame `Nicaragua` o `Costa Rica`. Otros sorteos se registran a mano.

Piezas: Edge Function `supabase/functions/sync-resultados` (lectores en `parsers.js`), tabla `sync_log` y un job de `pg_cron` (ver final de `supabase/schema.sql`).
Si alguna página cambia su diseño, la revisión dejará de encontrar números (se verá en Ajustes) y basta con ajustar su lector en `parsers.js`.

## 🎁 Gordo Navideño

Pestaña **Gordo**: predicción estadística del premio mayor del Gordo Navideño de la JPS (este año: domingo 20 de diciembre, 7:30 p. m.).

- **Datos:** 66 premios mayores desde 1960 (frecuencia de cada número 00–99) y el número y la serie por año cuando hay al menos dos fuentes que coinciden (tablas `gordo_historico` y `gordo_frecuencia`).
- **Modelo:** bayesiano (Dirichlet con prior uniforme): `(1 + premios) / (100 + 66)`, combinado con la terminación y la decena. El número con mayor probabilidad es el *pick del estadístico*; la serie toma el dígito más frecuente por posición.
- **Pruebas:** chi-cuadrado de terminaciones y decenas y comparación con Poisson. Resultado: el sorteo se comporta como azar puro (cada número tiene 1 en 100; con serie, 1 en 100 000). La app lo dice claramente.
- **Quiniela del grupo:** 6 combinaciones (el pick + 5 sorteadas con el modelo, siempre las mismas en el año).
- **La IA opina:** la Edge Function `supabase/functions/gordo-ia` manda las estadísticas a una IA gratuita ([Pollinations](https://pollinations.ai), sin llave) y guarda su número, serie y razonamiento en `gordo_ia`. Máximo una opinión nueva cada 10 min para todos.
  Opcional: con una llave gratis de Google AI Studio se puede usar Gemini primero: Supabase → Edge Functions → Secrets → `GEMINI_API_KEY`.
- El cálculo está en `js/gordo.js` (la función usa una copia: `supabase/functions/gordo-ia/gordo.js`; si cambias uno, copia el otro).
- **Cada año:** después del sorteo, agregar el resultado en `gordo_historico`, sumar 1 en `gordo_frecuencia` y cambiar `GORDO_2026` en `js/gordo.js` (ver final de `supabase/schema.sql`).

## Importar la lista de jaladeras (Excel)

Pestaña **Jaladeras → Importar Excel** (.xlsx, .xls o .csv). Se detecta el formato automáticamente:

| Formato | Ejemplo |
|---|---|
| Por filas (recomendado) | `43 · 12 · 34 · 56 · …` (número en la 1ª columna, su lista a la derecha) |
| Lista en una celda | `43 · 12-34-56-78` |
| Por columnas | Encabezados `00..99` y la lista hacia abajo |

Antes de importar se muestra una vista previa. Importar **reemplaza** la lista completa. Cada jaladera también se puede editar a mano tocando su tarjeta.

## Estructura

```
index.html          Página
css/styles.css      Estilos
js/app.js           Pantallas e interacción
js/logic.js         Lógica del pronóstico (sin dependencias)
js/gordo.js         Estadística y predicción del Gordo Navideño (sin dependencias)
js/store.js         Datos: Supabase o modo local
js/excel.js         Lector de Excel
js/config.js        URL y llave pública de Supabase
supabase/schema.sql Esquema de la base de datos (tablas, RLS, funciones con PIN y cron)
supabase/functions/ Edge Functions: carga automática (sync-resultados) e IA del Gordo (gordo-ia)
```

Sin build: son archivos estáticos. Las librerías (supabase-js, SheetJS, canvas-confetti) se cargan desde CDN.

## Probar en tu PC

```
python -m http.server 5173
```

y abre http://localhost:5173. Con `?local` al final de la URL funciona sin Supabase (datos solo en ese navegador).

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
