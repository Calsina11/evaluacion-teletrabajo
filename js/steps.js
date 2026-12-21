// Definición de los pasos y preguntas. Cada pregunta lleva su referencia normativa o técnica.
import { pair, figure } from './illus.js';

const YN = 'yesno';
// una toma del recorrido no se ha podido hacer (o no se ha hecho)
const falta = (m, id) => !(m && m.rec && m.rec[id] && m.rec[id].hecho);

export const STEPS = [
  {
    id: 'inicio', title: 'Qué vas a hacer',
    html: `
      <p>Vamos a revisar tu puesto de teletrabajo <b>sin que nadie tenga que ir a tu casa</b>. Son unos <b>10 minutos</b> en tres partes:</p>
      <ol class="plan">
        <li><b>Prepárate</b> (1 min). Coge el móvil y <b>un folio o una libreta de tamaño A4</b>, mejor de color (mira abajo). Antes de empezar le harás una foto para que la cámara sepa qué buscar. Ponte en el sitio donde trabajas, a tu hora habitual, con las luces y persianas como las tienes siempre. Deja el ordenador encendido.</li>
        <li><b>Recorrido con la cámara y preguntas por voz</b> (4–5 min). Una voz te irá guiando en 5 tomas y, entre toma y toma, te hará algunas preguntas: contesta hablando, con tus palabras (o tocando la respuesta). Cada toma se hace sola cuando la imagen es buena.</li>
        <li><b>Unas preguntas cortas</b> (3 min) que se contestan tocando.</li>
      </ol>
      <h3>El folio o la libreta</h3>
      <div class="folio-marco">
        ${figure('folio-marco')}
        <div>
          <p>Nos sirve de regla, por eso tiene que ser <b>tamaño A4</b> (29,7 × 21 cm). Tiene que distinguirse bien de tu mesa:</p>
          <ul>
            <li><b>Lo más fácil:</b> una <b>libreta o un folio de color</b> (verde, azul, rojo…) que no se parezca a tu mesa.</li>
            <li><b>Folio blanco con marco, si tienes impresora:</b> imprime la plantilla a tamaño real (100 %). <a class="btn sec small" href="plantilla.html" target="_blank" rel="noopener">🖨️ Abrir la plantilla</a></li>
            <li><b>Folio blanco con marco, sin impresora:</b> con un <b>rotulador negro gordo</b> (un boli es demasiado fino), pinta un recuadro a <b>1 cm del borde</b> por los cuatro lados, con un trazo de unos 5 mm. Mejor con regla, que las líneas queden rectas y cerradas en las esquinas.</li>
          </ul>
        </div>
      </div>
      <h3>Las 5 tomas</h3>
      <div class="tomas-ej">
        ${figure('toma-arriba', '1. La mesa desde arriba. Folio apaisado pegado al borde de la mesa, delante del teclado. Ponte de pie detrás de la silla y enfoca hacia abajo.')}
        ${figure('toma-vista', '2. Desde tu silla. Siéntate como trabajas, sujeta el móvil a la altura de los ojos y apunta al borde de arriba de la pantalla.')}
        ${figure('toma-vuelta', '3. Una vuelta. Sin moverte de tu sitio, con el móvil delante de los ojos, gira despacio hasta dar una vuelta entera. Así vemos dónde están las ventanas.')}
        ${figure('toma-altura', '4. La altura de la mesa. Pon el folio de pie contra una pata de la mesa, tocando el suelo, y enfoca de lado para que se vea el tablero.')}
        ${figure('toma-silla', '5. La silla. Apártala un poco y enfócala entera de lado, con las ruedas o patas.')}
      </div>
      <div class="box"><b>Para que salga bien:</b> buena luz, el folio con el marco bien visible, sin sombras ni nada encima, el móvil quieto un segundo en cada toma, y que no haya nadie más hablando cerca (también medimos el ruido). Contesta corto y claro: «un siete», «casi todos los días», «el cuello y las muñecas».</div>
      <div class="box priv"><b>Tu privacidad.</b> Las imágenes, el sonido y tu voz se analizan en tu propio móvil y no se guardan ni se envían: de lo que dices solo se guarda la respuesta (por ejemplo, «cuello, 6 de 10»). A la empresa solo le llega el resultado (apto, apto con mejoras o no apto) y el material que necesitas. Las preguntas de salud solo las ve el servicio de vigilancia de la salud.</div>
      <p class="demo">Prototipo de demostración para un Trabajo de Fin de Grado. No guarda nada en ningún servidor.</p>`,
    questions: [
      { id: 'consent', type: 'check', label: 'Lo he entendido y quiero empezar', required: true }
    ]
  },
  {
    id: 'recorrido', title: 'Recorrido con la cámara', why: 'Sigue las indicaciones de la voz. Las medidas se hacen solas.',
    questions: [],
    widgets: ['recorrido']
  },
  {
    id: 'faltan', title: 'Completa lo que no se ha podido medir', skipIfEmpty: true,
    why: 'Alguna toma no ha salido. Puedes volver atrás y repetirla con la cámara, o contestarlo aquí a mano.',
    questions: [
      { id: 'm_teclado_cm', type: 'number', label: '¿Cuántos centímetros hay desde el borde de la mesa hasta el teclado?', unit: 'cm', min: 0, max: 80, showIf: (a, m) => falta(m, 'arriba') },
      { id: 'pa_dist', type: 'number', label: 'Sentado como trabajas, ¿a cuántos centímetros quedan tus ojos de la pantalla?', unit: 'cm', min: 15, max: 150, showIf: (a, m) => falta(m, 'arriba') },
      { id: 'pa_teclado_ext', type: YN, label: '¿Usas un teclado aparte, no el del portátil?', showIf: (a, m) => falta(m, 'arriba') && a.p_equipo !== 'sobremesa' },
      { id: 'pa_raton_ext', type: YN, label: '¿Usas un ratón aparte?', showIf: (a, m) => falta(m, 'arriba') },
      { id: 'pa_altura', type: 'radio', label: 'Sentado como trabajas, el borde de arriba de la pantalla queda…', options: [['ojos', 'A la altura de los ojos o un poco por debajo'], ['muy', 'Bastante por debajo: tengo que bajar la cabeza'], ['encima', 'Por encima de los ojos']], showIf: (a, m) => falta(m, 'silla_vista') },
      { id: 'm_altura', type: 'number', label: 'Altura de la mesa, del suelo al tablero', unit: 'cm', min: 40, max: 120, showIf: (a, m) => falta(m, 'altura') },
      { id: 's_ruedas', type: YN, label: '¿La silla tiene 5 ruedas o patas?', showIf: (a, m) => falta(m, 'silla') },
      { id: 's_altura_reg', type: YN, label: '¿Se puede subir y bajar el asiento?', showIf: (a, m) => falta(m, 'silla') },
      { id: 's_reposabrazos', type: YN, label: '¿Tiene reposabrazos?', showIf: (a, m) => falta(m, 'silla') },
      { id: 's_lumbar', type: YN, label: '¿El respaldo tiene apoyo para la zona lumbar?', showIf: (a, m) => falta(m, 'silla') }
    ]
  },
  {
    id: 'tu_puesto', title: 'Tu puesto y tu jornada', why: 'Unas preguntas cortas para completar lo que no se ve en la cámara.',
    questions: [
      { id: 'p_horas', type: 'number', label: '¿Cuántas horas al día pasas delante de la pantalla?', unit: 'h', min: 0, max: 14, ref: 'RD 488/1997', showIf: (a, m) => !(m && m.voz && m.voz.horas !== undefined) },
      { id: 'p_pct', type: 'radio', label: '¿Qué parte de tu jornada teletrabajas?', options: [['menos30', 'Menos del 30 %'], ['mas30', 'Entre el 30 % y el 100 %']], ref: 'Ley 10/2021, art. 1' },
      { id: 'p_equipo', type: 'radio', showIf: a => !a._equipo_auto, label: '¿Con qué equipo trabajas?', options: [['portatil', 'Solo portátil'], ['portatil_monitor', 'Portátil con monitor externo'], ['sobremesa', 'Ordenador de sobremesa']] },
      { id: 'e_tipo', type: 'radio', label: '¿En qué estancia trabajas?', options: [['despacho', 'Despacho o habitación solo para trabajar'], ['dormitorio', 'Dormitorio'], ['salon', 'Salón o comedor'], ['cocina', 'Cocina'], ['otro', 'Otra']] },
      { id: 'e_exclusivo', type: YN, label: 'Durante tu jornada, ¿esa zona es solo para trabajar?', ref: 'INSST, orientaciones teletrabajo' },
      { id: 'e_ventana', type: 'imgchoice', label: '¿Dónde queda la ventana cuando miras la pantalla?', ref: 'RD 488/1997, anexo 2.c', showIf: a => !a._ventana_auto, options: [['lateral', 'A un lado', 'ventana-lateral'], ['delante', 'Delante, detrás de la pantalla', 'ventana-delante'], ['detras', 'Detrás de mí', 'ventana-detras'], ['ninguna', 'No hay ventana', 'ventana-ninguna']] },
      { id: 'o_cargo', type: 'radio', label: 'Durante tu jornada, ¿hay en casa personas a tu cargo?', options: [['no', 'No'], ['menores', 'Menores'], ['dependientes', 'Personas mayores o dependientes'], ['ambos', 'Ambos']], ref: 'Ley 10/2021 (conciliación)' },
      { id: 'o_cargo_horario', type: YN, label: '¿Tienes que atenderlas mientras trabajas?', invert: true, showIf: a => a.o_cargo && a.o_cargo !== 'no' },
      { id: 'o_interrup', type: 'radio', label: '¿Con qué frecuencia te interrumpen mientras trabajas?', options: [['nunca', 'Casi nunca'], ['alguna', 'Alguna vez al día'], ['frecuentes', 'Muchas veces al día'], ['continuas', 'Continuamente']] },
      { id: 'o_pausas', type: YN, label: '¿Haces pausas a lo largo de la jornada?', ref: 'RD 488/1997, art. 3.4' },
      { id: 'o_desconexion', type: YN, label: '¿Puedes desconectar al acabar la jornada, sin mensajes ni llamadas?', ref: 'Ley 10/2021, art. 18; LOPDGDD, art. 88' },
      { id: 'o_dp1', type: 'scale', label: 'Cuando estás trabajando, ¿piensas en las tareas de casa o familiares?', min: 1, max: 5, labels: ['Nunca', 'Siempre'], ref: 'Dimensión "doble presencia" (CoPsoQ-istas21)' },
      { id: 'p_visita', type: YN, label: 'Si hiciera falta, ¿autorizarías una visita del técnico de prevención?', ref: 'Ley 10/2021, art. 16.2' }
    ]
  },
  {
    id: 'como_notas', title: 'Cómo lo notas', why: 'Lo que la cámara y el micrófono no pueden saber: cómo lo vives tú.',
    questions: [
      { id: 'i_deslumbra', type: YN, label: '¿Te molesta alguna luz o ventana mientras trabajas?', invert: true, ref: 'RD 488/1997, anexo 2.b' },
      { id: 'i_flexo', type: YN, label: '¿Tienes una lámpara de mesa para leer documentos?' },
      { id: 'pa_estable', type: YN, label: '¿La imagen de la pantalla se ve estable, sin parpadeos?', ref: 'RD 488/1997, anexo 1.b' },
      { id: 'm_piernas', type: YN, label: '¿Puedes mover las piernas debajo de la mesa sin chocar?', ref: 'RD 488/1997, anexo 1.d' },
      { id: 's_pies', type: YN, label: 'Sentado como trabajas, ¿tienes los pies apoyados en el suelo?', ref: 'RD 488/1997, anexo 1.e', showIf: (a, m) => !(m && m.voz && m.voz.pies) },
      { id: 'e_espacio_silla', type: YN, label: '¿Puedes echar la silla atrás y levantarte sin chocar con nada?', ref: 'RD 486/1997, anexo I' },
      { id: 'r_molesta', type: 'scale', label: '¿Cuánto te molesta el ruido para concentrarte?', min: 1, max: 5, labels: ['Nada', 'Muchísimo'] },
      { id: 'r_llamadas', type: YN, label: '¿El ruido te impide hacer llamadas o videollamadas con normalidad?', invert: true },
      { id: 't_inv', type: 'radio', label: 'En invierno, en esa estancia estás...', options: [['frio', 'Con frío'], ['bien', 'Bien'], ['calor', 'Con calor']] },
      { id: 't_ver', type: 'radio', label: 'En verano, en esa estancia estás...', options: [['frio', 'Con frío'], ['bien', 'Bien'], ['calor', 'Con calor']] },
      { id: 't_ventila', type: YN, label: '¿Puedes ventilar abriendo una ventana?' },
      { id: 'sg_instal', type: YN, label: '¿Los enchufes y cables de tu zona están en buen estado y sin regletas encadenadas?', ref: 'RD 842/2002 (REBT)' }
    ]
  },
  {
    id: 'salud', title: 'Salud (confidencial)', why: 'Estas respuestas solo las ve el servicio de vigilancia de la salud, nunca la empresa (art. 22.4 de la Ley 31/1995). Son voluntarias.',
    questions: [
      { id: 'h_zonas', type: 'multi', optional: true, label: 'En los últimos 12 meses, ¿has tenido molestias en alguna de estas zonas?', showIf: a => !a.h_voz, ref: 'Basado en el Cuestionario Nórdico (Kuorinka)', options: [['cuello', 'Cuello'], ['hombros', 'Hombros'], ['dorsal', 'Espalda alta'], ['lumbar', 'Zona lumbar'], ['munecas', 'Codos, muñecas o manos'], ['piernas', 'Piernas'], ['ninguna', 'Ninguna']] },
      { id: 'h_impide', type: YN, optional: true, invert: true, label: '¿Esas molestias te han impedido trabajar alguna vez?', showIf: a => !a.h_voz && Array.isArray(a.h_zonas) && a.h_zonas.length && !a.h_zonas.includes('ninguna') },
      { id: 'h_visual', type: 'multi', optional: true, label: 'Al acabar la jornada, ¿notas alguno de estos síntomas?', ref: 'Basado en el CVS-Q (Seguí et al., 2015)', options: [['secos', 'Ojos secos o picor'], ['borrosa', 'Visión borrosa'], ['cabeza', 'Dolor de cabeza'], ['pesadez', 'Pesadez de ojos'], ['ninguno', 'Ninguno']] }
    ]
  },
  { id: 'informe', title: 'Resultado', questions: [] }
];
