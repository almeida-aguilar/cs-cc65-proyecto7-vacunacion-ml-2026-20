// Extracto de internal/impacto/datos/territorios.json para el modo simulado.
// Incluye los 25 departamentos; provincias y distritos solo de una muestra (top
// nacional y unas cuantas por departamento) y el catálogo completo de Loreto y Puno.
// Cifras reales del registro; generado, no editar a mano.

export interface NodoSimulado {
  nombre: string
  etiqueta: string
  personas: number
  desertores: number
  tasa: number
  zona_rural: boolean
  pct_rural: number
}

export interface ProvinciaSimulada extends NodoSimulado {
  distritos: NodoSimulado[]
}

export interface DepartamentoSimulado extends NodoSimulado {
  provincias: ProvinciaSimulada[]
}

export const PROMEDIO_NACIONAL = 0.0659

export const DEPARTAMENTOS_SIMULADOS: DepartamentoSimulado[] = [
  { nombre: 'AMAZONAS', etiqueta: 'Amazonas', personas: 348939, desertores: 28449, tasa: 0.0815, zona_rural: false, pct_rural: 0.3529, provincias: [
    { nombre: 'BAGUA', etiqueta: 'Bagua', personas: 58172, desertores: 6923, tasa: 0.119, zona_rural: false, pct_rural: 0.4793, distritos: [
      { nombre: 'ARAMANGO', etiqueta: 'Aramango', personas: 6537, desertores: 657, tasa: 0.1005, zona_rural: false, pct_rural: 0.4793 },
      { nombre: 'BAGUA', etiqueta: 'Bagua', personas: 28251, desertores: 2629, tasa: 0.0931, zona_rural: false, pct_rural: 0.4793 },
      { nombre: 'IMAZA', etiqueta: 'Imaza', personas: 13265, desertores: 3114, tasa: 0.2348, zona_rural: false, pct_rural: 0.4793 },
    ] },
    { nombre: 'CONDORCANQUI', etiqueta: 'Condorcanqui', personas: 27711, desertores: 6383, tasa: 0.2303, zona_rural: true, pct_rural: 0.904, distritos: [
      { nombre: 'EL CENEPA', etiqueta: 'El Cenepa', personas: 5225, desertores: 1018, tasa: 0.1948, zona_rural: true, pct_rural: 0.904 },
      { nombre: 'NIEVA', etiqueta: 'Nieva', personas: 17376, desertores: 4012, tasa: 0.2309, zona_rural: true, pct_rural: 0.904 },
      { nombre: 'RIO SANTIAGO', etiqueta: 'Río Santiago', personas: 5110, desertores: 1353, tasa: 0.2648, zona_rural: true, pct_rural: 0.904 },
    ] },
    { nombre: 'UTCUBAMBA', etiqueta: 'Utcubamba', personas: 102635, desertores: 7371, tasa: 0.0718, zona_rural: false, pct_rural: 0.4979, distritos: [
      { nombre: 'CUMBA', etiqueta: 'Cumba', personas: 7835, desertores: 647, tasa: 0.0826, zona_rural: false, pct_rural: 0.4979 },
      { nombre: 'EL MILAGRO', etiqueta: 'El Milagro', personas: 4095, desertores: 393, tasa: 0.096, zona_rural: false, pct_rural: 0.4979 },
      { nombre: 'LONYA GRANDE', etiqueta: 'Lonya Grande', personas: 8828, desertores: 654, tasa: 0.0741, zona_rural: false, pct_rural: 0.4979 },
    ] },
  ] },
  { nombre: 'ANCASH', etiqueta: 'Áncash', personas: 1152087, desertores: 52873, tasa: 0.0459, zona_rural: false, pct_rural: 0.3512, provincias: [
  ] },
  { nombre: 'APURIMAC', etiqueta: 'Apurímac', personas: 430357, desertores: 30820, tasa: 0.0716, zona_rural: true, pct_rural: 0.7094, provincias: [
    { nombre: 'ANDAHUAYLAS', etiqueta: 'Andahuaylas', personas: 150170, desertores: 12879, tasa: 0.0858, zona_rural: true, pct_rural: 0.5142, distritos: [
      { nombre: 'KISHUARA', etiqueta: 'Kishuara', personas: 5364, desertores: 585, tasa: 0.1091, zona_rural: true, pct_rural: 0.5142 },
      { nombre: 'SAN MIGUEL DE CHACCRAMPA', etiqueta: 'San Miguel de Chaccrampa', personas: 1376, desertores: 153, tasa: 0.1112, zona_rural: true, pct_rural: 0.5142 },
      { nombre: 'SANTA MARIA DE CHICMO', etiqueta: 'Santa María de Chicmo', personas: 8165, desertores: 1011, tasa: 0.1238, zona_rural: true, pct_rural: 0.5142 },
    ] },
  ] },
  { nombre: 'AREQUIPA', etiqueta: 'Arequipa', personas: 1361721, desertores: 82943, tasa: 0.0609, zona_rural: false, pct_rural: 0.0215, provincias: [
    { nombre: 'AREQUIPA', etiqueta: 'Arequipa', personas: 1057142, desertores: 58720, tasa: 0.0555, zona_rural: false, pct_rural: 0.0158, distritos: [
      { nombre: 'MIRAFLORES', etiqueta: 'Miraflores', personas: 7857, desertores: 2014, tasa: 0.2563, zona_rural: false, pct_rural: 0.0158 },
      { nombre: 'SANTA RITA DE SIGUAS', etiqueta: 'Santa Rita de Siguas', personas: 1587, desertores: 332, tasa: 0.2092, zona_rural: false, pct_rural: 0.0158 },
      { nombre: 'YURA', etiqueta: 'Yura', personas: 3316, desertores: 1091, tasa: 0.329, zona_rural: false, pct_rural: 0.0158 },
    ] },
  ] },
  { nombre: 'AYACUCHO', etiqueta: 'Ayacucho', personas: 577470, desertores: 52081, tasa: 0.0902, zona_rural: false, pct_rural: 0.3447, provincias: [
    { nombre: 'HUAMANGA', etiqueta: 'Huamanga', personas: 258689, desertores: 26344, tasa: 0.1018, zona_rural: false, pct_rural: 0.217, distritos: [
      { nombre: 'ACOCRO', etiqueta: 'Acocro', personas: 3633, desertores: 724, tasa: 0.1993, zona_rural: false, pct_rural: 0.217 },
      { nombre: 'SOCOS', etiqueta: 'Socos', personas: 2488, desertores: 395, tasa: 0.1588, zona_rural: false, pct_rural: 0.217 },
      { nombre: 'VINCHOS', etiqueta: 'Vinchos', personas: 6076, desertores: 1101, tasa: 0.1812, zona_rural: false, pct_rural: 0.217 },
    ] },
    { nombre: 'HUANTA', etiqueta: 'Huanta', personas: 92503, desertores: 7763, tasa: 0.0839, zona_rural: false, pct_rural: 0.4996, distritos: [
      { nombre: 'CANAYRE', etiqueta: 'Canayre', personas: 4788, desertores: 924, tasa: 0.193, zona_rural: false, pct_rural: 0.4996 },
      { nombre: 'PUCACOLPA', etiqueta: 'Pucacolpa', personas: 1891, desertores: 219, tasa: 0.1158, zona_rural: false, pct_rural: 0.4996 },
      { nombre: 'UCHURACCAY', etiqueta: 'Uchuraccay', personas: 2559, desertores: 362, tasa: 0.1415, zona_rural: false, pct_rural: 0.4996 },
    ] },
    { nombre: 'LA MAR', etiqueta: 'La Mar', personas: 69255, desertores: 6353, tasa: 0.0917, zona_rural: true, pct_rural: 0.5162, distritos: [
      { nombre: 'ANCHIHUAY', etiqueta: 'Anchihuay', personas: 2827, desertores: 338, tasa: 0.1196, zona_rural: true, pct_rural: 0.5162 },
      { nombre: 'RIO MAGDALENA', etiqueta: 'Río Magdalena', personas: 1382, desertores: 260, tasa: 0.1881, zona_rural: true, pct_rural: 0.5162 },
      { nombre: 'TAMBO', etiqueta: 'Tambo', personas: 10071, desertores: 1250, tasa: 0.1241, zona_rural: true, pct_rural: 0.5162 },
    ] },
  ] },
  { nombre: 'CAJAMARCA', etiqueta: 'Cajamarca', personas: 1312985, desertores: 92190, tasa: 0.0702, zona_rural: true, pct_rural: 0.5922, provincias: [
    { nombre: 'CHOTA', etiqueta: 'Chota', personas: 136761, desertores: 9859, tasa: 0.0721, zona_rural: true, pct_rural: 0.7873, distritos: [
      { nombre: 'CHOROPAMPA', etiqueta: 'Choropampa', personas: 1944, desertores: 201, tasa: 0.1034, zona_rural: true, pct_rural: 0.7873 },
      { nombre: 'PACCHA', etiqueta: 'Paccha', personas: 4764, desertores: 479, tasa: 0.1005, zona_rural: true, pct_rural: 0.7873 },
      { nombre: 'PION', etiqueta: 'Pion', personas: 1038, desertores: 123, tasa: 0.1185, zona_rural: true, pct_rural: 0.7873 },
    ] },
    { nombre: 'SAN IGNACIO', etiqueta: 'San Ignacio', personas: 125395, desertores: 9415, tasa: 0.0751, zona_rural: true, pct_rural: 0.8019, distritos: [
      { nombre: 'CHIRINOS', etiqueta: 'Chirinos', personas: 14168, desertores: 1076, tasa: 0.0759, zona_rural: true, pct_rural: 0.8019 },
      { nombre: 'LA COIPA', etiqueta: 'La Coipa', personas: 17125, desertores: 1688, tasa: 0.0986, zona_rural: true, pct_rural: 0.8019 },
      { nombre: 'TABACONAS', etiqueta: 'Tabaconas', personas: 14865, desertores: 1495, tasa: 0.1006, zona_rural: true, pct_rural: 0.8019 },
    ] },
  ] },
  { nombre: 'CALLAO', etiqueta: 'Callao', personas: 1062062, desertores: 47248, tasa: 0.0445, zona_rural: false, pct_rural: 0.0, provincias: [
  ] },
  { nombre: 'CUSCO', etiqueta: 'Cusco', personas: 1215580, desertores: 95902, tasa: 0.0789, zona_rural: false, pct_rural: 0.4292, provincias: [
    { nombre: 'CUSCO', etiqueta: 'Cusco', personas: 498620, desertores: 26353, tasa: 0.0529, zona_rural: false, pct_rural: 0.0333, distritos: [
      { nombre: 'CCORCA', etiqueta: 'Ccorca', personas: 578, desertores: 76, tasa: 0.1315, zona_rural: false, pct_rural: 0.0333 },
      { nombre: 'POROY', etiqueta: 'Poroy', personas: 877, desertores: 274, tasa: 0.3124, zona_rural: false, pct_rural: 0.0333 },
      { nombre: 'SAYLLA', etiqueta: 'Saylla', personas: 932, desertores: 303, tasa: 0.3251, zona_rural: false, pct_rural: 0.0333 },
    ] },
    { nombre: 'LA CONVENCION', etiqueta: 'La Convención', personas: 176583, desertores: 16032, tasa: 0.0908, zona_rural: true, pct_rural: 0.6125, distritos: [
      { nombre: 'CIELO PUNCO', etiqueta: 'Cielo Punco', personas: 1528, desertores: 242, tasa: 0.1584, zona_rural: true, pct_rural: 0.6125 },
      { nombre: 'MEGANTONI', etiqueta: 'Megantoni', personas: 11599, desertores: 1995, tasa: 0.172, zona_rural: true, pct_rural: 0.6125 },
      { nombre: 'UNION ASHANINKA', etiqueta: 'Unión Ashaninka', personas: 4224, desertores: 763, tasa: 0.1806, zona_rural: true, pct_rural: 0.6125 },
    ] },
    { nombre: 'QUISPICANCHI', etiqueta: 'Quispicanchi', personas: 74103, desertores: 8949, tasa: 0.1208, zona_rural: true, pct_rural: 0.5648, distritos: [
      { nombre: 'CCARHUAYO', etiqueta: 'Ccarhuayo', personas: 619, desertores: 289, tasa: 0.4669, zona_rural: true, pct_rural: 0.5648 },
      { nombre: 'MARCAPATA', etiqueta: 'Marcapata', personas: 3332, desertores: 520, tasa: 0.1561, zona_rural: true, pct_rural: 0.5648 },
      { nombre: 'OCONGATE', etiqueta: 'Ocongate', personas: 14112, desertores: 3027, tasa: 0.2145, zona_rural: true, pct_rural: 0.5648 },
    ] },
  ] },
  { nombre: 'HUANCAVELICA', etiqueta: 'Huancavelica', personas: 324177, desertores: 28463, tasa: 0.0878, zona_rural: true, pct_rural: 0.6719, provincias: [
    { nombre: 'ANGARAES', etiqueta: 'Angaraes', personas: 44303, desertores: 4352, tasa: 0.0982, zona_rural: true, pct_rural: 0.7712, distritos: [
      { nombre: 'HUANCA-HUANCA', etiqueta: 'Huanca-Huanca', personas: 775, desertores: 132, tasa: 0.1703, zona_rural: true, pct_rural: 0.7712 },
      { nombre: 'HUAYLLAY GRANDE', etiqueta: 'Huayllay Grande', personas: 1062, desertores: 214, tasa: 0.2015, zona_rural: true, pct_rural: 0.7712 },
      { nombre: 'SECCLLA', etiqueta: 'Secclla', personas: 1361, desertores: 231, tasa: 0.1697, zona_rural: true, pct_rural: 0.7712 },
    ] },
    { nombre: 'HUANCAVELICA', etiqueta: 'Huancavelica', personas: 106368, desertores: 9034, tasa: 0.0849, zona_rural: false, pct_rural: 0.4624, distritos: [
      { nombre: 'HUACHOCOLPA', etiqueta: 'Huachocolpa', personas: 2497, desertores: 293, tasa: 0.1173, zona_rural: false, pct_rural: 0.4624 },
      { nombre: 'MARISCAL CACERES', etiqueta: 'Mariscal Cáceres', personas: 815, desertores: 76, tasa: 0.0933, zona_rural: false, pct_rural: 0.4624 },
      { nombre: 'YAULI', etiqueta: 'Yauli', personas: 12380, desertores: 1857, tasa: 0.15, zona_rural: false, pct_rural: 0.4624 },
    ] },
    { nombre: 'TAYACAJA', etiqueta: 'Tayacaja', personas: 81624, desertores: 7259, tasa: 0.0889, zona_rural: true, pct_rural: 0.7615, distritos: [
      { nombre: 'PICHOS', etiqueta: 'Pichos', personas: 1916, desertores: 530, tasa: 0.2766, zona_rural: true, pct_rural: 0.7615 },
      { nombre: 'ROBLE', etiqueta: 'Roble', personas: 975, desertores: 113, tasa: 0.1159, zona_rural: true, pct_rural: 0.7615 },
      { nombre: 'SURCUBAMBA', etiqueta: 'Surcubamba', personas: 4555, desertores: 533, tasa: 0.117, zona_rural: true, pct_rural: 0.7615 },
    ] },
  ] },
  { nombre: 'HUANUCO', etiqueta: 'Huánuco', personas: 711536, desertores: 61719, tasa: 0.0867, zona_rural: false, pct_rural: 0.3985, provincias: [
    { nombre: 'HUANUCO', etiqueta: 'Huánuco', personas: 309238, desertores: 24388, tasa: 0.0789, zona_rural: false, pct_rural: 0.2824, distritos: [
      { nombre: 'CHURUBAMBA', etiqueta: 'Churubamba', personas: 11292, desertores: 1871, tasa: 0.1657, zona_rural: false, pct_rural: 0.2824 },
      { nombre: 'SAN PABLO DE PILLAO', etiqueta: 'San Pablo de Pillao', personas: 7760, desertores: 1131, tasa: 0.1457, zona_rural: false, pct_rural: 0.2824 },
      { nombre: 'SAN PEDRO DE CHAULAN', etiqueta: 'San Pedro de Chaulan', personas: 2988, desertores: 499, tasa: 0.167, zona_rural: false, pct_rural: 0.2824 },
    ] },
    { nombre: 'LEONCIO PRADO', etiqueta: 'Leoncio Prado', personas: 118746, desertores: 10280, tasa: 0.0866, zona_rural: false, pct_rural: 0.2962, distritos: [
      { nombre: 'DANIEL ALOMIAS ROBLES', etiqueta: 'Daniel Alomias Robles', personas: 5082, desertores: 546, tasa: 0.1074, zona_rural: false, pct_rural: 0.2962 },
      { nombre: 'PUEBLO NUEVO', etiqueta: 'Pueblo Nuevo', personas: 3248, desertores: 335, tasa: 0.1031, zona_rural: false, pct_rural: 0.2962 },
      { nombre: 'SANTO DOMINGO DE ANDA', etiqueta: 'Santo Domingo de Anda', personas: 1636, desertores: 210, tasa: 0.1284, zona_rural: false, pct_rural: 0.2962 },
    ] },
    { nombre: 'PACHITEA', etiqueta: 'Pachitea', personas: 38771, desertores: 6187, tasa: 0.1596, zona_rural: true, pct_rural: 0.7253, distritos: [
      { nombre: 'MOLINO', etiqueta: 'Molino', personas: 9401, desertores: 1925, tasa: 0.2048, zona_rural: true, pct_rural: 0.7253 },
      { nombre: 'PANAO', etiqueta: 'Panao', personas: 14882, desertores: 2454, tasa: 0.1649, zona_rural: true, pct_rural: 0.7253 },
      { nombre: 'UMARI', etiqueta: 'Umari', personas: 6395, desertores: 975, tasa: 0.1525, zona_rural: true, pct_rural: 0.7253 },
    ] },
  ] },
  { nombre: 'ICA', etiqueta: 'Ica', personas: 943933, desertores: 49869, tasa: 0.0528, zona_rural: false, pct_rural: 0.0, provincias: [
  ] },
  { nombre: 'JUNIN', etiqueta: 'Junín', personas: 1243841, desertores: 75357, tasa: 0.0606, zona_rural: false, pct_rural: 0.2389, provincias: [
    { nombre: 'SATIPO', etiqueta: 'Satipo', personas: 161210, desertores: 18360, tasa: 0.1139, zona_rural: true, pct_rural: 0.6622, distritos: [
      { nombre: 'PAMPA HERMOSA', etiqueta: 'Pampa Hermosa', personas: 2215, desertores: 367, tasa: 0.1657, zona_rural: true, pct_rural: 0.6622 },
      { nombre: 'RIO TAMBO', etiqueta: 'Río Tambo', personas: 17592, desertores: 3284, tasa: 0.1867, zona_rural: true, pct_rural: 0.6622 },
      { nombre: 'VIZCATAN DEL ENE', etiqueta: 'Vizcatan del Ene', personas: 3024, desertores: 461, tasa: 0.1524, zona_rural: true, pct_rural: 0.6622 },
    ] },
  ] },
  { nombre: 'LA LIBERTAD', etiqueta: 'La Libertad', personas: 1855785, desertores: 108507, tasa: 0.0585, zona_rural: false, pct_rural: 0.2251, provincias: [
    { nombre: 'SANCHEZ CARRION', etiqueta: 'Sánchez Carrión', personas: 144763, desertores: 14220, tasa: 0.0982, zona_rural: true, pct_rural: 0.6655, distritos: [
      { nombre: 'COCHORCO', etiqueta: 'Cochorco', personas: 7853, desertores: 1079, tasa: 0.1374, zona_rural: true, pct_rural: 0.6655 },
      { nombre: 'SANAGORAN', etiqueta: 'Sanagoran', personas: 10251, desertores: 1503, tasa: 0.1466, zona_rural: true, pct_rural: 0.6655 },
      { nombre: 'SARIN', etiqueta: 'Sarin', personas: 7052, desertores: 968, tasa: 0.1373, zona_rural: true, pct_rural: 0.6655 },
    ] },
  ] },
  { nombre: 'LAMBAYEQUE', etiqueta: 'Lambayeque', personas: 1219345, desertores: 75879, tasa: 0.0622, zona_rural: false, pct_rural: 0.0, provincias: [
    { nombre: 'CHICLAYO', etiqueta: 'Chiclayo', personas: 822128, desertores: 44823, tasa: 0.0545, zona_rural: false, pct_rural: 0.051, distritos: [
      { nombre: 'CAYALTI', etiqueta: 'Cayalti', personas: 5571, desertores: 711, tasa: 0.1276, zona_rural: false, pct_rural: 0.051 },
      { nombre: 'ETEN', etiqueta: 'Eten', personas: 4072, desertores: 662, tasa: 0.1626, zona_rural: false, pct_rural: 0.051 },
      { nombre: 'SANTA ROSA', etiqueta: 'Santa Rosa', personas: 1342, desertores: 407, tasa: 0.3033, zona_rural: false, pct_rural: 0.051 },
    ] },
  ] },
  { nombre: 'LIMA', etiqueta: 'Lima', personas: 10683265, desertores: 597706, tasa: 0.0559, zona_rural: false, pct_rural: 0.0115, provincias: [
  ] },
  { nombre: 'LORETO', etiqueta: 'Loreto', personas: 901741, desertores: 116128, tasa: 0.1288, zona_rural: false, pct_rural: 0.1725, provincias: [
    { nombre: 'ALTO AMAZONAS', etiqueta: 'Alto Amazonas', personas: 124579, desertores: 20285, tasa: 0.1628, zona_rural: false, pct_rural: 0.3189, distritos: [
      { nombre: 'BALSAPUERTO', etiqueta: 'Balsapuerto', personas: 11590, desertores: 4715, tasa: 0.4068, zona_rural: false, pct_rural: 0.3189 },
      { nombre: 'JEBEROS', etiqueta: 'Jeberos', personas: 3721, desertores: 781, tasa: 0.2099, zona_rural: false, pct_rural: 0.3189 },
      { nombre: 'LAGUNAS', etiqueta: 'Lagunas', personas: 12320, desertores: 1700, tasa: 0.138, zona_rural: false, pct_rural: 0.3189 },
      { nombre: 'SANTA CRUZ', etiqueta: 'Santa Cruz', personas: 2770, desertores: 783, tasa: 0.2827, zona_rural: false, pct_rural: 0.3189 },
      { nombre: 'TENIENTE CESAR LOPEZ ROJAS', etiqueta: 'Teniente Cesar Lopez Rojas', personas: 3065, desertores: 676, tasa: 0.2206, zona_rural: false, pct_rural: 0.3189 },
      { nombre: 'YURIMAGUAS', etiqueta: 'Yurimaguas', personas: 91113, desertores: 11630, tasa: 0.1276, zona_rural: false, pct_rural: 0.3189 },
    ] },
    { nombre: 'DATEM DEL MARANON', etiqueta: 'Datem del Marañón', personas: 38664, desertores: 7626, tasa: 0.1972, zona_rural: true, pct_rural: 0.7666, distritos: [
      { nombre: 'ANDOAS', etiqueta: 'Andoas', personas: 3202, desertores: 839, tasa: 0.262, zona_rural: true, pct_rural: 0.7666 },
      { nombre: 'BARRANCA', etiqueta: 'Barranca', personas: 22016, desertores: 3347, tasa: 0.152, zona_rural: true, pct_rural: 0.7666 },
      { nombre: 'CAHUAPANAS', etiqueta: 'Cahuapanas', personas: 1861, desertores: 750, tasa: 0.403, zona_rural: true, pct_rural: 0.7666 },
      { nombre: 'MANSERICHE', etiqueta: 'Manseriche', personas: 5232, desertores: 1204, tasa: 0.2301, zona_rural: true, pct_rural: 0.7666 },
      { nombre: 'MORONA', etiqueta: 'Morona', personas: 3679, desertores: 1102, tasa: 0.2995, zona_rural: true, pct_rural: 0.7666 },
      { nombre: 'PASTAZA', etiqueta: 'Pastaza', personas: 2674, desertores: 384, tasa: 0.1436, zona_rural: true, pct_rural: 0.7666 },
    ] },
    { nombre: 'LORETO', etiqueta: 'Loreto', personas: 60178, desertores: 13164, tasa: 0.2188, zona_rural: true, pct_rural: 0.6257, distritos: [
      { nombre: 'NAUTA', etiqueta: 'Nauta', personas: 32496, desertores: 5265, tasa: 0.162, zona_rural: true, pct_rural: 0.6257 },
      { nombre: 'PARINARI', etiqueta: 'Parinari', personas: 5353, desertores: 686, tasa: 0.1282, zona_rural: true, pct_rural: 0.6257 },
      { nombre: 'TIGRE', etiqueta: 'Tigre', personas: 4944, desertores: 1835, tasa: 0.3712, zona_rural: true, pct_rural: 0.6257 },
      { nombre: 'TROMPETEROS', etiqueta: 'Trompeteros', personas: 5290, desertores: 1618, tasa: 0.3059, zona_rural: true, pct_rural: 0.6257 },
      { nombre: 'URARINAS', etiqueta: 'Urarinas', personas: 12095, desertores: 3760, tasa: 0.3109, zona_rural: true, pct_rural: 0.6257 },
    ] },
    { nombre: 'MARISCAL RAMON CASTILLA', etiqueta: 'Mariscal Ramón Castilla', personas: 48584, desertores: 9178, tasa: 0.1889, zona_rural: true, pct_rural: 0.6407, distritos: [
      { nombre: 'PEBAS', etiqueta: 'Pebas', personas: 11087, desertores: 1656, tasa: 0.1494, zona_rural: true, pct_rural: 0.6407 },
      { nombre: 'RAMON CASTILLA', etiqueta: 'Ramón Castilla', personas: 20230, desertores: 3684, tasa: 0.1821, zona_rural: true, pct_rural: 0.6407 },
      { nombre: 'SAN PABLO', etiqueta: 'San Pablo', personas: 8312, desertores: 1965, tasa: 0.2364, zona_rural: true, pct_rural: 0.6407 },
      { nombre: 'YAVARI', etiqueta: 'Yavari', personas: 8955, desertores: 1873, tasa: 0.2092, zona_rural: true, pct_rural: 0.6407 },
    ] },
    { nombre: 'MAYNAS', etiqueta: 'Maynas', personas: 520010, desertores: 45777, tasa: 0.088, zona_rural: false, pct_rural: 0.1547, distritos: [
      { nombre: 'ALTO NANAY', etiqueta: 'Alto Nanay', personas: 3258, desertores: 296, tasa: 0.0909, zona_rural: false, pct_rural: 0.1547 },
      { nombre: 'BELEN', etiqueta: 'Belén', personas: 95538, desertores: 6255, tasa: 0.0655, zona_rural: false, pct_rural: 0.1547 },
      { nombre: 'FERNANDO LORES', etiqueta: 'Fernando Lores', personas: 11539, desertores: 1391, tasa: 0.1205, zona_rural: false, pct_rural: 0.1547 },
      { nombre: 'INDIANA', etiqueta: 'Indiana', personas: 10338, desertores: 1253, tasa: 0.1212, zona_rural: false, pct_rural: 0.1547 },
      { nombre: 'IQUITOS', etiqueta: 'Iquitos', personas: 193015, desertores: 11941, tasa: 0.0619, zona_rural: false, pct_rural: 0.1547 },
      { nombre: 'LAS AMAZONAS', etiqueta: 'Las Amazonas', personas: 7806, desertores: 1117, tasa: 0.1431, zona_rural: false, pct_rural: 0.1547 },
      { nombre: 'MAZAN', etiqueta: 'Mazan', personas: 12797, desertores: 2082, tasa: 0.1627, zona_rural: false, pct_rural: 0.1547 },
      { nombre: 'NAPO', etiqueta: 'Napo', personas: 13934, desertores: 2380, tasa: 0.1708, zona_rural: false, pct_rural: 0.1547 },
      { nombre: 'PUNCHANA', etiqueta: 'Punchana', personas: 47411, desertores: 5172, tasa: 0.1091, zona_rural: false, pct_rural: 0.1547 },
      { nombre: 'SAN JUAN BAUTISTA', etiqueta: 'San Juan Bautista', personas: 118780, desertores: 12616, tasa: 0.1062, zona_rural: false, pct_rural: 0.1547 },
      { nombre: 'TORRES CAUSANA', etiqueta: 'Torres Causana', personas: 5594, desertores: 1274, tasa: 0.2277, zona_rural: false, pct_rural: 0.1547 },
    ] },
    { nombre: 'PUTUMAYO', etiqueta: 'Putumayo', personas: 8109, desertores: 1582, tasa: 0.1951, zona_rural: true, pct_rural: 0.6072, distritos: [
      { nombre: 'PUTUMAYO', etiqueta: 'Putumayo', personas: 4664, desertores: 557, tasa: 0.1194, zona_rural: true, pct_rural: 0.6072 },
      { nombre: 'ROSA PANDURO', etiqueta: 'Rosa Panduro', personas: 439, desertores: 157, tasa: 0.3576, zona_rural: true, pct_rural: 0.6072 },
      { nombre: 'TENIENTE MANUEL CLAVERO', etiqueta: 'Teniente Manuel Clavero', personas: 1833, desertores: 692, tasa: 0.3775, zona_rural: true, pct_rural: 0.6072 },
      { nombre: 'YAGUAS', etiqueta: 'Yaguas', personas: 1173, desertores: 176, tasa: 0.15, zona_rural: true, pct_rural: 0.6072 },
    ] },
    { nombre: 'REQUENA', etiqueta: 'Requena', personas: 52273, desertores: 8918, tasa: 0.1706, zona_rural: false, pct_rural: 0.4194, distritos: [
      { nombre: 'ALTO TAPICHE', etiqueta: 'Alto Tapiche', personas: 911, desertores: 283, tasa: 0.3106, zona_rural: false, pct_rural: 0.4194 },
      { nombre: 'CAPELO', etiqueta: 'Capelo', personas: 2126, desertores: 161, tasa: 0.0757, zona_rural: false, pct_rural: 0.4194 },
      { nombre: 'EMILIO SAN MARTIN', etiqueta: 'Emilio San Martín', personas: 4806, desertores: 987, tasa: 0.2054, zona_rural: false, pct_rural: 0.4194 },
      { nombre: 'JENARO HERRERA', etiqueta: 'Jenaro Herrera', personas: 3339, desertores: 527, tasa: 0.1578, zona_rural: false, pct_rural: 0.4194 },
      { nombre: 'MAQUIA', etiqueta: 'Maquia', personas: 5174, desertores: 1355, tasa: 0.2619, zona_rural: false, pct_rural: 0.4194 },
      { nombre: 'PUINAHUA', etiqueta: 'Puinahua', personas: 5177, desertores: 1264, tasa: 0.2442, zona_rural: false, pct_rural: 0.4194 },
      { nombre: 'REQUENA', etiqueta: 'Requena', personas: 26167, desertores: 3471, tasa: 0.1326, zona_rural: false, pct_rural: 0.4194 },
      { nombre: 'SAQUENA', etiqueta: 'Saquena', personas: 2598, desertores: 430, tasa: 0.1655, zona_rural: false, pct_rural: 0.4194 },
      { nombre: 'SOPLIN', etiqueta: 'Soplin', personas: 674, desertores: 145, tasa: 0.2151, zona_rural: false, pct_rural: 0.4194 },
      { nombre: 'TAPICHE', etiqueta: 'Tapiche', personas: 254, desertores: 76, tasa: 0.2992, zona_rural: false, pct_rural: 0.4194 },
      { nombre: 'YAQUERANA', etiqueta: 'Yaquerana', personas: 1047, desertores: 219, tasa: 0.2092, zona_rural: false, pct_rural: 0.4194 },
    ] },
    { nombre: 'UCAYALI', etiqueta: 'Ucayali', personas: 49344, desertores: 9598, tasa: 0.1945, zona_rural: false, pct_rural: 0.4841, distritos: [
      { nombre: 'CONTAMANA', etiqueta: 'Contamana', personas: 25181, desertores: 4135, tasa: 0.1642, zona_rural: false, pct_rural: 0.4841 },
      { nombre: 'INAHUAYA', etiqueta: 'Inahuaya', personas: 1503, desertores: 208, tasa: 0.1384, zona_rural: false, pct_rural: 0.4841 },
      { nombre: 'PADRE MARQUEZ', etiqueta: 'Padre Marquez', personas: 3441, desertores: 674, tasa: 0.1959, zona_rural: false, pct_rural: 0.4841 },
      { nombre: 'PAMPA HERMOSA', etiqueta: 'Pampa Hermosa', personas: 2551, desertores: 621, tasa: 0.2434, zona_rural: false, pct_rural: 0.4841 },
      { nombre: 'SARAYACU', etiqueta: 'Sarayacu', personas: 8784, desertores: 2343, tasa: 0.2667, zona_rural: false, pct_rural: 0.4841 },
      { nombre: 'VARGAS GUERRA', etiqueta: 'Vargas Guerra', personas: 7884, desertores: 1617, tasa: 0.2051, zona_rural: false, pct_rural: 0.4841 },
    ] },
  ] },
  { nombre: 'MADRE DE DIOS', etiqueta: 'Madre de Dios', personas: 162586, desertores: 23746, tasa: 0.1461, zona_rural: false, pct_rural: 0.0, provincias: [
    { nombre: 'MANU', etiqueta: 'Manu', personas: 21714, desertores: 3222, tasa: 0.1484, zona_rural: false, pct_rural: 0.2068, distritos: [
      { nombre: 'FITZCARRALD', etiqueta: 'Fitzcarrald', personas: 1333, desertores: 239, tasa: 0.1793, zona_rural: false, pct_rural: 0.2068 },
      { nombre: 'HUEPETUHE', etiqueta: 'Huepetuhe', personas: 8556, desertores: 1149, tasa: 0.1343, zona_rural: false, pct_rural: 0.2068 },
      { nombre: 'MADRE DE DIOS', etiqueta: 'Madre de Dios', personas: 9218, desertores: 1583, tasa: 0.1717, zona_rural: false, pct_rural: 0.2068 },
    ] },
    { nombre: 'TAHUAMANU', etiqueta: 'Tahuamanu', personas: 11942, desertores: 1219, tasa: 0.1021, zona_rural: false, pct_rural: 0.2068, distritos: [
      { nombre: 'IBERIA', etiqueta: 'Iberia', personas: 6506, desertores: 667, tasa: 0.1025, zona_rural: false, pct_rural: 0.2068 },
      { nombre: 'INAPARI', etiqueta: 'Inapari', personas: 2304, desertores: 212, tasa: 0.092, zona_rural: false, pct_rural: 0.2068 },
      { nombre: 'TAHUAMANU', etiqueta: 'Tahuamanu', personas: 3132, desertores: 340, tasa: 0.1086, zona_rural: false, pct_rural: 0.2068 },
    ] },
    { nombre: 'TAMBOPATA', etiqueta: 'Tambopata', personas: 128930, desertores: 19305, tasa: 0.1497, zona_rural: false, pct_rural: 0.2068, distritos: [
      { nombre: 'INAMBARI', etiqueta: 'Inambari', personas: 11996, desertores: 2184, tasa: 0.1821, zona_rural: false, pct_rural: 0.2068 },
      { nombre: 'LABERINTO', etiqueta: 'Laberinto', personas: 4004, desertores: 1065, tasa: 0.266, zona_rural: false, pct_rural: 0.2068 },
      { nombre: 'LAS PIEDRAS', etiqueta: 'Las Piedras', personas: 9959, desertores: 1506, tasa: 0.1512, zona_rural: false, pct_rural: 0.2068 },
    ] },
  ] },
  { nombre: 'MOQUEGUA', etiqueta: 'Moquegua', personas: 165284, desertores: 11596, tasa: 0.0702, zona_rural: false, pct_rural: 0.0788, provincias: [
  ] },
  { nombre: 'PASCO', etiqueta: 'Pasco', personas: 250472, desertores: 13951, tasa: 0.0557, zona_rural: true, pct_rural: 0.5008, provincias: [
  ] },
  { nombre: 'PIURA', etiqueta: 'Piura', personas: 1859934, desertores: 108979, tasa: 0.0586, zona_rural: false, pct_rural: 0.0984, provincias: [
    { nombre: 'AYABACA', etiqueta: 'Ayabaca', personas: 98049, desertores: 9511, tasa: 0.097, zona_rural: true, pct_rural: 0.8746, distritos: [
      { nombre: 'LAGUNAS', etiqueta: 'Lagunas', personas: 3942, desertores: 444, tasa: 0.1126, zona_rural: true, pct_rural: 0.8746 },
      { nombre: 'PACAIPAMPA', etiqueta: 'Pacaipampa', personas: 11860, desertores: 2101, tasa: 0.1772, zona_rural: true, pct_rural: 0.8746 },
      { nombre: 'SUYO', etiqueta: 'Suyo', personas: 10590, desertores: 1164, tasa: 0.1099, zona_rural: true, pct_rural: 0.8746 },
    ] },
  ] },
  { nombre: 'PUNO', etiqueta: 'Puno', personas: 1006723, desertores: 103340, tasa: 0.1026, zona_rural: false, pct_rural: 0.4118, provincias: [
    { nombre: 'AZANGARO', etiqueta: 'Azángaro', personas: 75663, desertores: 9055, tasa: 0.1197, zona_rural: true, pct_rural: 0.6959, distritos: [
      { nombre: 'ACHAYA', etiqueta: 'Achaya', personas: 423, desertores: 55, tasa: 0.13, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'ARAPA', etiqueta: 'Arapa', personas: 4790, desertores: 645, tasa: 0.1347, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'ASILLO', etiqueta: 'Asillo', personas: 8904, desertores: 1566, tasa: 0.1759, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'AZANGARO', etiqueta: 'Azángaro', personas: 29705, desertores: 2979, tasa: 0.1003, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'CAMINACA', etiqueta: 'Caminaca', personas: 388, desertores: 65, tasa: 0.1675, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'CHUPA', etiqueta: 'Chupa', personas: 4473, desertores: 481, tasa: 0.1075, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'JOSE DOMINGO CHOQUEHUANCA', etiqueta: 'José Domingo Choquehuanca', personas: 3906, desertores: 478, tasa: 0.1224, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'MUNANI', etiqueta: 'Munani', personas: 5760, desertores: 675, tasa: 0.1172, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'POTONI', etiqueta: 'Potoni', personas: 2100, desertores: 237, tasa: 0.1129, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'SAMAN', etiqueta: 'Saman', personas: 1278, desertores: 285, tasa: 0.223, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'SAN ANTON', etiqueta: 'San Anton', personas: 5063, desertores: 689, tasa: 0.1361, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'SAN JOSE', etiqueta: 'San José', personas: 2708, desertores: 288, tasa: 0.1064, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'SAN JUAN DE SALINAS', etiqueta: 'San Juan de Salinas', personas: 1507, desertores: 93, tasa: 0.0617, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'SANTIAGO DE PUPUJA', etiqueta: 'Santiago de Pupuja', personas: 3382, desertores: 341, tasa: 0.1008, zona_rural: true, pct_rural: 0.6959 },
      { nombre: 'TIRAPATA', etiqueta: 'Tirapata', personas: 1276, desertores: 178, tasa: 0.1395, zona_rural: true, pct_rural: 0.6959 },
    ] },
    { nombre: 'CARABAYA', etiqueta: 'Carabaya', personas: 54544, desertores: 6826, tasa: 0.1251, zona_rural: true, pct_rural: 0.5512, distritos: [
      { nombre: 'AJOYANI', etiqueta: 'Ajoyani', personas: 1258, desertores: 110, tasa: 0.0874, zona_rural: true, pct_rural: 0.5512 },
      { nombre: 'AYAPATA', etiqueta: 'Ayapata', personas: 3773, desertores: 465, tasa: 0.1232, zona_rural: true, pct_rural: 0.5512 },
      { nombre: 'COASA', etiqueta: 'Coasa', personas: 2381, desertores: 659, tasa: 0.2768, zona_rural: true, pct_rural: 0.5512 },
      { nombre: 'CORANI', etiqueta: 'Corani', personas: 2616, desertores: 295, tasa: 0.1128, zona_rural: true, pct_rural: 0.5512 },
      { nombre: 'CRUCERO', etiqueta: 'Crucero', personas: 6162, desertores: 873, tasa: 0.1417, zona_rural: true, pct_rural: 0.5512 },
      { nombre: 'ITUATA', etiqueta: 'Ituata', personas: 2091, desertores: 381, tasa: 0.1822, zona_rural: true, pct_rural: 0.5512 },
      { nombre: 'MACUSANI', etiqueta: 'Macusani', personas: 23421, desertores: 2170, tasa: 0.0927, zona_rural: true, pct_rural: 0.5512 },
      { nombre: 'OLLACHEA', etiqueta: 'Ollachea', personas: 4361, desertores: 671, tasa: 0.1539, zona_rural: true, pct_rural: 0.5512 },
      { nombre: 'SAN GABAN', etiqueta: 'San Gaban', personas: 5465, desertores: 860, tasa: 0.1574, zona_rural: true, pct_rural: 0.5512 },
      { nombre: 'USICAYOS', etiqueta: 'Usicayos', personas: 3016, desertores: 342, tasa: 0.1134, zona_rural: true, pct_rural: 0.5512 },
    ] },
    { nombre: 'CHUCUITO', etiqueta: 'Chucuito', personas: 60421, desertores: 7336, tasa: 0.1214, zona_rural: true, pct_rural: 0.7285, distritos: [
      { nombre: 'DESAGUADERO', etiqueta: 'Desaguadero', personas: 11868, desertores: 1816, tasa: 0.153, zona_rural: true, pct_rural: 0.7285 },
      { nombre: 'HUACULLANI', etiqueta: 'Huacullani', personas: 3762, desertores: 430, tasa: 0.1143, zona_rural: true, pct_rural: 0.7285 },
      { nombre: 'JULI', etiqueta: 'Juli', personas: 21074, desertores: 1919, tasa: 0.0911, zona_rural: true, pct_rural: 0.7285 },
      { nombre: 'KELLUYO', etiqueta: 'Kelluyo', personas: 2186, desertores: 281, tasa: 0.1285, zona_rural: true, pct_rural: 0.7285 },
      { nombre: 'PISACOMA', etiqueta: 'Pisacoma', personas: 1643, desertores: 237, tasa: 0.1442, zona_rural: true, pct_rural: 0.7285 },
      { nombre: 'POMATA', etiqueta: 'Pomata', personas: 10134, desertores: 1349, tasa: 0.1331, zona_rural: true, pct_rural: 0.7285 },
      { nombre: 'ZEPITA', etiqueta: 'Zepita', personas: 9754, desertores: 1304, tasa: 0.1337, zona_rural: true, pct_rural: 0.7285 },
    ] },
    { nombre: 'EL COLLAO', etiqueta: 'El Collao', personas: 59277, desertores: 6612, tasa: 0.1115, zona_rural: true, pct_rural: 0.6581, distritos: [
      { nombre: 'CAPAZO', etiqueta: 'Capazo', personas: 1188, desertores: 113, tasa: 0.0951, zona_rural: true, pct_rural: 0.6581 },
      { nombre: 'CONDURIRI', etiqueta: 'Conduriri', personas: 1022, desertores: 74, tasa: 0.0724, zona_rural: true, pct_rural: 0.6581 },
      { nombre: 'ILAVE', etiqueta: 'Ilave', personas: 47125, desertores: 5535, tasa: 0.1175, zona_rural: true, pct_rural: 0.6581 },
      { nombre: 'PILCUYO', etiqueta: 'Pilcuyo', personas: 6740, desertores: 567, tasa: 0.0841, zona_rural: true, pct_rural: 0.6581 },
      { nombre: 'SANTA ROSA', etiqueta: 'Santa Rosa', personas: 3202, desertores: 323, tasa: 0.1009, zona_rural: true, pct_rural: 0.6581 },
    ] },
    { nombre: 'HUANCANE', etiqueta: 'Huancané', personas: 40919, desertores: 3693, tasa: 0.0903, zona_rural: true, pct_rural: 0.8662, distritos: [
      { nombre: 'COJATA', etiqueta: 'Cojata', personas: 2568, desertores: 349, tasa: 0.1359, zona_rural: true, pct_rural: 0.8662 },
      { nombre: 'HUANCANE', etiqueta: 'Huancané', personas: 24711, desertores: 1793, tasa: 0.0726, zona_rural: true, pct_rural: 0.8662 },
      { nombre: 'HUATASANI', etiqueta: 'Huatasani', personas: 1792, desertores: 126, tasa: 0.0703, zona_rural: true, pct_rural: 0.8662 },
      { nombre: 'INCHUPALLA', etiqueta: 'Inchupalla', personas: 2178, desertores: 197, tasa: 0.0904, zona_rural: true, pct_rural: 0.8662 },
      { nombre: 'PUSI', etiqueta: 'Pusi', personas: 620, desertores: 134, tasa: 0.2161, zona_rural: true, pct_rural: 0.8662 },
      { nombre: 'ROSASPATA', etiqueta: 'Rosaspata', personas: 3521, desertores: 344, tasa: 0.0977, zona_rural: true, pct_rural: 0.8662 },
      { nombre: 'TARACO', etiqueta: 'Taraco', personas: 1373, desertores: 259, tasa: 0.1886, zona_rural: true, pct_rural: 0.8662 },
      { nombre: 'VILQUE CHICO', etiqueta: 'Vilque Chico', personas: 4156, desertores: 491, tasa: 0.1181, zona_rural: true, pct_rural: 0.8662 },
    ] },
    { nombre: 'LAMPA', etiqueta: 'Lampa', personas: 37305, desertores: 3576, tasa: 0.0959, zona_rural: true, pct_rural: 0.6761, distritos: [
      { nombre: 'CABANILLA', etiqueta: 'Cabanilla', personas: 3139, desertores: 245, tasa: 0.0781, zona_rural: true, pct_rural: 0.6761 },
      { nombre: 'CALAPUJA', etiqueta: 'Calapuja', personas: 219, desertores: 40, tasa: 0.1826, zona_rural: true, pct_rural: 0.6761 },
      { nombre: 'LAMPA', etiqueta: 'Lampa', personas: 17991, desertores: 1368, tasa: 0.076, zona_rural: true, pct_rural: 0.6761 },
      { nombre: 'NICASIO', etiqueta: 'Nicasio', personas: 304, desertores: 53, tasa: 0.1743, zona_rural: true, pct_rural: 0.6761 },
      { nombre: 'OCUVIRI', etiqueta: 'Ocuviri', personas: 1397, desertores: 147, tasa: 0.1052, zona_rural: true, pct_rural: 0.6761 },
      { nombre: 'PALCA', etiqueta: 'Palca', personas: 1289, desertores: 112, tasa: 0.0869, zona_rural: true, pct_rural: 0.6761 },
      { nombre: 'PARATIA', etiqueta: 'Paratia', personas: 1123, desertores: 148, tasa: 0.1318, zona_rural: true, pct_rural: 0.6761 },
      { nombre: 'PUCARA', etiqueta: 'Pucara', personas: 4203, desertores: 431, tasa: 0.1025, zona_rural: true, pct_rural: 0.6761 },
      { nombre: 'SANTA LUCIA', etiqueta: 'Santa Lucia', personas: 6966, desertores: 946, tasa: 0.1358, zona_rural: true, pct_rural: 0.6761 },
      { nombre: 'VILAVILA', etiqueta: 'Vilavila', personas: 674, desertores: 86, tasa: 0.1276, zona_rural: true, pct_rural: 0.6761 },
    ] },
    { nombre: 'MELGAR', etiqueta: 'Melgar', personas: 53712, desertores: 6559, tasa: 0.1221, zona_rural: false, pct_rural: 0.4575, distritos: [
      { nombre: 'ANTAUTA', etiqueta: 'Antauta', personas: 4922, desertores: 371, tasa: 0.0754, zona_rural: false, pct_rural: 0.4575 },
      { nombre: 'AYAVIRI', etiqueta: 'Ayaviri', personas: 23594, desertores: 2783, tasa: 0.118, zona_rural: false, pct_rural: 0.4575 },
      { nombre: 'CUPI', etiqueta: 'Cupi', personas: 1213, desertores: 135, tasa: 0.1113, zona_rural: false, pct_rural: 0.4575 },
      { nombre: 'LLALLI', etiqueta: 'Llalli', personas: 2146, desertores: 298, tasa: 0.1389, zona_rural: false, pct_rural: 0.4575 },
      { nombre: 'MACARI', etiqueta: 'Macari', personas: 3929, desertores: 525, tasa: 0.1336, zona_rural: false, pct_rural: 0.4575 },
      { nombre: 'NUNOA', etiqueta: 'Nunoa', personas: 6904, desertores: 870, tasa: 0.126, zona_rural: false, pct_rural: 0.4575 },
      { nombre: 'ORURILLO', etiqueta: 'Orurillo', personas: 4443, desertores: 783, tasa: 0.1762, zona_rural: false, pct_rural: 0.4575 },
      { nombre: 'SANTA ROSA', etiqueta: 'Santa Rosa', personas: 4396, desertores: 587, tasa: 0.1335, zona_rural: false, pct_rural: 0.4575 },
      { nombre: 'UMACHIRI', etiqueta: 'Umachiri', personas: 2165, desertores: 207, tasa: 0.0956, zona_rural: false, pct_rural: 0.4575 },
    ] },
    { nombre: 'MOHO', etiqueta: 'Moho', personas: 17544, desertores: 2293, tasa: 0.1307, zona_rural: true, pct_rural: 0.8351, distritos: [
      { nombre: 'CONIMA', etiqueta: 'Conima', personas: 2278, desertores: 241, tasa: 0.1058, zona_rural: true, pct_rural: 0.8351 },
      { nombre: 'HUAYRAPATA', etiqueta: 'Huayrapata', personas: 1870, desertores: 301, tasa: 0.161, zona_rural: true, pct_rural: 0.8351 },
      { nombre: 'MOHO', etiqueta: 'Moho', personas: 11408, desertores: 1447, tasa: 0.1268, zona_rural: true, pct_rural: 0.8351 },
      { nombre: 'TILALI', etiqueta: 'Tilali', personas: 1988, desertores: 304, tasa: 0.1529, zona_rural: true, pct_rural: 0.8351 },
    ] },
    { nombre: 'PUNO', etiqueta: 'Puno', personas: 195342, desertores: 14398, tasa: 0.0737, zona_rural: false, pct_rural: 0.3671, distritos: [
      { nombre: 'ACORA', etiqueta: 'Acora', personas: 13740, desertores: 1194, tasa: 0.0869, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'AMANTANI', etiqueta: 'Amantani', personas: 2286, desertores: 275, tasa: 0.1203, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'ATUNCOLLA', etiqueta: 'Atuncolla', personas: 3069, desertores: 312, tasa: 0.1017, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'CAPACHICA', etiqueta: 'Capachica', personas: 6015, desertores: 553, tasa: 0.0919, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'CHUCUITO', etiqueta: 'Chucuito', personas: 3571, desertores: 277, tasa: 0.0776, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'COATA', etiqueta: 'Coata', personas: 4764, desertores: 636, tasa: 0.1335, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'HUATA', etiqueta: 'Huata', personas: 2308, desertores: 276, tasa: 0.1196, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'MANAZO', etiqueta: 'Manazo', personas: 4236, desertores: 304, tasa: 0.0718, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'PAUCARCOLLA', etiqueta: 'Paucarcolla', personas: 2372, desertores: 229, tasa: 0.0965, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'PICHACANI', etiqueta: 'Pichacani', personas: 4448, desertores: 406, tasa: 0.0913, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'PLATERIA', etiqueta: 'Plateria', personas: 4424, desertores: 362, tasa: 0.0818, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'PUNO', etiqueta: 'Puno', personas: 140064, desertores: 9274, tasa: 0.0662, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'SAN ANTONIO', etiqueta: 'San Antonio', personas: 810, desertores: 56, tasa: 0.0691, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'TIQUILLACA', etiqueta: 'Tiquillaca', personas: 1061, desertores: 94, tasa: 0.0886, zona_rural: false, pct_rural: 0.3671 },
      { nombre: 'VILQUE', etiqueta: 'Vilque', personas: 2174, desertores: 150, tasa: 0.069, zona_rural: false, pct_rural: 0.3671 },
    ] },
    { nombre: 'SAN ANTONIO DE PUTINA', etiqueta: 'San Antonio de Putina', personas: 25857, desertores: 3348, tasa: 0.1295, zona_rural: false, pct_rural: 0.3262, distritos: [
      { nombre: 'ANANEA', etiqueta: 'Ananea', personas: 6371, desertores: 677, tasa: 0.1063, zona_rural: false, pct_rural: 0.3262 },
      { nombre: 'PEDRO VILCA APAZA', etiqueta: 'Pedro Vilca Apaza', personas: 1444, desertores: 200, tasa: 0.1385, zona_rural: false, pct_rural: 0.3262 },
      { nombre: 'PUTINA', etiqueta: 'Putina', personas: 13190, desertores: 1773, tasa: 0.1344, zona_rural: false, pct_rural: 0.3262 },
      { nombre: 'QUILCAPUNCU', etiqueta: 'Quilcapuncu', personas: 3423, desertores: 536, tasa: 0.1566, zona_rural: false, pct_rural: 0.3262 },
      { nombre: 'SINA', etiqueta: 'Sina', personas: 1429, desertores: 162, tasa: 0.1134, zona_rural: false, pct_rural: 0.3262 },
    ] },
    { nombre: 'SAN ROMAN', etiqueta: 'San Román', personas: 317270, desertores: 30910, tasa: 0.0974, zona_rural: false, pct_rural: 0.094, distritos: [
      { nombre: 'CABANA', etiqueta: 'Cabana', personas: 582, desertores: 111, tasa: 0.1907, zona_rural: false, pct_rural: 0.094 },
      { nombre: 'CABANILLAS', etiqueta: 'Cabanillas', personas: 691, desertores: 156, tasa: 0.2258, zona_rural: false, pct_rural: 0.094 },
      { nombre: 'CARACOTO', etiqueta: 'Caracoto', personas: 919, desertores: 303, tasa: 0.3297, zona_rural: false, pct_rural: 0.094 },
      { nombre: 'JULIACA', etiqueta: 'Juliaca', personas: 310656, desertores: 28690, tasa: 0.0924, zona_rural: false, pct_rural: 0.094 },
      { nombre: 'SAN MIGUEL', etiqueta: 'San Miguel', personas: 4422, desertores: 1650, tasa: 0.3731, zona_rural: false, pct_rural: 0.094 },
    ] },
    { nombre: 'SANDIA', etiqueta: 'Sandia', personas: 42042, desertores: 5772, tasa: 0.1373, zona_rural: true, pct_rural: 0.9211, distritos: [
      { nombre: 'ALTO INAMBARI', etiqueta: 'Alto Inambari', personas: 4417, desertores: 576, tasa: 0.1304, zona_rural: true, pct_rural: 0.9211 },
      { nombre: 'CUYOCUYO', etiqueta: 'Cuyocuyo', personas: 3490, desertores: 497, tasa: 0.1424, zona_rural: true, pct_rural: 0.9211 },
      { nombre: 'LIMBANI', etiqueta: 'Limbani', personas: 1766, desertores: 252, tasa: 0.1427, zona_rural: true, pct_rural: 0.9211 },
      { nombre: 'PATAMBUCO', etiqueta: 'Patambuco', personas: 2295, desertores: 453, tasa: 0.1974, zona_rural: true, pct_rural: 0.9211 },
      { nombre: 'PHARA', etiqueta: 'Phara', personas: 3249, desertores: 584, tasa: 0.1797, zona_rural: true, pct_rural: 0.9211 },
      { nombre: 'QUIACA', etiqueta: 'Quiaca', personas: 791, desertores: 110, tasa: 0.1391, zona_rural: true, pct_rural: 0.9211 },
      { nombre: 'SAN JUAN DEL ORO', etiqueta: 'San Juan del Oro', personas: 3273, desertores: 434, tasa: 0.1326, zona_rural: true, pct_rural: 0.9211 },
      { nombre: 'SAN PEDRO DE PUTINA PUNCO', etiqueta: 'San Pedro de Putina Punco', personas: 9357, desertores: 1503, tasa: 0.1606, zona_rural: true, pct_rural: 0.9211 },
      { nombre: 'SANDIA', etiqueta: 'Sandia', personas: 11959, desertores: 1139, tasa: 0.0952, zona_rural: true, pct_rural: 0.9211 },
      { nombre: 'YANAHUAYA', etiqueta: 'Yanahuaya', personas: 1445, desertores: 224, tasa: 0.155, zona_rural: true, pct_rural: 0.9211 },
    ] },
    { nombre: 'YUNGUYO', etiqueta: 'Yunguyo', personas: 26827, desertores: 2962, tasa: 0.1104, zona_rural: true, pct_rural: 0.6815, distritos: [
      { nombre: 'ANAPIA', etiqueta: 'Anapia', personas: 628, desertores: 49, tasa: 0.078, zona_rural: true, pct_rural: 0.6815 },
      { nombre: 'COPANI', etiqueta: 'Copani', personas: 1907, desertores: 226, tasa: 0.1185, zona_rural: true, pct_rural: 0.6815 },
      { nombre: 'CUTURAPI', etiqueta: 'Cuturapi', personas: 553, desertores: 51, tasa: 0.0922, zona_rural: true, pct_rural: 0.6815 },
      { nombre: 'OLLARAYA', etiqueta: 'Ollaraya', personas: 764, desertores: 71, tasa: 0.0929, zona_rural: true, pct_rural: 0.6815 },
      { nombre: 'TINICACHI', etiqueta: 'Tinicachi', personas: 362, desertores: 19, tasa: 0.0525, zona_rural: true, pct_rural: 0.6815 },
      { nombre: 'UNICACHI', etiqueta: 'Unicachi', personas: 379, desertores: 31, tasa: 0.0818, zona_rural: true, pct_rural: 0.6815 },
      { nombre: 'YUNGUYO', etiqueta: 'Yunguyo', personas: 22234, desertores: 2515, tasa: 0.1131, zona_rural: true, pct_rural: 0.6815 },
    ] },
  ] },
  { nombre: 'SAN MARTIN', etiqueta: 'San Martín', personas: 777114, desertores: 62328, tasa: 0.0802, zona_rural: false, pct_rural: 0.1278, provincias: [
    { nombre: 'MOYOBAMBA', etiqueta: 'Moyobamba', personas: 101756, desertores: 9214, tasa: 0.0905, zona_rural: false, pct_rural: 0.2954, distritos: [
      { nombre: 'CALZADA', etiqueta: 'Calzada', personas: 2640, desertores: 357, tasa: 0.1352, zona_rural: false, pct_rural: 0.2954 },
      { nombre: 'JEPELACIO', etiqueta: 'Jepelacio', personas: 8252, desertores: 1119, tasa: 0.1356, zona_rural: false, pct_rural: 0.2954 },
      { nombre: 'YANTALO', etiqueta: 'Yantalo', personas: 3708, desertores: 426, tasa: 0.1149, zona_rural: false, pct_rural: 0.2954 },
    ] },
    { nombre: 'RIOJA', etiqueta: 'Rioja', personas: 97605, desertores: 10016, tasa: 0.1026, zona_rural: false, pct_rural: 0.2369, distritos: [
      { nombre: 'AWAJUN', etiqueta: 'Awajun', personas: 7542, desertores: 1228, tasa: 0.1628, zona_rural: false, pct_rural: 0.2369 },
      { nombre: 'ELIAS SOPLIN VARGAS', etiqueta: 'Elias Soplin Vargas', personas: 8722, desertores: 1655, tasa: 0.1898, zona_rural: false, pct_rural: 0.2369 },
      { nombre: 'SAN FERNANDO', etiqueta: 'San Fernando', personas: 2339, desertores: 294, tasa: 0.1257, zona_rural: false, pct_rural: 0.2369 },
    ] },
    { nombre: 'SAN MARTIN', etiqueta: 'San Martín', personas: 209147, desertores: 12426, tasa: 0.0594, zona_rural: false, pct_rural: 0.1345, distritos: [
      { nombre: 'CACATACHI', etiqueta: 'Cacatachi', personas: 787, desertores: 101, tasa: 0.1283, zona_rural: false, pct_rural: 0.1345 },
      { nombre: 'LA BANDA DE SHILCAYO', etiqueta: 'La Banda de Shilcayo', personas: 10643, desertores: 1687, tasa: 0.1585, zona_rural: false, pct_rural: 0.1345 },
      { nombre: 'MORALES', etiqueta: 'Morales', personas: 10352, desertores: 1634, tasa: 0.1578, zona_rural: false, pct_rural: 0.1345 },
    ] },
  ] },
  { nombre: 'TACNA', etiqueta: 'Tacna', personas: 318647, desertores: 16692, tasa: 0.0524, zona_rural: false, pct_rural: 0.0647, provincias: [
  ] },
  { nombre: 'TUMBES', etiqueta: 'Tumbes', personas: 245757, desertores: 22946, tasa: 0.0934, zona_rural: false, pct_rural: 0.0, provincias: [
    { nombre: 'CONTRALMIRANTE VILLAR', etiqueta: 'Contralmirante Villar', personas: 21813, desertores: 1748, tasa: 0.0801, zona_rural: false, pct_rural: 0.1852, distritos: [
      { nombre: 'CANOAS DE PUNTA SAL', etiqueta: 'Canoas de Punta Sal', personas: 6678, desertores: 578, tasa: 0.0866, zona_rural: false, pct_rural: 0.1852 },
      { nombre: 'CASITAS', etiqueta: 'Casitas', personas: 2271, desertores: 126, tasa: 0.0555, zona_rural: false, pct_rural: 0.1852 },
      { nombre: 'ZORRITOS', etiqueta: 'Zorritos', personas: 12864, desertores: 1044, tasa: 0.0812, zona_rural: false, pct_rural: 0.1852 },
    ] },
    { nombre: 'TUMBES', etiqueta: 'Tumbes', personas: 172780, desertores: 14828, tasa: 0.0858, zona_rural: false, pct_rural: 0.047, distritos: [
      { nombre: 'CORRALES', etiqueta: 'Corrales', personas: 15184, desertores: 1535, tasa: 0.1011, zona_rural: false, pct_rural: 0.047 },
      { nombre: 'LA CRUZ', etiqueta: 'La Cruz', personas: 7385, desertores: 874, tasa: 0.1183, zona_rural: false, pct_rural: 0.047 },
      { nombre: 'TUMBES', etiqueta: 'Tumbes', personas: 135538, desertores: 11699, tasa: 0.0863, zona_rural: false, pct_rural: 0.047 },
    ] },
    { nombre: 'ZARUMILLA', etiqueta: 'Zarumilla', personas: 51164, desertores: 6370, tasa: 0.1245, zona_rural: false, pct_rural: 0.0632, distritos: [
      { nombre: 'AGUAS VERDES', etiqueta: 'Aguas Verdes', personas: 17479, desertores: 3059, tasa: 0.175, zona_rural: false, pct_rural: 0.0632 },
      { nombre: 'MATAPALO', etiqueta: 'Matapalo', personas: 3378, desertores: 383, tasa: 0.1134, zona_rural: false, pct_rural: 0.0632 },
      { nombre: 'ZARUMILLA', etiqueta: 'Zarumilla', personas: 25196, desertores: 2438, tasa: 0.0968, zona_rural: false, pct_rural: 0.0632 },
    ] },
  ] },
  { nombre: 'UCAYALI', etiqueta: 'Ucayali', personas: 523183, desertores: 60540, tasa: 0.1157, zona_rural: false, pct_rural: 0.0858, provincias: [
    { nombre: 'ATALAYA', etiqueta: 'Atalaya', personas: 42071, desertores: 8281, tasa: 0.1968, zona_rural: true, pct_rural: 0.5882, distritos: [
      { nombre: 'SEPAHUA', etiqueta: 'Sepahua', personas: 5855, desertores: 1074, tasa: 0.1834, zona_rural: true, pct_rural: 0.5882 },
      { nombre: 'TAHUANIA', etiqueta: 'Tahuania', personas: 6160, desertores: 1799, tasa: 0.292, zona_rural: true, pct_rural: 0.5882 },
      { nombre: 'YURUA', etiqueta: 'Yurua', personas: 1315, desertores: 417, tasa: 0.3171, zona_rural: true, pct_rural: 0.5882 },
    ] },
    { nombre: 'CORONEL PORTILLO', etiqueta: 'Coronel Portillo', personas: 419937, desertores: 43576, tasa: 0.1038, zona_rural: false, pct_rural: 0.1119, distritos: [
      { nombre: 'IPARIA', etiqueta: 'Iparia', personas: 6123, desertores: 1750, tasa: 0.2858, zona_rural: false, pct_rural: 0.1119 },
      { nombre: 'MASISEA', etiqueta: 'Masisea', personas: 8413, desertores: 1591, tasa: 0.1891, zona_rural: false, pct_rural: 0.1119 },
      { nombre: 'YARINACOCHA', etiqueta: 'Yarinacocha', personas: 44775, desertores: 5885, tasa: 0.1314, zona_rural: false, pct_rural: 0.1119 },
    ] },
    { nombre: 'PADRE ABAD', etiqueta: 'Padre Abad', personas: 58349, desertores: 8232, tasa: 0.1411, zona_rural: false, pct_rural: 0.3234, distritos: [
      { nombre: 'BOQUERON', etiqueta: 'Boqueron', personas: 1080, desertores: 277, tasa: 0.2565, zona_rural: false, pct_rural: 0.3234 },
      { nombre: 'CURIMANA', etiqueta: 'Curimana', personas: 6507, desertores: 1208, tasa: 0.1856, zona_rural: false, pct_rural: 0.3234 },
      { nombre: 'HUIPOCA', etiqueta: 'Huipoca', personas: 784, desertores: 220, tasa: 0.2806, zona_rural: false, pct_rural: 0.3234 },
    ] },
  ] },
]
