# FastTools — reglas fijas del proyecto

Panel personal de herramientas para desarrolladores (Next.js 16 + React 19 + Tailwind + Zustand + Firebase).
Estas reglas no se rompen al hacer cambios.

## 1. Datos del usuario: intocables
- Las **notas, colores, links, tareas (schedule) e imágenes/videos subidos** del usuario deben conservarse siempre.
- Nunca resetear, sobrescribir con valores por defecto ni borrar estos datos, ni en Firestore (`stores/{uid}`) ni en `localStorage` (`pagestorage`).
- Si cambia la forma de los datos (nuevos campos, renombres), hacer una migración que conserve lo existente.
- Al probar con la cuenta real: se pueden **activar/desactivar herramientas** (moverlas entre áreas), pero no editar ni borrar datos.

## 2. Diseño: gamer moderno (estilo esports)
- Estética oscura con acentos neón: títulos en mayúsculas fuertes con una barra inclinada delante (sin `//` ni otros adornos de terminal), tarjetas con barra de acento arriba/abajo y franjas diagonales en la esquina.
- Tipografías: Geist (`font-display`, interfaz) y Geist Mono (`font-mono`, inputs y datos). Modernas, no retro.
- Sistema de diseño en `src/app/globals.css` (clases `ft-card`, `ft-panel`, `ft-title`, `ft-tool`, `ft-drop`, `ft-logo`).
- Todo componente nuevo debe respetar el tema activo: usar `var(--ft-theme)` / `var(--ft-text)` (los publica `ThemeVars`), no colores fijos.
- Paleta ampliada (`src/lib/palette.js`, la publica `ThemeVars`): `--ft-accent-2` (acento secundario), `--ft-ink` (texto de lectura), `--ft-muted`, `--ft-tint`, `--ft-line` y estados `--ft-ok` / `--ft-warn` / `--ft-danger`. Se guardan `accent2Theme` e `inkTheme`; vacíos = automático (acento 2 = acento, lectura = legible derivado), así los temas antiguos se ven igual. En Tailwind: `text-ft-ink`, `text-ft-muted`, `text-ft-accent2`, `bg-ft-danger/15`, `border-ft-warn/60`… (admiten `/opacidad`). Texto largo (textareas, salidas, Markdown) en `ink`; títulos, botones y bordes en el acento; estados con `ft-ok`/`ft-warn`/`ft-danger` (no `text-red-400` fijos); detalles secundarios (favoritos, segunda serie, badges) en `accent2`. Botones principales con la clase `ft-grad` (degradado acento → acento 2; liso si el acento 2 es automático). «Tema desde el fondo» (`ThemePresets`) lee el fondo visible marcado con `data-ft-bg` (`src/lib/imagePalette.js`) y crea temas con `themesFromClusters`. **Tema adaptativo** (`adaptiveTheme` = `{ mode: off|change|live, style: fondo|intenso|invertido }`, se guarda en la cuenta): `useAdaptiveTheme` (montado en `LocalTable`/`UserTable`) aplica los colores del fondo con `applyLiveTheme` **sin guardarlos**; el tema elegido queda en `_themeBase` y es lo que se persiste (`persistedValue` en `src/store/liveTheme.js`, también en `partialize` y en las copias). Elegir un tema o color a mano lo desactiva (`manualTheme`). En vivo: pista de colores de hasta 16 fotogramas en caché (`localStorage` `ft-adaptive-v2`; pistas con colores inválidos se descartan), como mucho un cambio cada 2,5 s, mirando 0,6 s por delante del video. Cada cambio adaptativo es gradual en toda la interfaz: la paleta se mezcla en OKLab (`mixPalette`) a 12 pasos/s durante 1,2 s; si los pasos llegan tarde (equipo lento), pestaña oculta o `prefers-reduced-motion`, se aplica de golpe. Los cambios manuales de tema siguen siendo instantáneos. Barras, franjas, líneas y brillos (`ft-card`/`ft-panel`, `ft-tool`, `ft-section-label`, `ft-grad`) cambian de color con transición suave mediante `--ft-a1`/`--ft-a2` (`@property` sin herencia, `--ft-fade`): para animar un acento en CSS nuevo, usar esas copias locales, no animar `--ft-text` en la raíz.

## 2b. Rendimiento (fondos de video)
- Nada de `filter`, `backdrop-filter` ni animaciones infinitas sobre o junto al video de fondo.
- Animar solo `transform`/`opacity`; efectos costosos solo en hover.
- Nada de relojes/intervalos que re-rendericen componentes grandes: aislar en componentes pequeños (`useClock(intervalMs)`).
- Previews de video: `preload="metadata"`, sin autoplay.

## 3. Activar con clic, reordenar arrastrando
- Un **clic** en el botón de una herramienta la mueve del **header** (`headerArea`) a la **barra** (`toolbarArea`) y viceversa (activar / desactivar). En táctil: toque = activar, mantener pulsada una activa = arrastrar.
- En el header cada herramienta tiene un **hueco fijo** en 3 grupos (`TOOL_GROUPS` en `src/components/toolbars/HeaderTools.jsx`): izquierda del logo, derecha y abajo. Si está activa, su hueco queda como fantasma (clic = ocultar). La distribución se calcula al mostrar; no cambia el orden guardado de `headerArea`.
- El **arrastre** (dnd-kit) es solo para las herramientas **activas** y solo para reordenarlas dentro de la barra.
- Cada herramienta en `toolbarArea` se muestra como tarjeta. Esta mecánica se mantiene.
- El logo "FAST TOOLS" (`FastLogo`) tiene un efecto hover distinto según el tema; temas personalizados lo derivan del tono de `textTheme`.

## 4. Layout
- Tarjetas en **2 columnas en escritorio** (`md:` y superior) y **1 columna en móvil**.
- Una herramienta puede **ampliarse** (botón en su cabecera, solo escritorio): entra en **modo foco**, ocupa todo el ancho y alto disponibles y las demás activas se ocultan (siguen montadas). Se activa por herramienta en `EXPANDABLE` (`src/hooks/useExpandedTools.js`); la tarjeta recibe `expanded` y `onToggleExpand`. Es una preferencia del navegador (`localStorage` `ft-expanded`), no un dato de la cuenta. Si se desactiva estando ampliada, vuelve a abrirse en tamaño normal. El alto se ajusta al mostrar/ocultar el header (la tarjeta se busca por su id, no por ref, por `AnimatePresence` en `popLayout`).

## 5. Fondos de pantalla
- Se mantiene el soporte de fondo como **imagen** y como **video** (`backgroundType`), con fondo separado para escritorio y móvil.

## 6. Temas de color
- El usuario puede cambiar el color de tema (`theme`) y de texto (`textTheme`); toda la interfaz responde a ellos.

## 7. Idioma
- Toda la interfaz va **100% en español**: textos, botones, toasts, placeholders, tooltips, `aria-label`, diálogos y mensajes de error que ve el usuario (también los de `src/app/api`).
- Los nombres de herramientas salen de `TOOL_NAMES` en `src/lib/tools.js`.

## Notas técnicas
- Dos modos con la misma interfaz: visitante (`/`, `src/store/PageStore.js`, localStorage) y con cuenta (`/welcome`, `src/store/fireStore.js`, Firestore). Un cambio de funcionalidad debe aplicarse a ambos cuando corresponda.
- Campos nuevos que se guardan en la cuenta van en `PERSISTED_KEYS` (`src/store/defaults.js`), con valor por defecto en `createDefaultUserData` y validación en `src/lib/backup.js`. Herramientas nuevas: `migrateUserData` las agrega solas al header de usuarios antiguos.
- La herramienta PDF (Adobe PDF Services, `ADOBE_CLIENT_ID`/`ADOBE_CLIENT_SECRET`) es solo para cuentas: sus rutas exigen `requireUser` para proteger la cuota (~500 operaciones/mes).
- Sin Cloudinary: el almacenamiento es Cloudflare R2 (`src/lib/r2.js`; fondos, imágenes y temporales del PDF). El recortador de video procesa todo en el navegador (Mediabunny + WebCodecs, `src/components/videoTrimmer/engine.js`) y no sube nada.
- También en el navegador, sin cuota ni subidas: el organizador de PDF (pdf.js + pdf-lib), los lotes de imágenes y QR (ZIP con fflate) y el lector QR (BarcodeDetector o jsQR).
- Baúl: generador de contraseñas, UUID y tokens (`src/components/vault/PasswordGenerator.jsx`, lógica en `src/lib/vaultCrypto.js`), en la barra del baúl y al editar un acceso. No guarda nada por sí solo.
- "Voz a texto" (`src/components/voice/`): Whisper con transformers.js en un worker (WebGPU o WASM, modelo en caché del navegador) o Web Speech como modo rápido. Las pausas las detecta Silero VAD (`vad.worker.js`, distingue voz de música; respaldo por volumen) y mientras se habla se muestra texto provisional. El audio nunca se sube ni se guarda; las transcripciones se guardan como nota solo en un hueco vacío (las de reunión en la carpeta "Reuniones").
- La "Grabadora de pantalla" se unió al "Estudio de cámara": `retireRecorder` (`src/store/defaults.js`) cambia `recorder` por `studio` en ambos modos.
- **Web y escritorio van a la par**: una herramienta nueva en una de las dos apps se añade también en la otra siempre que sea posible (no lo es si necesita el sistema: procesos, puertos…).
- "Datos y JSON" (`datos`), "Limpiador de contactos" (`contacts`) y "Webhooks" (`webhooks`, solo con cuenta), "Temporizador" (`timer`) y "Velocidad de internet" (`speed`, mide contra speed.cloudflare.com desde el navegador y solo al pulsar) viven en `src/components/escritorio/`. Nacieron en `../fasttools-tauri`: los archivos con el aviso «Generado» se cambian allí y se traen con `node scripts/llevar-web.mjs`; aquí se editan `ui.jsx`, `puente.jsx`, `puenteCuenta.jsx` y las `*Tool.jsx`. Los datos abiertos pueden ser de clientes: solo en memoria, nunca en `localStorage` ni en la cuenta.
- Webhooks, servidor: `/api/hooks/{id}` es pública y guarda lo que llega; `/api/webhooks` exige `requireUser`. Lógica y límites en `src/lib/webhooks.js` (5 direcciones por cuenta, 50 envíos de 256 KB, 7 días). Se guarda en R2 bajo `webhooks/`, cifrado y con nombres derivados de una clave, porque el bucket tiene URL pública. La clave sale de `R2_SECRET_ACCESS_KEY`: si cambia, las direcciones anteriores dejan de existir.
- Nunca escribir credenciales en el código ni en archivos del repo; los secretos van en `.env.local` (ignorado por git).
