# Guía de uso de KataBox

KataBox es una aplicación de escritorio gratuita y sin conexión para practicar
programación. Resuelves problemas en Python, JavaScript/TypeScript, PHP o Rust (y SQL en
los problemas SQL); tu código se ejecuta en tu propio equipo, dentro de un sandbox, y se
evalúa con pruebas públicas y ocultas. No se envía nada a ningún sitio: lo único que se
descarga son los entornos de ejecución de los lenguajes que elijas instalar, y el
[tutor con IA](#tutor-con-ia) opcional solo se conecta cuando le preguntas algo.

Qué incluye:
- **233 problemas:** 174 de función, 35 de programa (stdin/stdout) y 24 SQL; 76 fáciles,
  101 de dificultad media y 56 difíciles, agrupados en 27 patrones, más 40 variantes de
  seguimiento más difíciles.
- **Aprender:** 118 temas animados en 14 materias, más 3 rutas de aprendizaje.

Los nombres de los botones son los de la interfaz en español; la guía en inglés usa los
ingleses.

## Primeros pasos

### Instalación
- KataBox funciona en **Windows 10/11 (x64)**. Ejecuta el instalador
  `KataBox_<versión>_x64-setup.exe`: instala solo para tu usuario, sin permisos de
  administrador.
- El instalador aún no está firmado, así que Windows SmartScreen puede avisar la primera
  vez: elige **Más información** y luego **Ejecutar de todas formas**.

### La bienvenida
En el primer inicio KataBox te guía en cuatro pasos cortos. **Omitir la bienvenida**
(arriba a la derecha) está disponible en todos ellos.
1. **Idioma de la interfaz:** English, Español o Português, arriba en la pantalla de
   bienvenida.
2. **Elige los lenguajes que quieres instalar:** marca Python, JavaScript / TypeScript,
   PHP o Rust y pulsa **Instalar selección** (o **Ahora no**). Cada entorno se descarga
   una sola vez de su sitio oficial, se comprueba con una suma de verificación fijada y
   se guarda dentro de la carpeta de KataBox. Antes de instalar se muestran el tamaño de
   la descarga y el espacio en disco.
3. **¿Cuánto has practicado?**
   - **Empiezo de cero:** empiezas por los fundamentos.
   - **Ya he practicado:** una **Prueba de nivel** corta de tres problemas (dos fáciles y
     uno medio). Resuelve cada uno si puedes o pulsa **Siguiente problema**; **Terminar
     la prueba** fija el patrón y la dificultad de partida.
4. **El recorrido:** cinco notas cortas en el espacio de trabajo (Ejecutar, Enviar,
   Pistas, Resultados y depurador, Aprender). Usa **Siguiente** / **Atrás**, o → / ←;
   Esc o **Saltar el recorrido** lo terminan.

Puedes repetirla desde **Ajustes → Práctica → Mostrar de nuevo la bienvenida**.

### Cómo moverte
El menú de la izquierda abre **Inicio**, **Aprender**, **Problemas**, **Práctica** y
**Progreso**, con **Buscar** y **Ajustes** abajo. En una ventana estrecha muestra solo los
dibujos; deja el ratón sobre uno para ver su nombre. **Buscar** (Ctrl+K) salta a cualquier
página, problema o tema de Aprender, y cambia el tema y el idioma.

- **Inicio:** qué ver ahora, la sesión de hoy, tu ruta de aprendizaje y cómo vas (consulta
  **Inicio** más abajo).
- **Aprender:** las lecciones animadas.
- **Problemas:** los problemas en tarjetas, cada una con su dificultad, patrón y estado.
  - Busca con `/`. Los botones de arriba muestran solo los problemas **Fácil**, **Medio**,
    **Difícil**, **Sin resolver** u **Oxidándose**; **Más filtros** tiene patrón,
    etiqueta, tipo y más, y **Orden** cambia el orden.
  - Elige un problema para ver su primer ejemplo como dibujo, la lección que conviene ver
    antes y tu mejor tiempo; **Resolver** lo abre. ↑ / ↓ para moverte, Intro para abrir.
  - **Sorpréndeme** elige uno por ti, y **Tus listas** guarda tus propias listas.
- **Práctica:** la kata, las entrevistas simuladas, los problemas que se oxidan, los
  repasos, el temporizador de enfoque, tu plan de estudio y el aula, en una sola página.
- **Progreso**, en siete pestañas: **Resumen** (tu mapa), **Por patrón**, **Por tema**,
  **Historial**, **Katas**, **Plan** y **Errores**. La próxima vez se abre la última que
  usaste.
- **Ajustes** reúne todo lo que puedes cambiar, por secciones.

## Inicio
Inicio responde a «¿y ahora qué?» en unos minutos de práctica.

- **El dibujo grande** es el siguiente tema de tu ruta, o uno que dejaste a medias. **Ver**
  abre su lección. Cuando ya lo viste, **Ir al problema** abre el problema que le
  corresponde.
- **Hoy** muestra de uno a tres pasos cortos: **Continuar** tu último borrador, el
  **Problema del día**, la **Kata del día** y el siguiente paso de tu ruta, cada uno con
  una estimación (unos 5 minutos para continuar o ver, 10 para una kata, 10 / 20 / 30 para
  un problema Fácil / Medio / Difícil). Un problema que es a la vez el del día y el
  siguiente de tu ruta aparece una sola vez, marcado **en tu ruta**. Lo terminado lleva una
  marca; **Empezar** abre el primero que queda. **Cambiar** abre Ajustes → Práctica, donde
  se activan o desactivan el problema del día, las katas y las demás tarjetas.
- **Tu ruta** muestra cada paso de una ruta de Aprender como un dibujo (**Empieza aquí**
  hasta que elijas otra con **Cambiar ruta**). Un paso está hecho cuando viste el tema y
  resolviste uno de sus problemas enlazados (basta con verlo si el tema no tiene
  problemas). Elige un paso para abrir su tema; **Ver el mapa completo** abre tu mapa en
  Progreso.
- **Para ver ahora** sugiere tres temas: el siguiente de tu ruta, uno que viste con un
  problema aún por probar, y uno del patrón del problema del día.
- **Esta semana** muestra una barra por cada día en que enviaste algo, y tus rachas diaria
  y de katas. **Mantenlo fresco** reúne los repasos para hoy y los problemas que se oxidan,
  **Resueltos** cuenta los Fáciles, Medios y Difíciles, y **Plan de estudio** dice qué toca
  hoy. La tarjeta que desactives en Ajustes desaparece.

## Problemas y espacio de trabajo

### Tres tipos de problema
- **Función** (el habitual): escribe la función del código inicial; el juez la llama con
  los argumentos de cada prueba y compara el valor devuelto.
- **Programa** (etiqueta **Programa · stdin/stdout**): tu archivo es el programa
  completo. Lee toda la entrada estándar y escribe la respuesta en la salida estándar.
  La salida se compara token a token (algunos problemas comparan líneas o admiten un
  margen en los decimales). Escribe los mensajes de depuración en **stderr**, porque
  stdout es la respuesta. Los tiempos incluyen el arranque de cada ejecución.
- **SQL** (etiqueta **SQL · una consulta**): escribe un único `SELECT` (o
  `WITH … SELECT`) sobre las tablas del problema, que ves en la pestaña **Tablas** con
  columnas, claves y filas de ejemplo. Las consultas se ejecutan en modo de solo lectura
  sobre SQLite con el Python incluido, así que **Python debe estar instalado**. El
  problema indica si el orden de las filas importa. Los problemas SQL solo admiten SQL,
  y no tienen pruebas personalizadas, depurador, perfilador ni reductor de entradas.

### La distribución
Tres botones arriba a la derecha eligen cómo se reparte la ventana. KataBox recuerda tu
elección.
- **Texto y código:** el problema a la izquierda, tu código al lado y **Pruebas y
  resultados** debajo.
- **Código y dibujo:** tu código a la izquierda y, a la derecha, un dibujo de lo que hace
  en cada paso (consulta [Depurador y visualizador](#depurador-y-visualizador)).
- **Solo código:** solo el editor. **Ejecutar** y **Enviar** traen de vuelta los
  resultados.

Arrastra las líneas entre las partes para cambiar su tamaño.
- **El problema** tiene las pestañas **Descripción**, **Pistas**, **Solución**, **Envíos**,
  **Notas** e **Historial** (y **Tablas** en SQL). **Míralo animado** enlaza con los temas
  de Aprender que usan el problema.
- **El editor:** elige el **Lenguaje** arriba. Los borradores se guardan solos
  (**Guardando… / Guardado**), por problema y por lenguaje. Con TypeScript, **Revisar el
  código como** alterna entre **Revisión de JavaScript** (sin anotaciones de tipos) y
  **Revisión de TypeScript** (estricta); Ejecutar y Enviar funcionan igual en ambos casos.
- **Pruebas y resultados** muestra primero los ejemplos y, después de Ejecutar o Enviar,
  cada prueba con su resultado, el tiempo y la memoria. Bajo el editor están también
  **Tutor** y **Prueba de estrés**.
- El **Modo concentración** (Ctrl+Mayús+F) oculta el menú de la izquierda. Esc lo trae de
  vuelta.
- En una ventana estrecha, los botones menos usados pasan a **Más**, arriba.
- La ayuda al escribir viene de servidores de lenguaje: basedpyright (Python),
  typescript-language-server (JavaScript/TypeScript) y rust-analyzer (Rust). PHP tiene
  autocompletado básico de palabras clave y funciones comunes; SQL completa las tablas y
  columnas del problema. La línea de estado bajo el editor muestra el estado del
  servidor, los errores y advertencias, la posición del cursor y un botón **Formatear**.

### Ejecutar o Enviar
- **Ejecutar** (Ctrl+'): evalúa las pruebas **públicas** y tus pruebas
  **personalizadas**. No registra un envío.
- **Enviar** (Ctrl+Intro): evalúa **todas** las pruebas, también las ocultas, y guarda el
  resultado en **Envíos**. Solo Enviar cuenta para resolver, para los repasos, el
  problema del día y la racha.
- Cada Ejecutar y Enviar guarda además una versión en **Historial**: selecciona dos para
  compararlas, o una para compararla con el editor, y **Restaurar** recupera una versión
  anterior (el código sustituido también se guarda como versión).
- **Resolver en…** (en un problema resuelto) muestra tu solución aceptada en otro
  lenguaje, en solo lectura, junto al editor, para que la traduzcas.

### Pruebas
- Las pruebas **públicas** (y los ejemplos del enunciado) muestran su entrada y la salida
  esperada. Las **ocultas** no, salvo el **Primer fallo** de un envío, que muestra su
  entrada.
- **Añade tu propia prueba:** escribe tu propia entrada (valores JSON por
  parámetro, o un texto de stdin en un programa). La salida esperada la calcula la
  solución de referencia. Las entradas se revisan mientras escribes; con Python
  instalado también se comprueban contra las restricciones del problema. Las pruebas
  personalizadas no se guardan al salir del problema.
- En una prueba que falla, un dibujo muestra la respuesta esperada y la tuya, con los
  lugares distintos marcados; los valores largos o simples se muestran como texto. Debajo
  están **Entrada**, **Esperado** y **Tu salida**, más lo que se imprimió y, en los
  programas, la **Salida de errores
  (stderr)**.

### Veredictos
**Aceptado**, **Respuesta incorrecta**, **Tiempo límite excedido**, **Memoria límite
excedida**, **Salida límite excedida**, **Error en ejecución**, **Error de compilación** y
**Error interno** (un fallo del juez, no tuyo). Cada uno viene con un mensaje corto que
lo explica.

### Límites de tiempo por lenguaje
El límite de tiempo de un problema está pensado para Rust; los demás lenguajes reciben
más tiempo. El del lenguaje elegido está junto al texto del problema.
- Rust ×1, TypeScript ×2, PHP ×5, Python ×10, más un margen de arranque por lenguaje.
- KataBox además mide tu equipo una vez (**Velocidad del juez**, ver Ajustes) y ajusta
  cada límite entre ×0,5 y ×3; entonces el espacio de trabajo indica **ajustado ×N para
  este equipo**.

## Pistas, solución, notas y repasos
- **Pistas:** tres niveles, de un empujoncito a la idea completa. Se muestran en orden
  (**Mostrar la pista 1**, luego la 2 y la 3).
- **Solución:** bloqueada hasta que resuelves el problema, o tras 3 envíos fallidos.
- **Notas:** una nota en Markdown por problema (**Editar** / **Vista previa**), guardada
  automáticamente.
- **Repasos espaciados:** tu primer Aceptado en un problema programa un repaso a los 3
  días.
  - Empieza uno con **Repasar ahora** en Inicio, Práctica o Progreso → Por patrón. En modo
    repaso
    cada lenguaje empieza desde el código inicial, y tu código anterior (Historial,
    Envíos) queda oculto hasta que lo superes.
  - Superarlo lleva el repaso a 7 días y después a 21; superar el de 21 días significa
    que dominas el problema y sale de la cola. Si fallas, vuelve a 3 días.
  - **Posponer 1 día**, **Quitar del repaso** (en el menú junto a **Repasar ahora**), o
    vuelve a añadir un problema con
    **Repasar en 3 días** desde el espacio de trabajo.
- **Problema del día:** uno nuevo cada día (según tu fecha local), con preferencia por
  tu patrón más flojo y nunca uno resuelto mientras queden pendientes. Resolverlo con
  Enviar ese mismo día alarga tu **Racha diaria**.
- **Siguiente problema:** tras un envío Aceptado, **Siguiente** propone el siguiente
  problema sin resolver del mismo patrón y después de los patrones que siguen. Los
  problemas SQL no aparecen en el problema del día ni en «Siguiente» hasta que hayas
  probado uno.
- **Listas:** **Añadir a una lista** junto al problema elegido o arriba en el espacio de
  trabajo; gestiónalas en **Problemas → Tus listas** (**Nueva lista**,
  **Renombrar**, **Eliminar**; arrastra las filas o usa Alt+↑ / Alt+↓ para ordenarlas).
- Activa o desactiva las tarjetas de Inicio en **Ajustes → Práctica** (la sugerencia
  **Repasar un tema** está en **Ajustes → Aprender**).

## Tutor con IA
Un tutor opcional que te ayuda a aprender en vez de resolver por ti. **Está apagado hasta
que lo configuras**, y después solo se conecta cuando pulsas uno de sus botones.

**Configurarlo:** **Ajustes → Tutor con IA**, y elige un **Proveedor**:
- **Anthropic (Claude):**
  - pega una clave de API de console.anthropic.com con **Guardar clave** y pulsa
    **Probar la conexión**;
  - si KataBox Arch ya tiene una clave en este equipo, **Usar la clave guardada en
    KataBox Arch** la copia;
  - la clave va al Administrador de credenciales de Windows. KataBox no la vuelve a
    mostrar, y nunca está en sus archivos, exportaciones ni registros.
- **Compatible con OpenAI:**
  - **Ollama (este equipo)**, **LM Studio (este equipo)**, OpenAI o una **URL propia**
    (https, o http solo para este equipo);
  - los servidores locales no suelen necesitar clave;
  - con Ollama o LM Studio, nada sale de tu equipo.

**Antes de enviar nada**, una vista previa (**¿Enviar esto a la IA?**) muestra exactamente
lo que se enviaría:
- el cuerpo completo de la petición, el destino y el modelo, y una estimación de tokens y
  coste;
- **Enviar** la envía. **No volver a mostrar esta vista previa** desactiva las vistas
  previas;
- **Volver a mostrar la vista previa** (Ajustes → Tutor con IA) las vuelve a activar.

**Qué puede hacer**, en la pestaña **Tutor** bajo el editor:
- **Dame un empujón:**
  - un paso socrático más allá de las pistas que abriste;
  - como máximo tres por nivel de pista; abre la siguiente pista para tener más.
- **¿Por qué falla?:** tras una ejecución o un envío fallidos. Señala las líneas que
  sospecha y te hace una pregunta.
- **Explica mi código:**
  - un recorrido paso a paso por tu código;
  - selecciona antes unas líneas en el editor para explicar solo esas (**Explicar las
    líneas 4–7**);
  - **Ver en el depurador** salta a las líneas de un paso en una sesión del depurador
    abierta.
- **Revisa mi solución:**
  - tras un envío Aceptado;
  - problemas por gravedad, el tiempo y el espacio que lee la IA (junto a la estimación
    medida del perfilador, si la hay), una rúbrica y alternativas;
  - tres preguntas **¿Y si…?**, cada una con un hilo corto.
- **Preguntar sobre la solución:** cuando la solución explicada está desbloqueada.

**Qué se envía:**
- **Siempre:** el enunciado y las pruebas públicas, tu código, las pistas que abriste y el
  resultado que viste. Una prueba oculta solo se envía como su número y su veredicto.
- **Solo cuando la solución se desbloquea** (resolviste el problema o fallaste tres
  envíos): la solución explicada y la solución de referencia.
- **Nunca:** las pruebas ocultas, tus notas, borradores u otros problemas, rutas de
  archivos ni tu clave.

**Spoilers y «Con ayuda»:** antes de que resuelvas un problema, cada respuesta se
comprueba en tu equipo.
- **Qué se retiene:** una respuesta con un bloque de código largo, o que se parece
  demasiado a la solución de referencia.
- **Mostrar de todos modos** la muestra tras una confirmación y marca el problema **Con
  ayuda**: una pequeña etiqueta junto al problema, en el Historial y en Progreso.
- **Lo que el tutor nunca cambia:** un veredicto, una puntuación, una racha, un repaso ni
  el estado de resuelto.

**El entrevistador con IA:** con el tutor configurado, **Quién pregunta** en la
entrevista ofrece **Clásico**
(el predeterminado) o **Entrevistador con IA**.
- **Dónde:** el entrevistador está en la pestaña **Entrevistador** del espacio de trabajo
  y hace una pregunta cada vez. No se envía nada hasta que pulsas **Empezar**.
- **Fases:** cada problema pasa por cinco fases cronometradas (Aclarar, Enfoque, Código,
  Pruebas, y Complejidad y seguimiento). **Avanzar** se adelanta.
- **Qué ve y qué hace:** tu código en cada turno. Puede señalar líneas, pero nunca escribe
  código.
- **Enviar:** **Enviar solución**, en la pestaña Entrevistador, es el único envío de la
  sesión.
- **Después de la entrevista:** **Pedir la valoración** da notas por fase, una rúbrica de
  1 a 5 (comunicación, resolución del problema, calidad del código, pruebas, análisis de
  complejidad) y qué practicar después. Aparece junto a tu resultado, marcada como la
  opinión de la IA, y el Historial marca la sesión como **Entrevista con IA**.

**Coste:**
- Anthropic cobra tu clave por tokens, aparte de una suscripción a Claude.
- La vista previa muestra una estimación, y **Ajustes → Tutor con IA** muestra los tokens
  usados y el coste hasta ahora, por modelo.
- Con Claude Sonnet, un empujón o un «¿Por qué falla?» suele costar alrededor de un
  céntimo; una revisión o un turno de entrevista, algo más.
- Los servidores locales no cuestan nada.

**Borrar el historial de IA** borra las respuestas guardadas, los hilos de revisión y las
transcripciones de entrevistas con IA. Tu clave, el contador de tokens, los contadores de
pistas y las marcas «Con ayuda» se conservan.

## Entrevistas simuladas
**Práctica → Entrevista simulada:**
- elige el **Tiempo** (30, 45 o 60 min) y el **Nivel** de sus dos problemas (p. ej. Fácil ·
  Media); **Lenguajes** dice cuáles se permiten; después pulsa **Empezar**;
- recibes dos problemas sin resolver que nunca has abierto (nunca SQL);
- un temporizador aparece en el menú de la izquierda, y en el espacio de trabajo en modo
  concentración, y sigue corriendo aunque cierres la app;
- las pistas, la solución, los envíos anteriores, el Historial y **Resolver en…** quedan
  **Bloqueado durante la entrevista simulada**. Ejecutar, Enviar, Notas y el perfilador
  de complejidad siguen disponibles;
- termina al acabarse el tiempo o con **Terminar la entrevista**, y muestra el
  **Resultado** (resueltos, aciertos a la primera, tiempo usado, y tiempo y envíos por
  problema). Las entrevistas anteriores están en Progreso → Historial.
- con el tutor con IA configurado, elige **Entrevistador con IA** para tener un
  entrevistador que te pregunta mientras trabajas (consulta
  [Tutor con IA](#tutor-con-ia)).

## Continuaciones
Algunos problemas tienen **continuaciones**: hermanos más difíciles que cambian una cosa
(muchas consultas en vez de una, valores negativos, una entrada enorme, una regla más).
Cuando resuelves el problema base, se abren desde los botones junto al título
(**Problema base · Continuación 1 · Continuación 2**). El enunciado de una continuación
dice qué cambia; sus pruebas, límites y soluciones son propios, y cuenta como un problema
más en tu historial.

## Paquetes de problemas
Un paquete es un conjunto de problemas que alguien creó y compartió como archivo
`.kbpack`. **Ajustes → Paquetes → Importar un paquete…** lo abre y muestra qué es antes
de instalar nada: el nombre, el autor *según declara* (los paquetes no están firmados),
la versión, la licencia, cuántos problemas tiene y el SHA-256 del archivo. KataBox
comprueba cada archivo antes y rechaza lo que no sea seguro o esté mal formado. Los
problemas de un paquete llevan su nombre como insignia, y **Más filtros** en Problemas puede
mostrar
solo los incluidos o solo los de paquetes. Su texto se muestra sin enlaces ni imágenes,
y su código solo se ejecuta en el entorno aislado. El problema del día y "siguiente
problema" dejan fuera los problemas de paquetes salvo que marques la opción de esa misma
página. Una versión más nueva de un paquete sustituye a la instalada; una más antigua,
no. Desinstalar quita los archivos del paquete; tu historial en sus problemas se
conserva. Los cambios se aplican al reiniciar. Para crear un paquete: `kb-pack pack
CARPETA... --manifest pack.toml --out mio.kbpack` (ver docs/contributing-content.md).

## Crear problemas
Para crear problemas para un paquete sin escribir archivos a mano, marca **Ajustes →
Paquetes → Mostrar el editor de problemas** y ábrelo con **Problemas → Escribe el tuyo**.
Crea un borrador con su id y
rellena el formulario: los títulos, la dificultad y el patrón, la firma de la función,
el enunciado, las pistas y la solución explicada (en inglés y español, con vista
previa), las pruebas públicas y ocultas (con los mismos constructores visuales que las
pruebas personalizadas) y una solución de referencia (**Insertar el código inicial** da
la declaración exacta que espera el juez). Los borradores se guardan mientras escribes, y
cada cosa por corregir aparece junto a su campo. **Comprobar en el entorno aislado**
ejecuta tu referencia con todas las pruebas. **Exportar como paquete…** escribe un
`.kbpack` y lo comprueba igual que una importación antes de conservarlo. Los problemas de
un paquete necesitan una referencia; los integrados, los cuatro lenguajes
(docs/problem-authoring.md).

## Aula
Un paquete puede traer una tarea de un profesor: un título, una fecha de entrega,
problemas, los lenguajes a usar, un límite de tiempo opcional y si las pistas siguen
disponibles. Instálalo como cualquier paquete y abre **Práctica → Aula**. Pulsa **Empezar**
cuando
estés listo: mientras está en curso, sus problemas solo aceptan sus lenguajes y, con las
pistas desactivadas, sus pistas, solución explicada, envíos anteriores e Historial están
bloqueados. Termina cuando pulsas **Terminar ahora** o cuando se agota el tiempo.
**Exportar resultados** muestra exactamente lo que contendrá el archivo (tu nombre, la
tarea, las horas y, por problema, el mejor veredicto, los envíos, el tiempo hasta el
primer Aceptado y el lenguaje; tu código solo si lo marcas) antes de guardarlo. Los
profesores importan los archivos que reciben en **Resultados de la clase**, ven una fila
por estudiante y exportan un CSV. Un archivo editado tras exportarse queda marcado.
KataBox funciona sin conexión y sin cuentas, así que esto no es a prueba de trampas. Ver
docs/classroom.es.md (también en inglés y portugués).

## Sesiones de concentración
Inicia una sesión de concentración con **Empezar una ronda** en la página Práctica, o
desde Buscar («Iniciar sesión de concentración»). El menú de la izquierda muestra si estás
trabajando o descansando y cuánto queda; al cambiar de fase aparece un aviso breve.
**Duración y rondas pasadas** fija la duración del trabajo y del descanso (25 y 5 minutos
por defecto) y muestra lo que hiciste en cada sesión: problemas tocados y resueltos, katas
y elementos del plan. La sesión sigue en marcha aunque cierres y vuelvas a abrir KataBox.

## Copias de seguridad automáticas
Ajustes → Datos → **Copias de seguridad automáticas**: elige una carpeta y KataBox
escribe allí una exportación de tu progreso cada pocos días (7 por defecto) y, si
quieres, cada vez que se cierra. **Copiar ahora** escribe una en el momento. Para
restaurar una, usa **Importar**. KataBox conserva las copias más recientes (5 por
defecto) y borra solo sus propios archivos `katabox-backup-….kbx.json` de esa carpeta,
nunca nada más; un README en la carpeta lo explica. Usar una carpeta sincronizada
(OneDrive, Dropbox…) es decisión tuya.

## Construir pruebas personalizadas
Bajo el valor de cada prueba personalizada, **Construir visualmente** abre un constructor
adecuado al tipo: un árbol que haces crecer pulsando nodos, filas que puedes añadir,
quitar y reordenar, una cuadrícula cuyas celdas cambias al pulsarlas, o un grafo en el que
pulsas dos nodos para unirlos. El campo JSON de arriba se mantiene sincronizado y
editable. **Comprobar entradas** comprueba cada prueba personalizada con las
restricciones del problema (en el entorno aislado, sin ejecutar tu código).

## Prueba de estrés
Cuando tu solución pasa los ejemplos pero no estás seguro de ella, abre la pestaña
**Prueba de estrés** bajo el editor. Escribe una fuerza bruta lenta pero claramente
correcta (por ejemplo, probar todos los pares) y pulsa **Iniciar prueba de estrés**:
KataBox ejecuta ambas sobre muchas entradas pequeñas en el entorno aislado hasta que no
coinciden, y muestra esa entrada con las dos salidas. Desde ahí puedes depurarla,
añadirla a tus pruebas o reducirla. Tu fuerza bruta se guarda para la próxima vez. Sin el
entorno de Python, las entradas son valores aleatorios pequeños que no se comprueban
contra las restricciones del problema; los problemas de programa necesitan Python. Los
problemas SQL no tienen prueba de estrés.

## Leer código
**Aprender → Leer código** tiene fragmentos cortos para leer, en Python o TypeScript
(selector sobre el código):
- **¿Qué imprime?** Elige la salida, o escríbela cuando no hay opciones.
- **Complejidad:** elige cómo crecen el tiempo y el espacio extra con n. La respuesta
  marca la línea que domina el coste.
Cada respuesta muestra la explicación. Tu progreso se guarda por elemento y viaja con la
exportación. Algunos temas de Aprender enlazan ejercicios de lectura desde su pestaña
Práctica.

## Corregir el error
Los problemas con la insignia **Corregir** empiezan con código que tiene un error. El
enunciado cuenta la historia; el código falla algunas pruebas y tu tarea es encontrar el
error y corregirlo. Python y TypeScript empiezan con el código con error (algunos
problemas también en PHP y Rust); un lenguaje sin versión con error empieza vacío, y el
aviso sobre el editor lo dice. **Volver al código con error**, en ese aviso, recupera el
código original (tus instantáneas del Historial se conservan). **Más filtros → Tipo** en
Problemas muestra solo estos problemas, o los oculta. El problema del día y "siguiente
problema" nunca los sugieren.

## Katas
Una kata (en la página **Práctica**) vuelve a resolver problemas que ya resolviste, de
memoria y contra el reloj:
- **Kata del día:** tres problemas resueltos elegidos para hoy, con preferencia por los
  que llevas tiempo sin tocar. Unos 15 minutos; el reloj muestra el tiempo de más pero
  nunca te detiene.
- **Kata de un patrón** y **Kata de una lista:** hasta cinco problemas resueltos, los más
  oxidados primero, diez minutos cada uno.
- El editor empieza con el código inicial. Las pistas, la solución explicada, tus envíos,
  el historial y las notas quedan **bloqueados durante la kata** hasta que termina.
- Una kata nunca cambia tus envíos, el estado de los problemas, los repasos ni el problema
  del día. Sus resultados están en **Progreso → Katas**: tus récords (mejor tiempo, menos
  envíos), la racha de katas y las katas recientes.
- **Se te están oxidando** (en Práctica, y una tarjeta en Inicio) muestra problemas
  resueltos que quizá hayas olvidado. Cuanto más baja la torre, más tiempo pasó; las katas
  fallidas también cuentan. Elige uno para abrirlo. Desactiva la tarjeta de Inicio en
  Ajustes → Práctica.

## Nivel estimado y planes de estudio
- **Nivel estimado:** Progreso → Resumen muestra un nivel general con una pequeña línea de
  evolución, y Por patrón uno por patrón. Se **estima** a partir de los problemas que
  resolviste (su dificultad, tus envíos y tu tiempo) y orienta lo que sugieren el problema
  del día y «Siguiente problema»: un patrón más flojo aparece más a menudo, y se saltan
  los problemas fáciles que ya superaste. Es una guía, no una nota.
- **Plan de estudio:** Progreso → Plan → **Crear el plan** a partir de un objetivo (todos
  los patrones o los que elijas), un número de semanas y el tiempo que tienes al día.
  Primero van los temas de Aprender de cada patrón y luego sus problemas sin resolver; el
  último día de cada semana tiene una kata y tus repasos. Marca las tareas como
  **Hecho**, **Omítelas** o pásalas a **Más tarde** (el resto del plan se mueve con
  ellas). Los problemas resueltos y los temas vistos se marcan solos. Las tareas de hoy
  están en la tarjeta **Plan de estudio** de Inicio (desactívala en Ajustes → Práctica).
  **Exportar al calendario…** guarda el plan como archivo `.ics` para cualquier
  aplicación de calendario.

## Diario de errores y reflexiones
- Tras un **envío** fallido, KataBox etiqueta lo que puede deducir: respuesta incorrecta,
  demasiado lento, demasiada memoria, el tipo de error de ejecución (índice fuera de rango,
  división entre cero, recursión demasiado profunda…) y, a partir de la entrada que falla,
  casos límite como una entrada vacía, un solo elemento, el valor más grande, números
  negativos o duplicados. Abre el envío en la pestaña **Envíos** para cambiar las
  etiquetas y añadir una nota.
- **Progreso → Errores** muestra **Tus errores habituales**: cuántas veces aparece cada
  etiqueta, con los ejemplos más recientes.
- Tras **Aceptado**, puedes escribir en una frase **por qué funciona** y elegir su
  complejidad en tiempo y espacio. Tu nota vuelve arriba en la pestaña **Notas**, cuando
  pasas un repaso y cuando resuelves el problema en una kata.

## Fragmentos, comparar envíos y búsqueda
- **Fragmentos:** Ajustes → Editor → **Fragmentos de código** guarda tu propio código por
  lenguaje. En el editor, escribe `/snip` y elige uno; o pulsa Ctrl+K y elige **Insertar
  fragmento: …**.
- **Comparar envíos:** en la pestaña **Envíos**, **Comparar** y marca dos: se muestran
  uno al lado del otro.
- **Buscar en todo** (Ctrl+Mayús+P, o al pie de la ventana Buscar) encuentra problemas,
  temas de Aprender, tus fragmentos, ajustes y secciones de esta guía. **Ayuda** (desde
  Buscar) muestra esta guía dentro de la aplicación.

## Depurador y visualizador
- **Lenguajes:** Python y JavaScript/TypeScript, en problemas de función y de programa.
  Aún no PHP, Rust ni SQL.
- **Empezar:** **Depurar este caso** en cualquier prueba (o en un fallo), o F5 para
  depurar la primera prueba pública. Pon puntos de interrupción haciendo clic justo a la
  derecha de un número de línea, o con F9 en la línea del cursor.
- **Reproducción, no en vivo:** cada paso vuelve a ejecutar la prueba en el sandbox hasta
  ese punto, así que también puedes dar **Paso atrás**. Un programa que se comporta
  distinto en cada ejecución (hora, azar) no se puede reproducir. Las ejecuciones muy
  largas dejan de grabar tras cierto número de pasos; esos pasos se pueden recorrer
  igualmente. El editor es de solo lectura mientras depuras.
- **Barra:** **Continuar** (F5), **Paso a paso por encima** (F10), **Paso a paso por
  instrucciones** (F11), **Paso a paso para salir** (Mayús+F11), **Paso atrás**
  (Mayús+F10), **Reiniciar** (Ctrl+Mayús+F5), **Detener la depuración** (Mayús+F5).
- **Reproducción automática:** el botón de reproducir junto a la barra avanza a la
  siguiente línea solo, a 0,5×, 1× o 2× (un paso por segundo a 1×), así el dibujo se ve como
  una animación. Se pausa al pulsarlo otra vez o cuando la
  ejecución termina.
- **Paneles:** **Variables** (Locales / Globales, desplegables), **Inspección**, **Pila
  de llamadas** y **Consola de depuración** (evalúa en el marco seleccionado; nunca
  cambia el programa).
- **El dibujo** (**Código y dibujo**, arriba a la derecha, o Ctrl+Mayús+E) muestra en cada
  paso las variables que elijas, en toda la altura de la ventana: arreglos con variables
  puntero, cuadrículas, listas enlazadas, árboles, conjuntos, mapas y grafos, marcando los
  cambios desde el paso anterior. Al cambiar de distribución sigue la misma sesión de
  depuración. **Dibujar … como** alterna entre **Automático**, **Grafo** y **Montículo
  (árbol)**; **Iso** y **2D**, entre una vista en ángulo y otra desde arriba; **Abrir en
  grande** muestra una vista ampliable. Los valores grandes se recortan para que cada paso
  siga siendo rápido; al dejar el ratón sobre un valor recortado se ve el texto completo.
- **Cuando una prueba falla**, **Ver qué hizo tu código** abre esa prueba en este dibujo,
  en su primer paso.

## Perfilador de complejidad
En los problemas que lo admiten, un Ejecutar o Enviar Aceptado muestra el botón
**Complejidad** en los resultados.
- Ejecuta tu solución con entradas de tamaño creciente (3 veces cada una, unos 15
  segundos como mucho) y ajusta las curvas de crecimiento más comunes.
- El resultado siempre es **Estimada: O(…)** (a veces «O(a) o O(b)»), con una nota de
  confianza, una gráfica log-log frente a la solución de referencia y una tabla de
  tiempos. Los tiempos varían entre ejecuciones y equipos, así que es una estimación, no
  una demostración.
- En los programas se descuenta el tiempo de arranque; si lo que queda es demasiado
  pequeño, lo dice en lugar de adivinar.

## Buscar una entrada más pequeña que falle
En una prueba que falla y cuya entrada puedes ver (pública, personalizada o el primer
fallo), tras Respuesta incorrecta, Error en ejecución, Tiempo límite o Memoria límite
excedidos:
- **Buscar una entrada más pequeña que falle** reduce la entrada paso a paso mientras tu
  código siga fallando (como mucho 60 ejecuciones en el sandbox o 30 s; **Detener** en
  cualquier momento).
- El resultado ofrece **Depurar este caso** y **Añadir a mis pruebas**.
- Solo en problemas de función: la entrada de un programa tiene recuentos y líneas de
  estructura que no se pueden recortar sin romperla.

## Aprender
**Aprender** enseña algoritmos y estructuras de datos con animaciones.
- **La página:** **Continuar** donde lo dejaste, tu **ruta de aprendizaje** (Empieza aquí,
  Lo esencial para entrevistas o Maestría en grafos), las 14 materias y un buscador arriba.
  **Los 118 temas** muestra cada tema como un dibujo, por materia; deja el ratón sobre uno
  para verlo moverse.
- **Un tema** se abre con su **Lección**: la animación a un lado y un texto corto al otro.
  Cada paso explica una idea mientras la animación muestra solo esa parte; **Repetir** la
  muestra otra vez, y un paso te hace una pregunta. **Intro** pasa al siguiente y **1** a
  **3** eligen una respuesta. KataBox recuerda por dónde ibas.
- Las otras pestañas:
  - **Teoría**, con enlaces a temas relacionados;
  - **Código**: un ejemplo probado en Python o TypeScript; la línea resaltada es la que
    corresponde al paso actual, con sus **Variables**;
  - **Práctica**: preguntas de **Predice el siguiente paso**, algunas con un dibujo del
    momento por el que preguntan, y después **Problemas para practicar**, que se abren en el espacio de trabajo.
- **Otros temas:** el nombre del tema, arriba, abre la lista de temas, con un filtro;
  **Dejar la lista abierta** la mantiene al lado en una ventana ancha. Las flechas junto al
  nombre llevan al tema anterior y al siguiente.
- **La animación:** **Iso** muestra la escena desde una esquina y **2D**, desde arriba
  (algunos temas solo se dibujan desde arriba). **Colores** dice qué significa cada color.
  Acerca la escena con Ctrl y la rueda del ratón, o haz clic en ella y usa la rueda;
  arrástrala para moverla, y **Escena entera** vuelve a mostrarla completa.
- **La ejecución completa** (**Ver la ejecución completa** en la lección, o las otras
  pestañas): **Velocidad** (0,5×, 1×, 2×, 4×), **Reiniciar**, **Paso atrás**,
  **Reproducir** / **Pausa**, **Paso adelante** y una **Línea de tiempo** para desplazarte.
  **Tu entrada** cambia los valores: un ejemplo predefinido o los tuyos (**Aplicar**).
- **Comparar con** (en temas que aceptan la misma entrada, como los de ordenación y
  búsqueda): dos algoritmos lado a lado con una misma entrada y un solo reproductor. El
  más corto espera, marcado como terminado.
- Un tema cuenta como **visto** cuando llegas a su último paso reproduciendo o avanzando
  paso a paso.
- Enlaces con la práctica: **Apréndelo primero** junto al problema elegido, los temas de tu
  mapa en Progreso y **Míralo animado** en el espacio de trabajo.

## Exportar e importar
**Ajustes → Datos:**
- **Exportar…** guarda tu progreso en un archivo (`.kbx.json`, formato
  `katabox-export/v2`; los archivos v1 se siguen importando): estados de problemas, envíos,
  instantáneas del historial, notas,
  borradores, pistas desbloqueadas, problemas abiertos, repasos, problemas del día,
  listas, entrevistas simuladas, ajustes y tu progreso en Aprender (temas vistos, lecciones y
  posición de Continuar).
- No se exportan: el factor de velocidad de este equipo, su identificador de instalación
  ni su carpeta del sandbox.
- **Importar…** muestra una vista previa (qué contiene el archivo y los conflictos) antes
  de pulsar **Importar**. Combina por problema y conserva el registro más reciente;
  importar dos veces el mismo archivo no cambia nada. Un archivo no válido se rechaza
  entero, y nada de un archivo se ejecuta.

## Ajustes
Los ajustes tienen una sección por tema, a la izquierda (o arriba, si la ventana es
estrecha). **Buscar en los ajustes**, arriba, encuentra un ajuste por su nombre.

- **Apariencia:**
  - **Tema** (Papel, Tinta, Cianotipo, Seguir al sistema), **Idioma** (English, Español,
    Português
    (Brasil)), **Contraste** (Normal, Alto), **Movimiento** (Seguir al sistema, Reducir,
    Desactivado);
  - **Visualizaciones**: empezar en **2D**, en **Iso** o **Recordar por tema**;
  - con la interfaz en portugués, **Problemas y lecciones en** elige inglés o español
    para los problemas y Aprender, que están escritos en esos dos idiomas (inglés por
    defecto);
  - **Animación de inicio**: **Tras instalar o actualizar** (por defecto: la animación
    completa se ve en el primer arranque después de instalar o actualizar; si no, se
    cierra en cuanto KataBox está listo), **Siempre** o **Nunca**. Nunca retrasa el
    inicio más allá de esos segundos;
  - **Restablecer el tamaño y la posición de la ventana**. KataBox se vuelve a abrir
    donde lo dejaste, con el mismo tamaño y maximizado si lo estaba. Si esa pantalla ya
    no está, se abre centrado en la pantalla principal.
- **Editor:** **Atajos de teclado** (Predeterminado, VS Code, Vim, Emacs), **Ligaduras
  de la fuente**, **Tamaño de letra** (12-20 px), **Ancho de tabulación** (El del
  lenguaje, 2, 4 u 8 espacios), **Tema de colores** (KataBox, Papel, Tinta, Tinta intensa,
  Anochecer), con **Vista previa** en directo.
- **Práctica:** **Problema del día en Inicio**, **Recordatorios de repaso en Inicio**,
  las tarjetas del **Plan de estudio** y de **Oxidados** en Inicio, y **Mostrar de nuevo la
  bienvenida**.
- **Lenguajes y entornos de ejecución:**
  - instala o **Desinstalar** entornos. Desinstalar conserva tus borradores, notas y
    envíos;
  - **Velocidad del juez:** el **Factor de velocidad** de este equipo, cuándo y con qué
    se midió, y **Volver a medir**.
- **Aprender:** **Tarjeta «Repasar un tema»** y la **Velocidad de las animaciones**.
- **Tutor con IA:** el proveedor, el modelo, la clave y los tiempos de espera, **Probar la
  conexión**, los tokens usados, **Volver a mostrar la vista previa** y **Borrar el
  historial de IA** (consulta [Tutor con IA](#tutor-con-ia)).
- **Datos:** **Exportar…** / **Importar…** (ver arriba).
- **Acerca de:** versiones, la **Carpeta de datos** y la **Carpeta del sandbox**,
  **Avisos de terceros**, **Combinaciones de teclas** y **Copiar diagnóstico…**.

## Combinaciones de teclas
El diálogo **Combinaciones de teclas** las muestra dentro de la app: pulsa F1, o ábrelo
al pie de la ventana Buscar (Ctrl+K), en Ayuda o en Ajustes → Acerca de.

| Dónde | Teclas | Acción |
| --- | --- | --- |
| En cualquier sitio | Ctrl+K | Buscar (páginas, problemas, temas, órdenes) |
| En cualquier sitio | Ctrl+Mayús+P | Buscar en todo |
| Problemas | `/` | Buscar problemas |
| Problemas | ↑ / ↓, RePág / AvPág, Inicio / Fin, Intro | Recorrer la lista, abrir un problema |
| Problemas → Tus listas | Alt+↑ / Alt+↓ | Mover una fila de la lista |
| Espacio de trabajo | Ctrl+' | Ejecutar |
| Espacio de trabajo | Ctrl+Intro | Enviar |
| Espacio de trabajo | Ctrl+Mayús+F | Activar o salir del modo concentración |
| Espacio de trabajo | Esc (fuera del editor) | Salir del modo concentración |
| Editor | Mayús+Alt+F | Formatear documento (con servidor de lenguaje) |
| Editor | F12 | Ir a la definición (con servidor de lenguaje) |
| Editor | Ctrl+M | Tab pasa al siguiente control en vez de sangrar; otra vez para volver |
| Editor | Ctrl+F, Ctrl+Z, Ctrl+Y | Buscar, deshacer, rehacer (Vim y Emacs añaden sus propias teclas) |
| Depurador | F9 | Poner o quitar un punto de interrupción en la línea del cursor |
| Depurador | F5 | Empezar a depurar / Continuar |
| Depurador | F10 / Mayús+F10 | Paso a paso por encima / Paso atrás |
| Depurador | F11 / Mayús+F11 | Paso a paso por instrucciones / para salir |
| Depurador | Ctrl+Mayús+F5 / Mayús+F5 | Reiniciar / Detener la depuración |
| Depurador | Ctrl+Mayús+E, Esc (fuera del editor) | Entrar o salir de Código y dibujo |
| Reproductor de Aprender | Espacio | Reproducir o pausar |
| Reproductor de Aprender | ← / → | Paso atrás / adelante |
| Reproductor de Aprender | Inicio | Reiniciar |
| Lección | Intro, 1 / 2 / 3 | Paso siguiente, elegir una respuesta |
| Reproductor de Aprender | + / - / 0 | Acercar, alejar, escena entera |
| Reproductor de Aprender | Mayús y una flecha | Mover una escena acercada |
| Mapa de actividad (Progreso) | Flechas, Inicio / Fin | Moverse entre días |
| Recorrido | → o Intro, ←, Esc | Siguiente, atrás, terminar |

## Dónde se guardan tus datos
- **Tu progreso** (user.db: borradores, envíos, notas, ajustes):
  `%APPDATA%\dev.katabox.app`.
- **Entornos de ejecución, sandbox y cachés:** `%LOCALAPPDATA%\dev.katabox.app`.
- **La propia app:** `%LOCALAPPDATA%\KataBox`.
- **Ajustes → Acerca de** muestra las carpetas exactas de datos y del sandbox.
- **Al desinstalar** (Configuración de Windows → Aplicaciones) se quita la app pero se
  conservan tus datos, salvo que marques la casilla para borrar los datos de la
  aplicación («Delete the application data») en el desinstalador. El desinstalador
  también elimina el perfil de Windows del sandbox y sus permisos sobre carpetas.
- **Para borrar los datos a mano** después de desinstalar, elimina las dos carpetas de
  arriba (pega `%APPDATA%\dev.katabox.app` y `%LOCALAPPDATA%\dev.katabox.app` en la
  barra de direcciones del Explorador de archivos). Exporta antes si quieres conservar tu
  progreso.

## Ayuda
- **Ajustes → Acerca de → Copiar diagnóstico…** copia versiones, opciones y códigos de
  errores recientes para informar de un error. Muestra exactamente lo que se copiará: sin
  código, rutas de archivos ni datos personales.
- Problemas conocidos y cómo evitarlos: [problemas conocidos](known-issues.es.md).
