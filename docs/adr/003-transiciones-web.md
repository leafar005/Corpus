# Movimiento en Corpus

## Referencia y adaptación

Se revisó la grabación de Stash de 20 segundos a 60 fps. Los tiempos indican momentos observados en el vídeo y las duraciones de Corpus son decisiones de diseño.

| Grabación | Qué se ve | Aplicación en Corpus |
| --- | --- | --- |
| 2,2–2,6 s y 3,9–4,2 s | La portada de la primera fila crece y se desplaza. Al cerrar regresa al mismo hueco. | La imagen viaja entre las posiciones reales de la tarjeta y la ficha en 320 ms al abrir y 275 ms al volver. También se encoge si el origen es mayor. |
| 5,6–7,0 s y 8,4–9,9 s | La imagen llega antes que la información. Al elegir otra fila cambian la trayectoria y el sentido. | La ficha muestra la imagen disponible durante la consulta. El historial identifica la fila y la copia pulsada cuando un título se repite. |
| 11,0–14,1 s | Juegos, Colecciones y Reseñas se desplazan horizontalmente bajo una cabecera fija. | En Perfil, Mis juegos, la ficha y Amigos, el panel actual sale mientras entra el siguiente por el lado opuesto. Ambos recorren el ancho del panel en 280 ms. |
| 15,8–16,4 s y 18,3–18,7 s | «Ver todo» abre una pantalla desde la derecha. La salida descubre el perfil en sentido inverso. | La pantalla secundaria entra por la derecha en 320 ms sobre la anterior, que permanece quieta. Al volver, la pantalla superior se retira hacia la derecha en 275 ms. |

Al elegir una pestaña situada a la derecha, la vista anterior sale por la izquierda y la nueva entra por la derecha. Al elegir una a la izquierda, ambas recorren el sentido inverso. La barra inferior permanece fija y su indicador acompaña a las dos páginas durante los mismos 280 ms, incluso al recuperar una ficha abierta.

Al cambiar de sección se conserva la posición vertical y se reserva el espacio visible mientras carga el contenido. En el perfil y la ficha, las pestañas se fijan debajo del título en móvil y en su misma fila en escritorio. El visor mantiene la vista previa hasta que el navegador ha decodificado el original y termina el fundido.

En el visor, cada foto se amplía desde su miniatura sobre la pantalla atenuada. Al avanzar, las dos fotos se deslizan hacia la izquierda durante 280 ms. Al retroceder se mueven hacia la derecha. Cada una conserva sus proporciones. El visor espera a que se pueda mostrar la vista previa o el original antes de desplazar la foto anterior.

Las carátulas participan desde destacados de Inicio, ofertas, resultados de Explorar, biblioteca, estantería con portadas, colecciones, perfil, logros, publicaciones, reseñas y juegos relacionados. Los cambios de búsqueda, filtros y diálogos mantienen su posición.

«Filtros y orden» se despliega hacia abajo en 280 ms y se recoge hacia arriba en 220 ms. El mismo panel sirve para Explorar, Mis juegos y los juegos del perfil. Si se pulsa de nuevo durante el movimiento, el panel cambia de sentido desde su altura visible. Al terminar de abrirse, vuelve a ajustar su altura al contenido.

## Decisión técnica

El cliente de esta rama usa React, React Router, CSS Modules y Capacitor. [Web Animations](https://developer.mozilla.org/en-US/docs/Web/API/Element/animate) permite desplazar y escalar con `transform` y cancelar cada efecto. [La guía de rendimiento de web.dev](https://web.dev/articles/animations-guide) recomienda concentrar la animación en transformaciones y opacidad. Las pruebas llevaron a eliminar el fundido de toda la pantalla al abrir una ficha.

- [React Router y View Transitions](https://reactrouter.com/how-to/view-transitions) permiten vincular la transición al enlace. El prototipo provocó cierres del proceso de WebKit de Playwright en Windows incluso al retirar los estilos personalizados. No se ha comprobado en Safari de un iPhone físico.
- [Motion](https://motion.dev/docs/react-layout-animations) ofrece transiciones compartidas mediante `layoutId`. En Corpus bastan las medidas de dos posiciones y una imagen temporal. Se evitó incorporar otra dependencia.
- [Tailwind](https://tailwindcss.com/docs/transition-property) ofrece utilidades CSS. El proyecto ya dispone de CSS Modules y necesita coordinar la posición antes y después del cambio de ruta.

`NavigationStage` usa [getSnapshotBeforeUpdate](https://react.dev/reference/react/Component#getsnapshotbeforeupdate) para medir el origen antes de desmontar la pantalla. Tras la restauración del desplazamiento mide el destino. Conserva los datos de hasta 32 entradas del historial y mantiene una sola lista virtual montada. Si la imagen o el destino no están disponibles, la navegación sigue funcionando. La imagen temporal ignora punteros y lectores de pantalla y desaparece al terminar, desplazarse, redimensionar o volver a navegar.

Al cambiar de pestaña, `NavigationStage` y `SectionPanel` conservan una copia temporal del contenido saliente en el mismo contenedor. La copia mantiene las dimensiones y la posición de los carruseles. Es inerte, permanece oculta a los lectores de pantalla y se elimina al terminar o interrumpir el movimiento.

En las páginas interiores, la copia queda debajo al entrar y se desliza por encima al volver. La barra principal permanece en su sitio. Si se abre una ficha desde una carátula, la imagen viaja sobre las dos páginas hasta su posición final en la ficha.

## Rendimiento y accesibilidad

Se compararon ocho idas y vueltas por recorrido tras calentar la caché, con datos locales y una ventana de 450 ms por cambio. La mediana mide el tiempo hasta detectar el destino en un fotograma. El p95 mide el intervalo entre fotogramas de `requestAnimationFrame` e incluye la primera espera. Son mediciones de Playwright en Windows, con emulación móvil en WebKit. No representan la velocidad de un teléfono físico.

| Motor | Recorrido | Mediana con movimiento | Mediana sin movimiento | p95 con movimiento | p95 sin movimiento |
| --- | --- | ---: | ---: | ---: | ---: |
| Chromium | Explorar ↔ ficha | 10 ms | 10 ms | 18 ms | 18 ms |
| Chromium | Perfil ↔ Ajustes | 9 ms | 10 ms | 18 ms | 18 ms |
| WebKit móvil | Explorar ↔ ficha | 32 ms | 40 ms | 44 ms | 34 ms |
| WebKit móvil | Perfil ↔ Ajustes | 41 ms | 45 ms | 175 ms | 47 ms |
| Firefox | Explorar ↔ ficha | 27 ms | 26 ms | 8 ms | 8 ms |
| Firefox | Perfil ↔ Ajustes | 25 ms | 24 ms | 19 ms | 8 ms |

El mayor coste se observó en la fluidez de las páginas completas en WebKit. En Perfil ↔ Ajustes se registraron 64 intervalos de más de 50 ms con movimiento y 16 sin él. El p95 de la compilación anterior a los cambios (`1b54ea0`) en este mismo recorrido fue de 45 ms. El resultado motivó el ajuste opcional. Para comparar, hay que usar el mismo motor, tamaño de pantalla y equipo.

En Ajustes → Apariencia, «Desactivar transiciones» se guarda localmente para cada usuario. La preferencia del sistema [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion) tiene prioridad. Las barras que controlan la duración de las historias y los destacados conservan sus tiempos de reproducción.

Las pruebas se pueden repetir con datos locales desde la raíz del proyecto.

```sh
npm run test:e2e -- motion.spec.ts
npm run test:performance -- navigation.spec.ts
```
