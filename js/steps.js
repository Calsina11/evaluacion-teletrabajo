// Definición de los pasos y preguntas. Cada pregunta lleva su referencia normativa o técnica.
import { pair, figure } from './illus.js';

const YN = 'yesno';

export const STEPS = [
  {
    id: 'inicio', title: 'Antes de empezar',
    html: `
      <p>Esta herramienta recoge información sobre tu puesto de teletrabajo para que el servicio de prevención pueda evaluarlo <b>sin ir a tu casa</b> (art. 16 de la Ley 10/2021).</p>
      <ul>
        <li>Tardarás unos <b>25 minutos</b>. Puedes parar y seguir después: las respuestas se guardan en este dispositivo.</li>
        <li>Necesitas: <b>un folio A4</b>, <b>una cinta métrica</b> y, si puedes, a alguien que te haga una foto.</li>
        <li>Hazlo a tu <b>hora habitual de trabajo</b> y en el sitio donde trabajas.</li>
      </ul>
      <div class="box priv"><b>Tu privacidad.</b> Las fotos, el audio y el vídeo se analizan en tu propio móvil y no se envían a ningún sitio. A la empresa solo le llega el resultado (apto, apto con mejoras o no apto) y el material que necesitas. Las preguntas de salud solo las ve el servicio de vigilancia de la salud.</div>
      <p class="demo">Prototipo de demostración para un Trabajo de Fin de Grado. No guarda nada en ningún servidor.</p>`,
    questions: [
      { id: 'consent', type: 'check', label: 'He leído la información y quiero continuar', required: true }
    ]
  },
  {
    id: 'puesto', title: 'Tu puesto', why: 'Sirve para saber cuánto tiempo pasas delante de la pantalla y con qué equipo.',
    questions: [
      { id: 'p_tarea', type: 'radio', label: '¿Qué tipo de trabajo haces?', options: [['oficina', 'Administrativo / oficina'], ['tecnico', 'Programación, diseño o análisis'], ['llamadas', 'Atención telefónica o videollamadas'], ['otro', 'Otro']] },
      { id: 'p_horas', type: 'number', label: 'Horas al día delante de la pantalla', unit: 'h', min: 0, max: 14, ref: 'RD 488/1997' },
      { id: 'p_pct', type: 'radio', label: '¿Qué parte de tu jornada teletrabajas?', options: [['menos30', 'Menos del 30 %'], ['mas30', 'Entre el 30 % y el 100 %']], ref: 'Ley 10/2021, art. 1' },
      { id: 'p_equipo', type: 'radio', label: '¿Con qué equipo trabajas?', options: [['portatil', 'Solo portátil'], ['portatil_monitor', 'Portátil con monitor externo'], ['sobremesa', 'Ordenador de sobremesa']] },
      { id: 'p_visita', type: YN, label: 'Si hiciera falta, ¿autorizarías una visita del técnico de prevención?', ref: 'Ley 10/2021, art. 16.2' }
    ]
  },
  {
    id: 'espacio', title: 'El espacio', why: 'Conocer el lugar de la casa donde trabajas y cómo está colocado.',
    html: `<p>Para la pregunta de la ventana, imagínate sentado en tu sitio mirando la pantalla.</p>`,
    questions: [
      { id: 'e_tipo', type: 'radio', label: '¿En qué estancia trabajas?', options: [['despacho', 'Despacho o habitación solo para trabajar'], ['dormitorio', 'Dormitorio'], ['salon', 'Salón o comedor'], ['cocina', 'Cocina'], ['otro', 'Otra']] },
      { id: 'e_exclusivo', type: YN, label: 'Durante tu jornada, ¿esa zona es solo para trabajar?', ref: 'INSST, orientaciones teletrabajo' },
      { id: 'e_puerta', type: YN, label: '¿Tiene una puerta que puedas cerrar?' },
      { id: 'e_superficie', type: 'number', label: 'Superficie aproximada de la estancia', unit: 'm²', min: 1, max: 100, optional: true },
      { id: 'e_espacio_silla', type: YN, label: '¿Puedes mover la silla hacia atrás y levantarte sin chocar con nada?', ref: 'RD 486/1997, anexo I' },
      { id: 'e_orden', type: YN, label: '¿La zona está ordenada y sin cables por el suelo donde pisas?', ref: 'RD 486/1997, anexo I' },
      { id: 'e_ventana', type: 'imgchoice', label: '¿Dónde queda la ventana cuando miras la pantalla?', ref: 'RD 488/1997, anexo 2.c', options: [['lateral', 'A un lado', 'ventana-lateral'], ['delante', 'Delante, detrás de la pantalla', 'ventana-delante'], ['detras', 'Detrás de mí', 'ventana-detras'], ['ninguna', 'No hay ventana', 'ventana-ninguna']] },
      { id: 'e_cortinas', type: YN, label: '¿La ventana tiene persiana o cortina que puedas regular?', ref: 'RD 488/1997, anexo 2.c', showIf: a => a.e_ventana && a.e_ventana !== 'ninguna' }
    ]
  },
  {
    id: 'postura', title: 'Foto lateral de tu puesto', why: 'Con una sola foto de lado calculamos automáticamente la altura de la mesa y del asiento, la distancia y la altura de la pantalla y los ángulos de tu postura.',
    html: `${pair('foto-lateral-bien', 'foto-lateral-mal', 'De lado, a 2–3 m, con el móvil en vertical a la altura de la mesa', 'Desde arriba o con el cuerpo cortado')}
      <ol class="steps-list"><li>Siéntate como trabajas normalmente, con las manos en el teclado.</li><li>Pide a alguien que te haga la foto de lado. Si estás solo, apoya el móvil en una estantería y usa el temporizador.</li><li>Que se vea todo: de los pies a la cabeza, la silla, la mesa y la pantalla.</li></ol>`,
    questions: [],
    widgets: ['posture']
  },
  {
    id: 'mesa', title: 'La mesa', why: 'Conocer el espacio de trabajo sobre la mesa y el material de la superficie.',
    questions: [
      { id: 'm_cabe', type: YN, label: '¿Te caben sobre la mesa la pantalla, el teclado, el ratón y los papeles sin que estén amontonados?', ref: 'RD 488/1997, anexo 1.d' },
      { id: 'm_piernas', type: YN, label: '¿Puedes meter las piernas debajo de la mesa y moverlas sin chocar con nada?', ref: 'RD 488/1997, anexo 1.d' },
      { id: 'm_espacio_teclado', type: YN, label: '¿Puedes apoyar las muñecas o antebrazos en la mesa delante del teclado?', ref: 'RD 488/1997, anexo 1.c' },
      { id: 'm_mate', type: 'radio', label: '¿Cómo es la superficie de la mesa?', ref: 'RD 488/1997, anexo 1.d', options: [['mate', 'De madera, laminado o similar sin brillo'], ['brillante', 'De cristal, lacada o con brillo'], ['nose', 'No lo sé']] },
      { id: 'm_altura', type: 'number', label: 'Altura de la mesa', unit: 'cm', min: 40, max: 120, optional: true, auto: true, ref: 'Recomendado 70–75 cm', hint: 'Se calcula sola con tu foto lateral. Solo tienes que tocarla si quieres corregirla.' }
    ],
    widgets: ['glareDesk']
  },
  {
    id: 'silla', title: 'La silla', why: 'Conocer qué ajustes tiene tu silla.',
    questions: [
      { id: 's_altura_reg', type: YN, label: '¿Se puede regular la altura del asiento?', ref: 'RD 488/1997, anexo 1.e' },
      { id: 's_respaldo_reg', type: YN, label: '¿El respaldo se puede reclinar y subir o bajar?', ref: 'RD 488/1997, anexo 1.e' },
      { id: 's_lumbar', type: YN, label: '¿Tiene apoyo para la zona lumbar?' },
      { id: 's_ruedas', type: YN, label: '¿Tiene base de 5 ruedas o patas?', ref: 'Estabilidad, RD 488/1997' },
      { id: 's_reposabrazos', type: YN, label: '¿Tiene reposabrazos?' },
      { id: 's_transpirable', type: YN, label: '¿El tapizado es transpirable (tela o malla)?' },
      { id: 's_asiento_alt', type: 'number', label: 'Altura del asiento', unit: 'cm', min: 20, max: 80, optional: true, auto: true, ref: 'Regulable entre 35 y 50 cm', hint: 'Se calcula sola con tu foto lateral.' },
      { id: 's_pies', type: YN, label: 'Sentado como trabajas, ¿tienes los pies apoyados en el suelo?', ref: 'RD 488/1997: reposapiés si se necesita' }
    ]
  },
  {
    id: 'pantalla', title: 'Pantalla, teclado y ratón', why: 'Conocer tu equipo y cómo está colocada la pantalla.',
    questions: [
      { id: 'pa_orientable', type: YN, label: '¿Puedes girar e inclinar la pantalla?', ref: 'RD 488/1997, anexo 1.b' },
      { id: 'pa_brillo', type: YN, label: '¿Puedes ajustar fácilmente el brillo y el contraste?', ref: 'RD 488/1997, anexo 1.b' },
      { id: 'pa_estable', type: YN, label: '¿La imagen es estable, sin parpadeos?', ref: 'RD 488/1997, anexo 1.b' },
      
      { id: 'pa_teclado_ext', type: YN, label: '¿Usas un teclado independiente del portátil?', ref: 'RD 488/1997, anexo 1.c', showIf: a => a.p_equipo === 'portatil' || a.p_equipo === 'portatil_monitor' },
      { id: 'pa_raton_ext', type: YN, label: '¿Usas un ratón externo?', showIf: a => a.p_equipo === 'portatil' || a.p_equipo === 'portatil_monitor' },
      { id: 'pa_soporte', type: YN, label: '¿Tienes un soporte que eleve el portátil?', showIf: a => a.p_equipo === 'portatil' },
      { id: 'pa_dist', type: 'number', label: 'Distancia de los ojos a la pantalla', unit: 'cm', min: 15, max: 150, optional: true, auto: true, ref: 'Mínimo 40 cm', hint: 'Se calcula sola con la foto lateral o con la webcam.' }
    ],
    widgets: ['faceDistance', 'glareScreen']
  },
  {
    id: 'iluminacion', title: 'Iluminación', why: 'Medir la luz que llega a tu mesa.',
    html: `${pair('luz-bien', 'luz-mal', 'Folio donde apoyas las manos, móvil encima sin hacer sombra', 'El móvil tapa la luz y hace sombra')}`,
    questions: [
      { id: 'i_lux_m', type: 'number', label: 'Nivel de luz por la mañana', unit: 'lux', min: 0, max: 100000, auto: true, ref: 'Recomendado ≥ 500 lux', hint: 'Se rellena con la medición, o escribe el valor de un luxómetro.' },
      { id: 'i_lux_t', type: 'number', label: 'Nivel de luz por la tarde', unit: 'lux', min: 0, max: 100000, optional: true, auto: true },
      { id: 'i_natural', type: YN, label: '¿Entra luz natural en la estancia?' },
      { id: 'i_artificial', type: YN, label: '¿Hay una luz general en el techo que ilumine toda la estancia?' },
      { id: 'i_flexo', type: YN, label: '¿Tienes una lámpara de mesa (flexo) para leer documentos?' },
      { id: 'i_deslumbra', type: YN, label: '¿Te deslumbra alguna luz o ventana mientras trabajas?', invert: true, ref: 'RD 488/1997, anexo 2.b' }
    ],
    widgets: ['light']
  },
  {
    id: 'ruido', title: 'Ruido', why: 'Medir el ruido que hay mientras trabajas.',
    html: `${figure('movil-ruido', '')}<p>Deja el móvil sobre la mesa y sigue trabajando como siempre. No hables cerca del móvil durante la medición.</p>`,
    questions: [
      { id: 'r_laeq', type: 'number', label: 'Nivel de ruido medido (LAeq)', unit: 'dB(A)', min: 20, max: 110, auto: true, ref: 'Recomendado ≤ 55 dB(A), guía técnica PVD', hint: 'Se rellena con la medición.' },
      { id: 'r_fuentes', type: 'multi', label: '¿De dónde viene el ruido? (puedes marcar varias)', options: [['trafico', 'Tráfico'], ['vecinos', 'Vecinos'], ['convivientes', 'Personas de casa'], ['obras', 'Obras'], ['equipos', 'Aparatos (lavadora, aire...)'], ['ninguna', 'No hay ruido destacable']] },
      { id: 'r_molesta', type: 'scale', label: '¿Cuánto te molesta el ruido para concentrarte?', min: 1, max: 5, labels: ['Nada', 'Muchísimo'] },
      { id: 'r_llamadas', type: YN, label: '¿El ruido te impide hacer llamadas o videollamadas con normalidad?', invert: true }
    ],
    widgets: ['noise']
  },
  {
    id: 'termico', title: 'Temperatura y humedad', why: 'Conocer la temperatura y la humedad de la estancia.',
    html: `<p>El móvil no puede medir la temperatura. Usa un termómetro o termohigrómetro (la empresa te lo puede facilitar) o indica lo que marca el termostato.</p>`,
    questions: [
      { id: 't_temp', type: 'number', label: 'Temperatura actual en la estancia', unit: '°C', min: 0, max: 45, ref: 'RD 486/1997, anexo III' },
      { id: 't_hum', type: 'number', label: 'Humedad relativa (si la sabes)', unit: '%', min: 5, max: 100, optional: true, ref: '30–70 %' },
      { id: 't_calef', type: YN, label: '¿La estancia tiene calefacción?' },
      { id: 't_aire', type: YN, label: '¿Tiene aire acondicionado o ventilador?' },
      { id: 't_ventila', type: YN, label: '¿Puedes ventilar abriendo una ventana?' },
      { id: 't_inv', type: 'radio', label: 'En invierno, en esa estancia estás...', options: [['frio', 'Con frío'], ['bien', 'Bien'], ['calor', 'Con calor']] },
      { id: 't_ver', type: 'radio', label: 'En verano, en esa estancia estás...', options: [['frio', 'Con frío'], ['bien', 'Bien'], ['calor', 'Con calor']] }
    ]
  },
  {
    id: 'seguridad', title: 'Seguridad del espacio', why: 'Conocer el estado de la instalación y de los pasos.',
    questions: [
      { id: 'sg_enchufes', type: YN, label: '¿Hay enchufes suficientes cerca, sin regletas conectadas unas a otras?', ref: 'RD 842/2002 (REBT)' },
      { id: 'sg_instal', type: YN, label: '¿La instalación está en buen estado (sin cables pelados, enchufes sueltos o chispazos)?', ref: 'RD 842/2002 (REBT)' },
      { id: 'sg_paso', type: YN, label: '¿El camino hasta la salida de la vivienda está libre?', ref: 'Ley 31/1995, art. 20' },
      { id: 'sg_luz_paso', type: YN, label: '¿Pasillos y escaleras están bien iluminados?', ref: 'RD 486/1997, anexo IV' },
      { id: 'sg_detector', type: YN, label: '¿Tienes detector de humo en casa?', optional: true }
    ]
  },
  {
    id: 'organizacion', title: 'Organización del trabajo', why: 'Conocer cómo se organiza tu jornada en casa.',
    questions: [
      { id: 'o_cargo', type: 'radio', label: 'Durante tu jornada, ¿hay en casa personas a tu cargo?', options: [['no', 'No'], ['menores', 'Menores'], ['dependientes', 'Personas mayores o dependientes'], ['ambos', 'Ambos']], ref: 'Ley 10/2021 (conciliación)' },
      { id: 'o_cargo_horario', type: YN, label: '¿Tienes que atenderlas mientras trabajas?', invert: true, showIf: a => a.o_cargo && a.o_cargo !== 'no' },
      { id: 'o_interrup', type: 'radio', label: '¿Con qué frecuencia te interrumpen mientras trabajas?', options: [['nunca', 'Casi nunca'], ['alguna', 'Alguna vez al día'], ['frecuentes', 'Muchas veces al día'], ['continuas', 'Continuamente']] },
      { id: 'o_pausas', type: YN, label: '¿Haces pausas a lo largo de la jornada?', ref: 'RD 488/1997, art. 3.4' },
      { id: 'o_desconexion', type: YN, label: '¿Puedes desconectar al acabar la jornada, sin mensajes ni llamadas?', ref: 'Ley 10/2021, art. 18; LOPDGDD, art. 88' },
      { id: 'o_aislamiento', type: 'scale', label: '¿Te sientes aislado de tu equipo?', min: 1, max: 5, labels: ['Nada', 'Mucho'] },
      { id: 'o_dp1', type: 'scale', label: 'Cuando estás trabajando, ¿piensas en las tareas de casa o familiares?', min: 1, max: 5, labels: ['Nunca', 'Siempre'], ref: 'Dimensión "doble presencia" (CoPsoQ-istas21)' },
      { id: 'o_dp2', type: 'scale', label: '¿Hay momentos en que necesitarías estar en casa y en el trabajo a la vez?', min: 1, max: 5, labels: ['Nunca', 'Siempre'], ref: 'Dimensión "doble presencia" (CoPsoQ-istas21)' }
    ]
  },
  {
    id: 'salud', title: 'Salud (confidencial)', why: 'Estas respuestas solo las ve el servicio de vigilancia de la salud, nunca la empresa (art. 22.4 de la Ley 31/1995). Son voluntarias.',
    questions: [
      { id: 'h_zonas', type: 'multi', optional: true, label: 'En los últimos 12 meses, ¿has tenido molestias en alguna de estas zonas?', ref: 'Basado en el Cuestionario Nórdico (Kuorinka)', options: [['cuello', 'Cuello'], ['hombros', 'Hombros'], ['dorsal', 'Espalda alta'], ['lumbar', 'Zona lumbar'], ['munecas', 'Codos, muñecas o manos'], ['piernas', 'Piernas'], ['ninguna', 'Ninguna']] },
      { id: 'h_impide', type: YN, optional: true, invert: true, label: '¿Esas molestias te han impedido trabajar alguna vez?', showIf: a => Array.isArray(a.h_zonas) && a.h_zonas.length && !a.h_zonas.includes('ninguna') },
      { id: 'h_visual', type: 'multi', optional: true, label: 'Al acabar la jornada, ¿notas alguno de estos síntomas?', ref: 'Basado en el CVS-Q (Seguí et al., 2015)', options: [['secos', 'Ojos secos o picor'], ['borrosa', 'Visión borrosa'], ['cabeza', 'Dolor de cabeza'], ['pesadez', 'Pesadez de ojos'], ['ninguno', 'Ninguno']] }
    ]
  },
  { id: 'informe', title: 'Resultado', questions: [] }
];
