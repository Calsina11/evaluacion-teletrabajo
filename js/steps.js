// Definición de los pasos y preguntas. Cada pregunta lleva su referencia normativa o técnica.
import { pair, figure } from './illus.js';

const YN = 'yesno';

export const STEPS = [
  {
    id: 'inicio', title: 'Antes de empezar',
    html: `
      <p>Esta herramienta recoge información sobre tu puesto de teletrabajo para que el servicio de prevención pueda evaluarlo <b>sin ir a tu casa</b> (art. 16 de la Ley 10/2021).</p>
      <ul>
        <li>Tardarás unos <b>10 minutos</b>: un recorrido con la cámara del móvil de un minuto y unas preguntas sobre ti y tu jornada.</li>
        <li>Solo necesitas <b>un folio A4 blanco</b>. Puedes parar y seguir después con tu código.</li>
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
    id: 'recorrido', title: 'Recorrido con la cámara', why: 'En un minuto la cámara mide tu puesto: mesa, teclado, pantalla, silla, luz y ruido. No se guarda ninguna imagen.',
    questions: [],
    widgets: ['recorrido']
  },
  {
    id: 'postura', title: 'Extra: tu postura (opcional)', why: 'Si alguien te puede ayudar o puedes apoyar el móvil a tu lado, analizamos también tu postura al trabajar.',
    questions: [],
    widgets: ['posture']
  },
  {
    id: 'revisar', title: 'Revisa lo detectado', why: 'Esto es lo que ha detectado la cámara. Solo tienes que tocar algo si no es correcto o no se ha podido detectar.',
    questions: [
      { id: 'm_altura', type: 'number', label: 'Altura de la mesa', unit: 'cm', min: 40, max: 120, auto: true, ref: 'Recomendado 70–75 cm' },
      { id: 's_asiento_alt', type: 'number', label: 'Altura del asiento', unit: 'cm', min: 20, max: 80, auto: true, ref: 'Regulable entre 35 y 50 cm' },
      { id: 'pa_dist', type: 'number', label: 'Distancia de los ojos a la pantalla', unit: 'cm', min: 15, max: 150, auto: true, ref: 'Mínimo 40 cm' },
      { id: 'm_espacio_teclado', type: YN, auto: true, label: 'Espacio delante del teclado para apoyar las manos', ref: 'RD 488/1997, anexo 1.c' },
      { id: 'pa_teclado_ext', type: YN, auto: true, label: 'Teclado independiente de la pantalla', ref: 'RD 488/1997, anexo 1.c', showIf: a => a.p_equipo !== 'sobremesa' },
      { id: 'pa_raton_ext', type: YN, auto: true, label: 'Ratón externo', showIf: a => a.p_equipo !== 'sobremesa' },
      { id: 'pa_soporte', type: YN, auto: true, label: 'Soporte que eleva el portátil', showIf: a => a.p_equipo === 'portatil' },
      { id: 'pa_orientable', type: YN, auto: true, label: 'Pantalla orientable e inclinable', ref: 'RD 488/1997, anexo 1.b' },
      { id: 's_ruedas', type: YN, auto: true, label: 'Silla con base de 5 ruedas o patas', ref: 'RD 488/1997, anexo 1.e' },
      { id: 's_altura_reg', type: YN, auto: true, label: 'Altura del asiento regulable', ref: 'RD 488/1997, anexo 1.e' },
      { id: 's_respaldo_reg', type: YN, auto: true, label: 'Respaldo regulable', ref: 'RD 488/1997, anexo 1.e' },
      { id: 's_lumbar', type: YN, auto: true, label: 'Apoyo lumbar' },
      { id: 's_reposabrazos', type: YN, auto: true, label: 'Reposabrazos' },
      { id: 's_reposabrazos_reg', type: YN, auto: true, label: 'Reposabrazos regulables', showIf: a => a.s_reposabrazos === 'si' },
      { id: 's_transpirable', type: YN, auto: true, label: 'Tapizado transpirable (tela o malla)' },
      { id: 'i_lux_m', type: 'number', label: 'Luz sobre la mesa', unit: 'lux', min: 0, max: 100000, auto: true, ref: 'Recomendado ≥ 500 lux' },
      { id: 'r_laeq', type: 'number', label: 'Ruido de fondo', unit: 'dB(A)', min: 20, max: 110, auto: true, ref: 'Recomendado ≤ 55 dB(A)' }
    ]
  },
  {
    id: 'iluminacion', title: 'Luz y comodidad', why: 'Cómo notas la luz y tu puesto en el día a día.',
    questions: [
      { id: 'i_natural', type: YN, label: '¿Entra luz natural en la estancia?' },
      { id: 'i_artificial', type: YN, label: '¿Hay una luz general en el techo que ilumine toda la estancia?' },
      { id: 'i_flexo', type: YN, label: '¿Tienes una lámpara de mesa para leer documentos?' },
      { id: 'i_deslumbra', type: YN, label: '¿Te molesta alguna luz o ventana mientras trabajas?', invert: true, ref: 'RD 488/1997, anexo 2.b' },
      { id: 'pa_estable', type: YN, label: '¿La imagen de la pantalla se ve estable, sin parpadeos?', ref: 'RD 488/1997, anexo 1.b' },
      { id: 'm_cabe', type: YN, label: '¿Te caben sobre la mesa todas tus cosas de trabajo sin que estén amontonadas?', ref: 'RD 488/1997, anexo 1.d' },
      { id: 'm_piernas', type: YN, label: '¿Puedes mover las piernas debajo de la mesa sin chocar?', ref: 'RD 488/1997, anexo 1.d' },
      { id: 's_pies', type: YN, label: 'Sentado como trabajas, ¿tienes los pies apoyados en el suelo?', ref: 'RD 488/1997, anexo 1.e' }
    ]
  },
  {
    id: 'ruido', title: 'Ruido', why: 'Cómo te afecta el ruido mientras trabajas.',
    questions: [
      { id: 'r_fuentes', type: 'multi', label: '¿De dónde viene el ruido que notas? (puedes marcar varias)', options: [['trafico', 'Tráfico'], ['vecinos', 'Vecinos'], ['convivientes', 'Personas de casa'], ['obras', 'Obras'], ['equipos', 'Aparatos (lavadora, aire...)'], ['ninguna', 'No hay ruido destacable']] },
      { id: 'r_molesta', type: 'scale', label: '¿Cuánto te molesta el ruido para concentrarte?', min: 1, max: 5, labels: ['Nada', 'Muchísimo'] },
      { id: 'r_llamadas', type: YN, label: '¿El ruido te impide hacer llamadas o videollamadas con normalidad?', invert: true }
    ]
  },
  {
    id: 'termico', title: 'Temperatura', why: 'Cómo notas la temperatura de la estancia.',
    questions: [
      { id: 't_temp', type: 'number', label: 'Si tienes termómetro o termostato, ¿qué temperatura marca ahora?', unit: '°C', min: 0, max: 45, optional: true, ref: 'RD 486/1997, anexo III' },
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
