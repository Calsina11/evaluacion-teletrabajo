// Definición de los pasos y preguntas. Cada pregunta lleva su referencia normativa o técnica.
import { pair, figure } from './illus.js';

const YN = 'yesno';

export const STEPS = [
  {
    id: 'inicio', title: 'Qué vas a hacer',
    html: `
      <p>Vamos a revisar tu puesto de teletrabajo <b>sin que nadie tenga que ir a tu casa</b>. Son unos <b>10 minutos</b> en tres partes:</p>
      <ol class="plan">
        <li><b>Prepárate</b> (1 min). Coge el móvil y <b>un folio A4 blanco</b>. Ponte en el sitio donde trabajas, a tu hora habitual, con las luces y persianas como las tienes siempre. Deja el ordenador encendido.</li>
        <li><b>Recorrido con la cámara</b> (1–2 min). Una voz te irá guiando en 4 tomas. No hace falta pulsar nada: cada toma se hace sola cuando la imagen es buena. Si una no sale, puedes saltarla.</li>
        <li><b>Unas preguntas cortas</b> (5 min) sobre cómo te encuentras en tu puesto y en tu jornada.</li>
      </ol>
      <h3>Las 4 tomas</h3>
      <div class="tomas-ej">
        ${figure('toma-arriba', '1. La mesa desde arriba. Folio apaisado pegado al borde de la mesa, delante del teclado. Ponte de pie detrás de la silla y enfoca hacia abajo.')}
        ${figure('toma-vista', '2. Desde tu silla. Siéntate como trabajas, sujeta el móvil a la altura de los ojos y apunta al borde de arriba de la pantalla.')}
        ${figure('toma-altura', '3. La altura de la mesa. Pon el folio de pie contra una pata de la mesa, tocando el suelo, y enfoca de lado para que se vea el tablero.')}
        ${figure('toma-silla', '4. La silla. Apártala un poco y enfócala entera de lado, con las ruedas o patas.')}
      </div>
      <div class="box"><b>Para que salga bien:</b> buena luz, el folio sin sombras ni nada encima, el móvil quieto un segundo en cada toma y silencio mientras grabas (también medimos el ruido).</div>
      <div class="box priv"><b>Tu privacidad.</b> Las imágenes y el sonido se analizan en tu propio móvil y no se guardan ni se envían. A la empresa solo le llega el resultado (apto, apto con mejoras o no apto) y el material que necesitas. Las preguntas de salud solo las ve el servicio de vigilancia de la salud.</div>
      <p class="demo">Prototipo de demostración para un Trabajo de Fin de Grado. No guarda nada en ningún servidor.</p>`,
    questions: [
      { id: 'consent', type: 'check', label: 'Lo he entendido y quiero empezar', required: true }
    ]
  },
  {
    id: 'recorrido', title: 'Recorrido con la cámara', why: 'Sigue las indicaciones de la voz. Al terminar verás lo que se ha detectado.',
    questions: [],
    widgets: ['recorrido']
  },
  {
    id: 'revisar', title: 'Revisa lo detectado', why: 'Esto es lo que ha medido la cámara. Toca algo solo si no es correcto o no se ha podido detectar.',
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
    id: 'tu_puesto', title: 'Tu puesto y tu jornada', why: 'Unas preguntas cortas para completar lo que no se ve en la cámara.',
    questions: [
      { id: 'p_horas', type: 'number', label: '¿Cuántas horas al día pasas delante de la pantalla?', unit: 'h', min: 0, max: 14, ref: 'RD 488/1997' },
      { id: 'p_pct', type: 'radio', label: '¿Qué parte de tu jornada teletrabajas?', options: [['menos30', 'Menos del 30 %'], ['mas30', 'Entre el 30 % y el 100 %']], ref: 'Ley 10/2021, art. 1' },
      { id: 'p_equipo', type: 'radio', label: '¿Con qué equipo trabajas?', options: [['portatil', 'Solo portátil'], ['portatil_monitor', 'Portátil con monitor externo'], ['sobremesa', 'Ordenador de sobremesa']] },
      { id: 'e_tipo', type: 'radio', label: '¿En qué estancia trabajas?', options: [['despacho', 'Despacho o habitación solo para trabajar'], ['dormitorio', 'Dormitorio'], ['salon', 'Salón o comedor'], ['cocina', 'Cocina'], ['otro', 'Otra']] },
      { id: 'e_exclusivo', type: YN, label: 'Durante tu jornada, ¿esa zona es solo para trabajar?', ref: 'INSST, orientaciones teletrabajo' },
      { id: 'e_ventana', type: 'imgchoice', label: '¿Dónde queda la ventana cuando miras la pantalla?', ref: 'RD 488/1997, anexo 2.c', options: [['lateral', 'A un lado', 'ventana-lateral'], ['delante', 'Delante, detrás de la pantalla', 'ventana-delante'], ['detras', 'Detrás de mí', 'ventana-detras'], ['ninguna', 'No hay ventana', 'ventana-ninguna']] },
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
      { id: 's_pies', type: YN, label: 'Sentado como trabajas, ¿tienes los pies apoyados en el suelo?', ref: 'RD 488/1997, anexo 1.e' },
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
      { id: 'h_zonas', type: 'multi', optional: true, label: 'En los últimos 12 meses, ¿has tenido molestias en alguna de estas zonas?', ref: 'Basado en el Cuestionario Nórdico (Kuorinka)', options: [['cuello', 'Cuello'], ['hombros', 'Hombros'], ['dorsal', 'Espalda alta'], ['lumbar', 'Zona lumbar'], ['munecas', 'Codos, muñecas o manos'], ['piernas', 'Piernas'], ['ninguna', 'Ninguna']] },
      { id: 'h_impide', type: YN, optional: true, invert: true, label: '¿Esas molestias te han impedido trabajar alguna vez?', showIf: a => Array.isArray(a.h_zonas) && a.h_zonas.length && !a.h_zonas.includes('ninguna') },
      { id: 'h_visual', type: 'multi', optional: true, label: 'Al acabar la jornada, ¿notas alguno de estos síntomas?', ref: 'Basado en el CVS-Q (Seguí et al., 2015)', options: [['secos', 'Ojos secos o picor'], ['borrosa', 'Visión borrosa'], ['cabeza', 'Dolor de cabeza'], ['pesadez', 'Pesadez de ojos'], ['ninguno', 'Ninguno']] }
    ]
  },
  { id: 'informe', title: 'Resultado', questions: [] }
];
