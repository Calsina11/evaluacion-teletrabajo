# Evaluación remota del puesto de teletrabajo

Prototipo web del Trabajo de Fin de Grado (Grau en Prevenció i Seguretat Integral, UAB) sobre ergonomía y condiciones ambientales en el teletrabajo.

La herramienta guía al teletrabajador paso a paso para recoger la información de su puesto sin que el técnico tenga que ir a su casa (art. 16 de la Ley 10/2021):

- **Cuestionario** por bloques (espacio, mesa, silla, pantalla, iluminación, ruido, ambiente térmico, seguridad, organización y salud), con la referencia normativa de cada pregunta.
- **Mediciones con el móvil o el ordenador**, procesadas en el propio dispositivo:
  - Sonómetro (LAeq con ponderación A, calibrable con un sonómetro).
  - Luxómetro aproximado con la cámara y un folio blanco (calibrable con un luxómetro).
  - Distancia ojos–pantalla con la webcam a partir del tamaño del iris (MediaPipe Face Landmarker).
  - Ángulos posturales en una foto lateral (MediaPipe Pose) y altura del borde de la pantalla.
  - Reflejos en la mesa y en la pantalla apagada.
  - Medidas de la mesa con un folio A4 como referencia (homografía) y detección de elementos (silla, monitor, portátil, teclado...).
- **Informe** con veredicto propuesto (apto / apto con mejoras / no apto), medios que debe facilitar la empresa, recomendaciones para el trabajador y un apartado confidencial para vigilancia de la salud.

## Privacidad

No hay servidor: nada sale del dispositivo. Las respuestas se guardan solo en el navegador (localStorage) y las fotos, el audio y el vídeo se analizan y se descartan.

## Valores de referencia

RD 488/1997 y Guía técnica de pantallas de visualización (INSST), RD 486/1997 (anexos I, III y IV), RD 842/2002, Ley 31/1995, Ley 10/2021, LOPDGDD (arts. 87–88).

## Uso

Es una web estática: se publica con GitHub Pages. La cámara y el micrófono necesitan HTTPS.

Para probarla en local: `python3 -m http.server` y abrir `http://localhost:8000`.

En la primera pantalla hay un botón para cargar un ejemplo ya relleno y ver directamente el informe.

## Fotos de ejemplo

Ver `img/ejemplos/LEEME.md`.

## Créditos

MediaPipe Tasks Vision (Google, licencia Apache 2.0), incluido en `vendor/mediapipe`.

> Prototipo académico de demostración. No sustituye la evaluación de riesgos realizada por un técnico de prevención.
