// Catálogo de muestra (genérico, sin marcas) del material que puede proponer el informe.
// Cada producto indica qué requisitos debe cumplir y en qué norma se basan. En un uso real, el proveedor
// pondría aquí sus referencias, y el servicio de prevención valida la propuesta antes de comprar nada.
export const CATALOGO = [
  {
    id: 'silla_ergo', nombre: 'Silla ergonómica de oficina',
    claves: '5 ruedas, asiento regulable en altura, respaldo con apoyo lumbar regulable y reposabrazos regulables',
    norma: 'UNE-EN 1335-1/-2 · RD 488/1997, anexo 1.e'
  },
  {
    id: 'mesa_regulable', nombre: 'Mesa regulable en altura',
    claves: 'superficie mate de al menos 120 × 80 cm, regulable entre unos 65 y 85 cm, espacio libre para las piernas',
    norma: 'UNE-EN 527-1 · RD 488/1997, anexo 1.d'
  },
  {
    id: 'reposapies', nombre: 'Reposapiés regulable',
    claves: 'superficie antideslizante, inclinación y altura regulables',
    norma: 'RD 488/1997, anexo 1.e (reposapiés para quien lo necesite)'
  },
  {
    id: 'brazo_monitor', nombre: 'Brazo o elevador de monitor',
    claves: 'altura e inclinación regulables, para dejar el borde superior a la altura de los ojos',
    norma: 'RD 488/1997, anexo 1.b (pantalla orientable e inclinable, pedestal o mesa regulable)'
  },
  {
    id: 'soporte_portatil', nombre: 'Soporte elevador para portátil',
    claves: 'regulable en altura e inclinación, estable',
    norma: 'RD 488/1997, anexo 1.b · Guía técnica PVD del INSST'
  },
  {
    id: 'teclado_raton', nombre: 'Teclado y ratón independientes',
    claves: 'teclado inclinable y separado de la pantalla, superficie mate; ratón que quepa al lado del teclado',
    norma: 'RD 488/1997, anexo 1.c'
  },
  {
    id: 'estor', nombre: 'Estor o cortina regulable',
    claves: 'opaco o translúcido, para evitar deslumbramientos y reflejos en la pantalla',
    norma: 'RD 488/1997, anexo 2.c (reflejos y deslumbramientos)'
  },
  {
    id: 'flexo', nombre: 'Lámpara de mesa',
    claves: 'luz regulable, sin deslumbrar ni reflejarse en la pantalla',
    norma: 'RD 488/1997, anexo 2.b · UNE-EN 12464-1 (500 lux en el plano de trabajo)'
  },
  {
    id: 'auriculares', nombre: 'Auriculares con micrófono',
    claves: 'para no sujetar el teléfono con el hombro',
    norma: 'NTP 1173 (método ROSA, teléfono)'
  },
  {
    id: 'anclaje_mueble', nombre: 'Anclaje antivuelco para mueble alto',
    claves: 'escuadra o cincha fijada a la pared, con el taco adecuado al tipo de pared y al peso del mueble cargado',
    norma: 'RD 486/1997, anexo I (estabilidad y solidez)'
  },
  {
    id: 'mueble_bajo', nombre: 'Mueble bajo de almacenaje',
    claves: 'estable, con los objetos pesados abajo y sin tener que subirse a nada para alcanzarlos; fuera de la zona de paso',
    norma: 'RD 486/1997, anexo II (orden y limpieza)'
  }
];
