const mongoose = require('mongoose');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { MEETING_STATUSES, normalizeMeetingStatus } = require('../utils/meetingStatus');
const { encryptPassword, decryptPassword } = require('../utils/smtpCredentials');
const { allowedEmployeeMeetingDocumentTypes } = require('../utils/employeeMeetingDocument');

// ============================================================
// SCHEMAS
// ============================================================

const directivoSchema = new mongoose.Schema({
  empleadoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Empleado', default: null },
  tieneCuenta: { type: Boolean, default: false },
  nombre: { type: String, required: true },
  tipoPersona: { type: String, enum: ['fisica', 'moral'], default: 'fisica' },
  email: { type: String, required: true },
  area: { type: String, default: '' },
  areasACargo: { type: [String], default: [] },
  cargo: { type: String, default: '' },
  telefono: { type: String, default: '' },
  trabajadoresACargo: { type: Number, default: 0 },
  subareas: { type: [String], default: [] },
  esJefeEmpresa: { type: Boolean, default: false },
  asignacionConfirmada: { type: Boolean, default: true },
  activo: { type: Boolean, default: true }
}, { timestamps: true });

const fodaSchema = new mongoose.Schema({
  fortalezas: { type: [String], default: [] },
  debilidades: { type: [String], default: [] },
  oportunidades: { type: [String], default: [] },
  amenazas: { type: [String], default: [] }
}, { timestamps: true });

const acuerdoHistorialSchema = new mongoose.Schema({
  accion: { type: String, enum: ['creado', 'estado', 'archivado', 'reactivado'], required: true },
  estado: { type: String, enum: ['pendiente', 'en-proceso', 'completado'], required: true },
  actorNombre: { type: String, required: true, maxlength: 160 },
  actorEmail: { type: String, default: '', maxlength: 254 },
  actorTipo: { type: String, enum: ['organizador', 'directivo', 'sistema'], default: 'sistema' },
  registradoEn: { type: Date, default: Date.now }
}, { _id: true });

const acuerdoSchema = new mongoose.Schema({
  descripcion: { type: String, required: true },
  responsable: { type: String, default: '' },
  fechaCompromiso: { type: String, default: '' },
  estado: { type: String, enum: ['pendiente', 'en-proceso', 'completado'], default: 'pendiente' },
  activo: { type: Boolean, default: true },
  historial: { type: [acuerdoHistorialSchema], default: [] }
}, { timestamps: true });

const objetivoReunionSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true },
  descripcion: { type: String, default: '' },
  area: { type: String, default: '' },
  prioridad: { type: String, enum: ['alta', 'media', 'baja'], default: 'media' },
  progreso: { type: Number, default: 0, min: 0, max: 100 },
  status: { type: String, enum: ['pendiente', 'en-progreso', 'completado'], default: 'pendiente' },
  fechaDefinicion: { type: Date, default: Date.now }
}, { _id: true, timestamps: true });

const asistenciaReunionSchema = new mongoose.Schema({
  personaId: { type: String, required: true, trim: true, maxlength: 160 },
  nombre: { type: String, required: true, trim: true, maxlength: 160 },
  area: { type: String, default: '', trim: true, maxlength: 160 },
  tipo: { type: String, enum: ['directivo', 'colaborador', 'participante', 'invitado'], required: true },
  estatus: { type: String, enum: ['presente', 'ausente', 'retardo'], required: true },
  horaLlegada: { type: String, default: '', match: /^$|^([01]\d|2[0-3]):[0-5]\d$/ }
}, { _id: true });

const objetivoSchema = new mongoose.Schema({
  nombre: { type: String, required: true },
  prioridad: { type: String, enum: ['alta', 'media', 'baja'], default: 'media' },
  progreso: { type: Number, default: 0, min: 0, max: 100 },
  status: { type: String, enum: ['pendiente', 'en-progreso', 'completado'], default: 'pendiente' },
  descripcion: { type: String, default: '' },
  tasks: { type: [String], default: [] },
  tipoArea: { type: String, enum: ['general', 'especifico'], default: 'general' },
  areasInvolucradas: { type: [String], default: [] }
}, { timestamps: true });

const cronogramaAreaSchema = new mongoose.Schema({
  area: { type: String, required: true },
  tiempo: { type: String, default: '00:15' },
  indicadoresCompromiso: { type: [String], default: [] },
  indicadoresMetas: { type: [String], default: [] },
  documentos: { type: [String], default: [] }
}, { _id: true, timestamps: true });

const presentationAreaRangeSchema = new mongoose.Schema({
  area: { type: String, required: true, trim: true },
  paginaInicio: { type: Number, required: true, min: 1 },
  paginaFin: { type: Number, required: true, min: 1 }
}, { _id: false });

const documentoAreaSchema = new mongoose.Schema({
  area: { type: String, required: true },
  nombreArchivo: { type: String, required: true },
  tipo: { type: String, default: '' },
  url: { type: String, default: '' },
  esPresentacionPrincipal: { type: Boolean, default: false },
  rangosAreas: { type: [presentationAreaRangeSchema], default: [] },
  origen: { type: String, enum: ['organizador', 'empleado'], default: 'organizador' },
  empleadoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Empleado', default: null },
  nombreCargador: { type: String, default: '' },
  fechaSubida: { type: Date, default: Date.now }
}, { _id: true, timestamps: true });

const convocatoriaImagenSchema = new mongoose.Schema({
  nombreArchivo: { type: String, required: true },
  contentType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
  url: { type: String, required: true },
  cid: { type: String, required: true, match: /^[a-f0-9]{32}@quorum\.local$/ },
  fechaSubida: { type: Date, default: Date.now }
}, { _id: true });

const imagenParticipanteSchema = new mongoose.Schema({
  empleadoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Empleado', required: true },
  nombreCargador: { type: String, default: '' },
  nombreArchivo: { type: String, required: true },
  contentType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
  url: { type: String, required: true },
  fechaSubida: { type: Date, default: Date.now }
}, { _id: true });

const seguimientoSchema = new mongoose.Schema({
  titulo: { type: String, required: true },
  fecha: { type: String, required: true },
  hora: { type: String, required: true },
  lugar: { type: String, default: '' },
  duracion: { type: String, default: '' },
  objetivo: { type: String, default: '' },
  coordinador: { type: String, default: '' },
  participantes: { type: [String], default: [] },
  directivosSeleccionados: [{ type: mongoose.Schema.Types.ObjectId }],
  empleadosInvitados: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Empleado' }],
  departamentos: { type: [String], default: [] },
  agenda: { type: [String], default: [] },
  acuerdos: { type: [acuerdoSchema], default: [] },
  conclusion: { type: String, default: '' },
  minuta: { type: String, default: '' },
  status: { type: String, enum: MEETING_STATUSES, set: normalizeMeetingStatus, default: 'pendiente' },
  estado: { type: String, enum: MEETING_STATUSES, set: normalizeMeetingStatus, default: 'pendiente' },
  resultadoExitoso: { type: Boolean, default: false },
  tipoReunion: { type: String, default: 'check-in' },
  cronograma: { type: [cronogramaAreaSchema], default: [] },
  documentos: { type: [documentoAreaSchema], default: [] },
  indicadoresVinculados: { type: [String], default: [] },
  objetivosDefinidos: { type: [objetivoReunionSchema], default: [] }
}, { timestamps: true });

const reunionSchema = new mongoose.Schema({
  titulo: { type: String, required: true },
  fecha: { type: String, required: true },
  hora: { type: String, required: true },
  lugar: { type: String, default: '' },
  duracion: { type: String, default: '' },
  objetivo: { type: String, default: '' },
  coordinador: { type: String, default: '' },
  participantes: { type: [String], default: [] },
  directivosSeleccionados: [{ type: mongoose.Schema.Types.ObjectId }],
  empleadosInvitados: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Empleado' }],
  departamentos: { type: [String], default: [] },
  agenda: { type: [String], default: [] },
  acuerdos: { type: [acuerdoSchema], default: [] },
  asistencia: { type: [asistenciaReunionSchema], default: [] },
  conclusion: { type: String, default: '' },
  minuta: { type: String, default: '' },
  status: { type: String, enum: MEETING_STATUSES, set: normalizeMeetingStatus, default: 'pendiente' },
  estado: { type: String, enum: MEETING_STATUSES, set: normalizeMeetingStatus, default: 'pendiente' },
  resultadoExitoso: { type: Boolean, default: false },
  seguimientos: { type: [seguimientoSchema], default: [] },
  tipoReunion: { type: String, default: 'check-in' },
  esParaTodos: { type: Boolean, default: false },
  recurrenciaSemanal: { type: Boolean, default: false },
  recurrenciaActiva: { type: Boolean, default: false },
  serieReunionId: { type: String, default: '' },
  recurrenceOccurrenceKey: { type: String, default: undefined },
  recurrenceLockUntil: { type: Date, default: null },
  convocatoriaEnviada: { type: Boolean, default: false },
  fechaConvocatoria: { type: Date },
  convocatoriaImagenes: { type: [convocatoriaImagenSchema], default: [] },
  imagenesParticipantes: { type: [imagenParticipanteSchema], default: [] },
  cronograma: { type: [cronogramaAreaSchema], default: [] },
  documentos: { type: [documentoAreaSchema], default: [] },
  indicadoresVinculados: { type: [String], default: [] },
  objetivosDefinidos: { type: [objetivoReunionSchema], default: [] }
}, { timestamps: true });

const empresaSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true },
  tipoPersona: { type: String, enum: ['fisica', 'moral'], default: 'fisica' },
  razonSocial: { type: String, required: true, trim: true },
  rfc: { type: String, required: true, uppercase: true, trim: true, unique: true, index: true },
  domicilioFiscal: { type: String, default: '', trim: true },
  regimenFiscal: { type: String, default: '', trim: true },
  representanteLegal: { type: String, required: true, trim: true },
  telefonoContacto: { type: String, required: true, trim: true },
  verificacion: {
    estado: { type: String, enum: ['pendiente', 'aprobada', 'rechazada', 'suspendida'], default: 'pendiente' },
    rfcValidoLocalmente: { type: Boolean, default: false },
    notas: { type: String, default: '' },
    revisadoEn: { type: Date },
    revisadoPor: { type: String, default: '' }
  },
  mision: { type: String, required: true },
  vision: { type: String, required: true },
  correoConvocatorias: { type: String, default: '' },
  smtpConvocatorias: {
    provider: { type: String, enum: ['gmail', 'outlook', 'custom'] },
    email: { type: String, lowercase: true, trim: true },
    host: { type: String, trim: true },
    port: { type: Number },
    secure: { type: Boolean },
    encryptedPassword: { type: String, select: false },
    encryptionIv: { type: String, select: false },
    encryptionTag: { type: String, select: false },
    configuredAt: { type: Date }
  },
  valores: { type: [String], default: [] },
  estrategias: { type: [String], default: [] },
  metas: { type: [String], default: [] },
  indicadores: { type: [String], default: [] },
  departamentos: { type: [String], default: [] },
  subareasRegistradas: [{
    area: { type: String, required: true, trim: true },
    subareas: { type: [String], default: [] }
  }],
  directivos: { type: [directivoSchema], default: [] },
  objetivos: { type: [objetivoSchema], default: [] },
  codigoInvitacion: { type: String, unique: true, sparse: true },
  planEstrategico: {
    nombreArchivo: { type: String, default: '' },
    url: { type: String, default: '' },
    fechaSubida: { type: Date }
  },
  foda: { type: fodaSchema, default: () => ({}) },
}, { timestamps: true });

const usuarioSchema = new mongoose.Schema({
  empresaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Empresa', required: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  identityId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmpleadoCuenta', default: null },
  termsAcceptedAt: { type: Date },
  termsVersion: { type: String, default: '' }
}, { timestamps: true });

const empleadoCuentaSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true }
}, { timestamps: true });

const administradorConfigSchema = new mongoose.Schema({
  _id: { type: String, default: 'principal' },
  usuarioId: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true }
}, { timestamps: true });

const empleadoSchema = new mongoose.Schema({
  empresaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Empresa', required: true, index: true },
  nombre: { type: String, default: '', trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  identityId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmpleadoCuenta', default: null },
  tieneCuenta: { type: Boolean, default: false },
  rol: { type: String, enum: ['trabajador', 'directivo', ''], default: '' },
  area: { type: String, default: '', trim: true },
  areasACargo: { type: [String], default: [] },
  subarea: { type: String, default: '', trim: true },
  telefono: { type: String, default: '', trim: true },
  trabajadoresACargo: { type: Number, default: 0, min: 0 },
  misionPersonal: { type: String, default: '', trim: true, maxlength: 3000 },
  visionPersonal: { type: String, default: '', trim: true, maxlength: 3000 },
  valoresPersonales: { type: [String], default: [] },
  estrategiasPersonales: { type: [String], default: [] },
  metasPersonales: { type: [String], default: [] },
  fodaPersonal: { type: fodaSchema, default: () => ({}) },
  dirigeSubareas: { type: Boolean, default: false },
  subareas: { type: [String], default: [] },
  esJefeDepartamento: { type: Boolean, default: false },
  esJefeEmpresa: { type: Boolean, default: false },
  liderazgoConfirmado: { type: Boolean, default: false },
  jefaturaConfirmada: { type: Boolean, default: false },
  asignacionConfirmada: { type: Boolean, default: true }
}, { timestamps: true });

const reunionPersonalEmpleadoSchema = new mongoose.Schema({
  empresaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Empresa', required: true, index: true },
  empleadoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Empleado', required: true, index: true },
  titulo: { type: String, required: true, trim: true, maxlength: 160 },
  fecha: { type: String, required: true },
  hora: { type: String, required: true },
  lugar: { type: String, default: '', trim: true, maxlength: 200 },
  notas: { type: String, default: '', trim: true, maxlength: 3000 }
}, { timestamps: true });

const indicadorPersonalEmpleadoSchema = new mongoose.Schema({
  empresaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Empresa', required: true, index: true },
  empleadoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Empleado', required: true, index: true },
  area: { type: String, required: true, trim: true },
  nombre: { type: String, required: true, trim: true, maxlength: 160 },
  descripcion: { type: String, default: '', trim: true, maxlength: 1000 },
  prioridad: { type: String, enum: ['alta', 'media', 'baja'], default: 'media' },
  progreso: { type: Number, default: 0, min: 0, max: 100 },
  status: { type: String, enum: ['pendiente', 'en-progreso', 'completado'], default: 'pendiente' },
  tasks: { type: [String], default: [] },
  historialProgreso: [{
    progreso: { type: Number, required: true, min: 0, max: 100 },
    nota: { type: String, default: '', trim: true, maxlength: 500 },
    registradoPor: { type: String, enum: ['empleado', 'organizador'], required: true },
    registradoEn: { type: Date, default: Date.now }
  }],
  creadoPor: { type: String, enum: ['empleado', 'organizador'], required: true }
}, { timestamps: true });

indicadorPersonalEmpleadoSchema.index({ empresaId: 1, empleadoId: 1, updatedAt: -1 });

empresaSchema.pre('validate', function preventOversizedDocument() {
  if (!this.tipoPersona) {
    this.tipoPersona = 'fisica';
  }

  const estimatedBytes = Buffer.byteLength(JSON.stringify(this.toObject()), 'utf8');
  const safeDocumentLimit = 14 * 1024 * 1024;

  if (estimatedBytes > safeDocumentLimit) {
    const error = new Error('La información de la empresa es demasiado grande. Archiva reuniones o documentos antiguos antes de guardar más datos.');
    error.statusCode = 413;
    throw error;
  }

});

// Índices
usuarioSchema.index({ email: 1 }, { unique: true });
usuarioSchema.index({ identityId: 1 });
empleadoSchema.index({ empresaId: 1, email: 1 }, { unique: true });
empleadoSchema.index({ identityId: 1, tieneCuenta: 1 });
empresaSchema.index({ nombre: 1 });
empresaSchema.index({ 'verificacion.estado': 1, createdAt: -1 });
reunionSchema.add({ empresaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Empresa', required: true, index: true } });
reunionSchema.index({ empresaId: 1, fecha: -1 });
reunionSchema.index({ recurrenceOccurrenceKey: 1 }, { unique: true, sparse: true });

for (const schema of [reunionSchema, seguimientoSchema]) {
  schema.pre('validate', function () {
    // Also normalize documents hydrated from older database records when saved.
    const status = normalizeMeetingStatus(this.isModified('estado') ? this.estado : this.status || this.estado);
    this.status = status;
    this.estado = status;
  });
}

const Empresa = mongoose.model('Empresa', empresaSchema);
const Reunion = mongoose.model('Reunion', reunionSchema);
const Usuario = mongoose.model('Usuario', usuarioSchema);
const EmpleadoCuenta = mongoose.models.EmpleadoCuenta || mongoose.model('EmpleadoCuenta', empleadoCuentaSchema);
const AdministradorConfig = mongoose.model('AdministradorConfig', administradorConfigSchema);
const Empleado = mongoose.model('Empleado', empleadoSchema);
const ReunionPersonalEmpleado = mongoose.model('ReunionPersonalEmpleado', reunionPersonalEmpleadoSchema);
const IndicadorPersonalEmpleado = mongoose.model('IndicadorPersonalEmpleado', indicadorPersonalEmpleadoSchema);


const normalizeArea = value => String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const agreementActor = actor => ({
  actorNombre: String(actor?.nombre || actor?.email || 'Sistema').trim().slice(0, 160),
  actorEmail: String(actor?.email || '').trim().slice(0, 254),
  actorTipo: ['organizador', 'directivo'].includes(actor?.tipo) ? actor.tipo : 'sistema'
});
const agreementHistoryEntry = (accion, estado, actor) => ({
  accion,
  estado,
  ...agreementActor(actor),
  registradoEn: new Date()
});
const mergeAgreementRecords = (existingRecords, incomingRecords, actor) => {
  if (!Array.isArray(incomingRecords) || incomingRecords.length > 100) {
    const error = new Error('La lista de acuerdos no es válida.');
    error.statusCode = 400;
    throw error;
  }

  const existingById = new Map((existingRecords || []).map(record => [
    String(record._id),
    record.toObject ? record.toObject() : record
  ]));
  const retainedIds = new Set();
  const mergedRecords = incomingRecords.map(incoming => {
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      const error = new Error('Hay un acuerdo no válido.');
      error.statusCode = 400;
      throw error;
    }

    const incomingId = String(incoming._id || incoming.id || '');
    const previous = incomingId ? existingById.get(incomingId) : null;
    if (previous) retainedIds.add(incomingId);
    const estado = incoming.estado ?? previous?.estado ?? 'pendiente';
    if (!['pendiente', 'en-proceso', 'completado'].includes(estado)) {
      const error = new Error('El estado de un acuerdo no es válido.');
      error.statusCode = 400;
      throw error;
    }

    const historial = [...(previous?.historial || [])];
    if (!previous) {
      historial.push(agreementHistoryEntry('creado', estado, actor));
    } else if (previous.estado !== estado) {
      historial.push(agreementHistoryEntry('estado', estado, actor));
    }
    if (previous?.activo === false) {
      historial.push(agreementHistoryEntry('reactivado', estado, actor));
    }

    return {
      ...(previous?._id ? { _id: previous._id } : {}),
      descripcion: incoming.descripcion,
      responsable: incoming.responsable || '',
      fechaCompromiso: incoming.fechaCompromiso || '',
      estado,
      activo: true,
      historial
    };
  });

  for (const [id, previous] of existingById) {
    if (retainedIds.has(id)) continue;
    if (previous.activo === false) {
      mergedRecords.push(previous);
      continue;
    }
    mergedRecords.push({
      ...previous,
      activo: false,
      historial: [
        ...(previous.historial || []),
        agreementHistoryEntry('archivado', previous.estado, actor)
      ]
    });
  }
  return mergedRecords;
};
const validateSharedAreaObjectiveFields = data => {
  const invalid = (message) => {
    const error = new Error(message);
    error.statusCode = 400;
    throw error;
  };
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    invalid('Los datos del indicador no son válidos.');
  }
  if (data.nombre !== undefined
    && (typeof data.nombre !== 'string' || data.nombre.trim().length < 2 || data.nombre.trim().length > 160)) {
    invalid('El nombre del indicador debe tener entre 2 y 160 caracteres.');
  }
  if (data.descripcion !== undefined
    && (typeof data.descripcion !== 'string' || data.descripcion.trim().length > 1000)) {
    invalid('La descripción del indicador no puede superar los 1000 caracteres.');
  }
  if (data.prioridad !== undefined && !['alta', 'media', 'baja'].includes(data.prioridad)) {
    invalid('La prioridad del indicador no es válida.');
  }
  if (data.status !== undefined && !['pendiente', 'en-progreso', 'completado'].includes(data.status)) {
    invalid('El estado del indicador no es válido.');
  }
  if (data.progreso !== undefined
    && (!Number.isFinite(Number(data.progreso)) || Number(data.progreso) < 0 || Number(data.progreso) > 100)) {
    invalid('El avance del indicador debe estar entre 0 y 100.');
  }
  if (data.tasks !== undefined && (!Array.isArray(data.tasks)
    || data.tasks.length > 100
    || data.tasks.some(task => typeof task !== 'string' || task.trim().length > 200))) {
    invalid('La lista de pasos del indicador no es válida.');
  }
};
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeCronograma = (data = []) => {
  if (!Array.isArray(data) || !data.length) return [];

  return data.map((item, index) => ({
    area: item.area || item.departamento || `Área ${index + 1}`,
    tiempo: item.tiempo || item.time || '00:15',
    indicadoresCompromiso: Array.isArray(item.indicadoresCompromiso) ? item.indicadoresCompromiso : [],
    indicadoresMetas: Array.isArray(item.indicadoresMetas) ? item.indicadoresMetas : [],
    documentos: Array.isArray(item.documentos) ? item.documentos : []
  }));
};

// ============================================================
// MODELO CON MÉTODOS ESTÁTICOS
// ============================================================

class EmpresaModel {

  static async getEmployeeMeetings(empresaId, employeeProfile) {
    const employeeId = String(employeeProfile._id || employeeProfile.id);
    const managedAreas = [
      employeeProfile.area,
      ...(employeeProfile.dirigeSubareas ? employeeProfile.subareas || [] : [])
    ].filter(Boolean).map(normalizeArea);
    const isCompanyHead = Boolean(employeeProfile.esJefeEmpresa);
    const now = new Date();
    const meetings = await Reunion.find({
      empresaId,
      status: { $in: ['pendiente', 'en-progreso', 'en_curso'] }
    })
      .select('titulo fecha hora lugar duracion objetivo coordinador tipoReunion status estado participantes empleadosInvitados departamentos documentos imagenesParticipantes esParaTodos')
      .sort({ fecha: 1, hora: 1 })
      .lean();

    return meetings.reduce((result, reunion) => {
      const time = new Date(`${reunion.fecha}T${reunion.hora || '00:00'}`);
      const status = normalizeMeetingStatus(reunion.status || reunion.estado);
      if (Number.isNaN(time.getTime()) || (time < now && status !== 'en_curso')) return result;

      const invited = (reunion.empleadosInvitados || []).some(id => String(id) === employeeId);
      const isPersonalMeeting = reunion.tipoReunion === 'one-to-one';
      const allCompanyMeeting = Boolean(reunion.esParaTodos)
        || (!reunion.departamentos?.length && !reunion.empleadosInvitados?.length && !isPersonalMeeting);
      const areaMeeting = !isPersonalMeeting && (isCompanyHead
        || allCompanyMeeting
        || (reunion.departamentos || []).some(area => managedAreas.includes(normalizeArea(area)))
      );
      if (!invited && !areaMeeting) return result;

      const meeting = reunion;
      const category = invited && (isPersonalMeeting || !areaMeeting)
        ? 'personal'
        : 'empresa';
      result.push({
        ...meeting,
        id: reunion._id,
        status,
        categoriaEmpleado: category,
        documentos: (meeting.documentos || []).filter(documento => {
          const type = String(documento.tipo || '').toUpperCase();
          const sameArea = normalizeArea(documento.area) === normalizeArea(employeeProfile.area);
          return documento.origen === 'empleado'
            ? sameArea
            : type === 'PDF' || (allowedEmployeeMeetingDocumentTypes.includes(type) && sameArea);
        }),
        imagenesParticipantes: (meeting.imagenesParticipantes || [])
          .filter(image => String(image.empleadoId) === employeeId)
      });
      return result;
    }, []);
  }

  static async getEmployeePersonalMeetings(empresaId, empleadoId) {
    return ReunionPersonalEmpleado.find({ empresaId, empleadoId })
      .sort({ fecha: 1, hora: 1, createdAt: 1 })
      .lean();
  }

  static async createEmployeePersonalMeeting(empresaId, empleadoId, data) {
    const meeting = new ReunionPersonalEmpleado({
      empresaId,
      empleadoId,
      titulo: String(data.titulo || '').trim(),
      fecha: data.fecha,
      hora: data.hora,
      lugar: String(data.lugar || '').trim(),
      notas: String(data.notas || '').trim()
    });
    return meeting.save();
  }

  static async updateEmployeePersonalMeeting(empresaId, empleadoId, meetingId, data) {
    const meeting = await ReunionPersonalEmpleado.findOne({ _id: meetingId, empresaId, empleadoId });
    if (!meeting) {
      const error = new Error('No se encontró esa reunión personal.');
      error.statusCode = 404;
      throw error;
    }
    ['titulo', 'fecha', 'hora', 'lugar', 'notas'].forEach(field => {
      if (data[field] !== undefined) {
        meeting[field] = ['titulo', 'lugar', 'notas'].includes(field)
          ? String(data[field] || '').trim()
          : data[field];
      }
    });
    return meeting.save();
  }

  static async deleteEmployeePersonalMeeting(empresaId, empleadoId, meetingId) {
    const result = await ReunionPersonalEmpleado.deleteOne({ _id: meetingId, empresaId, empleadoId });
    if (!result.deletedCount) {
      const error = new Error('No se encontró esa reunión personal o ya fue eliminada.');
      error.statusCode = 404;
      throw error;
    }
  }

  static async getEmployeePersonalObjectives(empresaId, empleadoId) {
    return IndicadorPersonalEmpleado.find({ empresaId, empleadoId })
      .sort({ createdAt: -1 })
      .lean();
  }

  static async getEmployeeMeetingForSpreadsheetUpload(empresaId, employeeProfile, reunionId) {
    const reunion = await Reunion.findOne({ _id: reunionId, empresaId });
    if (!reunion) {
      const error = new Error('No se encontró la reunión seleccionada.');
      error.statusCode = 404;
      throw error;
    }
    if (normalizeMeetingStatus(reunion.status || reunion.estado) === 'finalizada') {
      const error = new Error('No se pueden agregar documentos a una reunión finalizada.');
      error.statusCode = 409;
      throw error;
    }
    const area = normalizeArea(employeeProfile.area);
    if (!area) {
      const error = new Error('Completa el departamento de tu perfil antes de subir documentos.');
      error.statusCode = 400;
      throw error;
    }
    const invited = (reunion.empleadosInvitados || [])
      .some(id => String(id) === String(employeeProfile._id));
    const companyWide = Boolean(reunion.esParaTodos)
      || (!reunion.departamentos?.length && !reunion.empleadosInvitados?.length
        && reunion.tipoReunion !== 'one-to-one');
    const areaParticipates = (reunion.departamentos || [])
      .some(department => normalizeArea(department) === area);
    const accessible = companyWide || areaParticipates || invited;
    if (!accessible) {
      const error = new Error('Solo puedes subir documentos a reuniones de tu área o a reuniones donde tengas invitación.');
      error.statusCode = 403;
      throw error;
    }
    if (!companyWide && !areaParticipates) {
      const error = new Error('Tu departamento no está asociado a esta reunión. No puedes adjuntar un documento de otra área.');
      error.statusCode = 403;
      throw error;
    }
    return reunion;
  }

  static async getEmployeeMeetingForImageUpload(empresaId, employeeProfile, reunionId) {
    const reunion = await Reunion.findOne({ _id: reunionId, empresaId });
    if (!reunion) {
      const error = new Error('No se encontró la reunión seleccionada.');
      error.statusCode = 404;
      throw error;
    }
    if (normalizeMeetingStatus(reunion.status || reunion.estado) === 'finalizada') {
      const error = new Error('No se pueden agregar imágenes a una reunión finalizada.');
      error.statusCode = 409;
      throw error;
    }

    const invited = (reunion.empleadosInvitados || [])
      .some(id => String(id) === String(employeeProfile._id));
    const employeeArea = normalizeArea(employeeProfile.area);
    const companyWide = Boolean(reunion.esParaTodos)
      || (!reunion.departamentos?.length && !reunion.empleadosInvitados?.length
        && reunion.tipoReunion !== 'one-to-one');
    const areaParticipates = employeeArea && (reunion.departamentos || [])
      .some(area => normalizeArea(area) === employeeArea);
    if (!invited && !companyWide && !areaParticipates) {
      const error = new Error('Solo puedes agregar imágenes a una reunión donde estés convocado.');
      error.statusCode = 403;
      throw error;
    }
    return reunion;
  }

  static async addEmployeeMeetingImages(empresaId, employeeProfile, reunionId, images) {
    if (!Array.isArray(images) || images.length < 1 || images.length > 4) {
      const error = new Error('Selecciona de 1 a 4 imágenes.');
      error.statusCode = 400;
      throw error;
    }

    await this.getEmployeeMeetingForImageUpload(empresaId, employeeProfile, reunionId);
    const employeeId = new mongoose.Types.ObjectId(String(employeeProfile._id));
    const imagesToAdd = images.map(image => ({
      ...image,
      _id: new mongoose.Types.ObjectId(),
      empleadoId: employeeId
    }));
    const employeeImageCount = {
      $size: {
        $filter: {
          input: { $ifNull: ['$imagenesParticipantes', []] },
          as: 'image',
          cond: { $eq: ['$$image.empleadoId', employeeId] }
        }
      }
    };
    const updatedMeeting = await Reunion.findOneAndUpdate(
      {
        _id: reunionId,
        empresaId,
        $expr: {
          $lte: [
            { $add: [employeeImageCount, imagesToAdd.length] },
            4
          ]
        }
      },
      { $push: { imagenesParticipantes: { $each: imagesToAdd } } },
      { new: true, runValidators: true }
    );
    if (!updatedMeeting) {
      const currentMeeting = await this.getEmployeeMeetingForImageUpload(
        empresaId,
        employeeProfile,
        reunionId
      );
      const currentCount = (currentMeeting.imagenesParticipantes || [])
        .filter(image => String(image.empleadoId) === String(employeeId)).length;
      const error = new Error(currentCount + imagesToAdd.length > 4
        ? 'Solo puedes subir 4 imágenes por reunión.'
        : 'No se pudieron guardar las imágenes. Inténtalo de nuevo.');
      error.statusCode = 409;
      throw error;
    }
    return imagesToAdd.map(image => updatedMeeting.imagenesParticipantes.id(image._id));
  }

  static async deleteEmployeeMeetingSpreadsheet(empresaId, employeeProfile, reunionId, documentoId) {
    const reunion = await this.getEmployeeMeetingForSpreadsheetUpload(
      empresaId,
      employeeProfile,
      reunionId
    );
    const documento = reunion.documentos.id(documentoId);
    if (!documento
      || documento.origen !== 'empleado'
      || String(documento.empleadoId || '') !== String(employeeProfile._id)) {
      const error = new Error('Solo puedes eliminar los documentos que tú subiste.');
      error.statusCode = 403;
      throw error;
    }
    if (!allowedEmployeeMeetingDocumentTypes.includes(String(documento.tipo || '').toUpperCase())) {
      const error = new Error('Solo puedes eliminar documentos permitidos que tú subiste.');
      error.statusCode = 400;
      throw error;
    }
    const deletedDocument = documento.toObject();
    reunion.documentos.pull(documentoId);
    const agendaArea = reunion.cronograma.find(item =>
      normalizeArea(item.area) === normalizeArea(deletedDocument.area)
    );
    const sameNamedDocumentRemains = reunion.documentos.some(item =>
      normalizeArea(item.area) === normalizeArea(deletedDocument.area)
        && item.nombreArchivo === deletedDocument.nombreArchivo
    );
    if (agendaArea && !sameNamedDocumentRemains) {
      agendaArea.documentos = agendaArea.documentos.filter(name => name !== deletedDocument.nombreArchivo);
    }
    await reunion.save();
    return deletedDocument;
  }

  static async getEmployeeMeetingSpreadsheetForInsights(empresaId, employeeProfile, reunionId, documentoId) {
    const reunion = await Reunion.findOne({ _id: reunionId, empresaId });
    if (!reunion) {
      const error = new Error('No se encontró la reunión seleccionada.');
      error.statusCode = 404;
      throw error;
    }
    const area = normalizeArea(employeeProfile.area);
    const managedAreas = [
      employeeProfile.area,
      ...(employeeProfile.dirigeSubareas ? employeeProfile.subareas || [] : [])
    ].filter(Boolean).map(normalizeArea);
    const invited = (reunion.empleadosInvitados || [])
      .some(id => String(id) === String(employeeProfile._id));
    const companyWide = Boolean(reunion.esParaTodos)
      || (!reunion.departamentos?.length && !reunion.empleadosInvitados?.length
        && reunion.tipoReunion !== 'one-to-one');
    const areaMeeting = reunion.tipoReunion !== 'one-to-one' && (
      employeeProfile.esJefeEmpresa
      || companyWide
      || (reunion.departamentos || []).some(department => managedAreas.includes(normalizeArea(department)))
    );
    if (!invited && !areaMeeting) {
      const error = new Error('No tienes acceso a esta reunión.');
      error.statusCode = 403;
      throw error;
    }
    const documento = reunion.documentos.id(documentoId);
    if (!documento || !['XLS', 'XLSX', 'XLSB'].includes(String(documento.tipo || '').toUpperCase())) {
      const error = new Error('No se encontró el documento Excel solicitado.');
      error.statusCode = 404;
      throw error;
    }
    if (!area || normalizeArea(documento.area) !== area) {
      const error = new Error('Solo puedes consultar los indicadores de los documentos de tu departamento.');
      error.statusCode = 403;
      throw error;
    }
    return documento;
  }

  static async getEmployeeTeamObjectives(empresaId, employeeProfile) {
    if (!this.isEmployeeAreaManager(employeeProfile)) {
      return [];
    }
    const company = await Empresa.findById(empresaId).select('departamentos');
    if (!company) return [];
    const managedAreas = this.getEmployeeManagedAreas(employeeProfile);
    if (!managedAreas.length) return [];

    const employees = await Empleado.find({
      empresaId,
      _id: { $ne: employeeProfile._id }
    })
      .select('_id nombre email rol area subarea tieneCuenta asignacionConfirmada')
      .lean();
    const managedEmployees = employees.filter(employee =>
      !employee.area
        ? employee.asignacionConfirmada === false
        : managedAreas.includes(normalizeArea(employee.area))
    );
    if (!managedEmployees.length) return [];

    const employeeById = new Map(managedEmployees.map(employee => [String(employee._id), employee]));
    const objectives = await IndicadorPersonalEmpleado.find({
      empresaId,
      empleadoId: { $in: managedEmployees.map(employee => employee._id) }
    })
      .sort({ createdAt: -1 })
      .lean();
    const objectivesByEmployee = new Map();

    objectives.forEach(objective => {
      const employeeId = String(objective.empleadoId);
      const employee = employeeById.get(employeeId);
      if (!employee) return;
      const employeeObjectives = objectivesByEmployee.get(employeeId) || [];
      employeeObjectives.push(objective);
      objectivesByEmployee.set(employeeId, employeeObjectives);
    });

    return managedEmployees.map(employee => {
      const employeeId = String(employee._id);
      return {
        empleadoId: employeeId,
        nombre: employee.nombre,
        email: employee.email,
        rol: employee.rol,
        area: employee.area,
        subarea: employee.subarea,
        tieneCuenta: Boolean(employee.tieneCuenta),
        asignacionPendiente: employee.asignacionConfirmada === false,
        indicadores: objectivesByEmployee.get(employeeId) || []
      };
    });
  }

  static getEmployeeManagedAreas(employeeProfile) {
    const assignedAreas = Array.isArray(employeeProfile?.areasACargo)
      ? employeeProfile.areasACargo
      : [];
    const areas = [employeeProfile?.area, ...assignedAreas];
    return [...new Set(areas.map(normalizeArea).filter(Boolean))];
  }

  static isEmployeeAreaManager(employeeProfile) {
    return employeeProfile?.rol === 'directivo'
      && employeeProfile.asignacionConfirmada !== false;
  }

  static async getEmployeeAreaObjectiveScope(empresaId, employeeProfile, company = null) {
    if (!this.isEmployeeAreaManager(employeeProfile)) {
      const error = new Error('Solo un directivo o jefe de área puede administrar indicadores compartidos.');
      error.statusCode = 403;
      throw error;
    }

    const companyDocument = company || await Empresa.findById(empresaId)
      .select('departamentos directivos subareasRegistradas objetivos');
    if (!companyDocument) {
      const error = new Error('No se encontró la empresa.');
      error.statusCode = 404;
      throw error;
    }

    const managedAreas = employeeProfile.esJefeEmpresa
      ? (companyDocument.departamentos || []).map(area => String(area).trim()).filter(Boolean)
      : this.getEmployeeManagedAreas(employeeProfile)
        .map(area => (companyDocument.departamentos || []).find(
          department => normalizeArea(department) === area
        ))
        .filter(Boolean);

    if (!managedAreas.length) {
      const error = new Error('No tienes un área asignada para administrar indicadores.');
      error.statusCode = 403;
      throw error;
    }

    const employeeSubareaManagers = await Empleado.find({ empresaId, dirigeSubareas: true })
      .select('area areasACargo subareas')
      .lean();
    const subareasByDepartment = this.getSubareasPorDepartamento(
      [...(companyDocument.directivos || []), ...employeeSubareaManagers],
      companyDocument.subareasRegistradas || []
    );
    const managedAreaKeys = new Set(managedAreas.map(normalizeArea));
    const targets = [
      ...managedAreas,
      ...Object.entries(subareasByDepartment)
        .filter(([area]) => managedAreaKeys.has(normalizeArea(area)))
        .flatMap(([, subareas]) => subareas)
    ];

    return {
      company: companyDocument,
      managedAreas,
      allowedTargets: new Map(targets.map(target => [normalizeArea(target), String(target).trim()]))
    };
  }

  static async addEmployeeManagedSubarea(empresaId, employeeId, areaValue, subareaValue) {
    const manager = await Empleado.findOne({ _id: employeeId, empresaId });
    const company = await Empresa.findById(empresaId)
      .select('departamentos directivos subareasRegistradas');
    if (!manager || !company || !this.isEmployeeAreaManager(manager)) {
      const error = new Error('No tienes permisos para crear subáreas.');
      error.statusCode = 403;
      throw error;
    }

    const area = (company.departamentos || []).find(
      department => normalizeArea(department) === normalizeArea(areaValue)
    );
    const managedAreas = this.getEmployeeManagedAreas(manager);
    if (!area || !managedAreas.includes(normalizeArea(area))) {
      const error = new Error('Solo puedes crear subáreas dentro de tus áreas asignadas.');
      error.statusCode = 403;
      throw error;
    }

    const subarea = String(subareaValue || '').trim();
    if (subarea.length < 2 || subarea.length > 120) {
      const error = new Error('El nombre de la subárea debe tener entre 2 y 120 caracteres.');
      error.statusCode = 400;
      throw error;
    }

    const existingSubareas = this.getSubareasPorDepartamento(
      [...(company.directivos || []), manager],
      company.subareasRegistradas || []
    );
    const areaSubareas = Object.entries(existingSubareas)
      .find(([department]) => normalizeArea(department) === normalizeArea(area))?.[1] || [];
    if (areaSubareas.some(item => normalizeArea(item) === normalizeArea(subarea))) {
      const error = new Error('Esa subárea ya está registrada en el área seleccionada.');
      error.statusCode = 409;
      throw error;
    }
    if (areaSubareas.length >= 30) {
      const error = new Error('El área ya alcanzó el límite de 30 subáreas.');
      error.statusCode = 409;
      throw error;
    }

    let registration = (company.subareasRegistradas || []).find(
      item => normalizeArea(item.area) === normalizeArea(area)
    );
    if (!registration) {
      company.subareasRegistradas.push({ area, subareas: [subarea] });
    } else {
      registration.subareas.push(subarea);
    }
    await company.save();
    return { area, subarea };
  }

  static async createEmployeeAreaObjective(empresaId, employeeProfile, data) {
    validateSharedAreaObjectiveFields(data);
    const { company, allowedTargets } = await this.getEmployeeAreaObjectiveScope(
      empresaId,
      employeeProfile
    );
    const requestedTargets = Array.isArray(data.areasInvolucradas)
      ? data.areasInvolucradas
      : [];
    if (data.tipoArea !== 'especifico' || !requestedTargets.length) {
      const error = new Error('Selecciona el área o subárea específica del indicador.');
      error.statusCode = 400;
      throw error;
    }
    const targets = [...new Set(requestedTargets.map(target => {
      const normalizedTarget = normalizeArea(target);
      const canonicalTarget = allowedTargets.get(normalizedTarget);
      if (!canonicalTarget) {
        const error = new Error('Solo puedes crear indicadores en tus áreas o subáreas asignadas.');
        error.statusCode = 403;
        throw error;
      }
      return canonicalTarget;
    }))];
    const objective = {
      nombre: String(data.nombre || '').trim(),
      prioridad: data.prioridad || 'media',
      progreso: Number(data.progreso) || 0,
      status: data.status || 'pendiente',
      descripcion: String(data.descripcion || '').trim(),
      tasks: Array.isArray(data.tasks) ? data.tasks : [],
      tipoArea: 'especifico',
      areasInvolucradas: targets
    };

    company.objetivos.push(objective);
    await company.save();
    return company.objetivos[company.objetivos.length - 1];
  }

  static async updateEmployeeAreaObjective(empresaId, employeeProfile, objectiveId, data) {
    validateSharedAreaObjectiveFields(data);
    const { company, allowedTargets } = await this.getEmployeeAreaObjectiveScope(
      empresaId,
      employeeProfile
    );
    const objective = company.objetivos.id(objectiveId);
    if (!objective || objective.tipoArea !== 'especifico'
      || !(objective.areasInvolucradas || []).length
      || objective.areasInvolucradas.some(target => !allowedTargets.has(normalizeArea(target)))) {
      const error = new Error('No se encontró un indicador de tus áreas asignadas.');
      error.statusCode = 404;
      throw error;
    }
    if (data.areasInvolucradas !== undefined) {
      const requestedTargets = Array.isArray(data.areasInvolucradas) ? data.areasInvolucradas : [];
      if (!requestedTargets.length || requestedTargets.some(target => !allowedTargets.has(normalizeArea(target)))) {
        const error = new Error('Selecciona únicamente tus áreas o subáreas asignadas.');
        error.statusCode = 403;
        throw error;
      }
      data.areasInvolucradas = [...new Set(requestedTargets.map(
        target => allowedTargets.get(normalizeArea(target))
      ))];
    }
    const updates = ['nombre', 'prioridad', 'progreso', 'status', 'descripcion', 'tasks', 'areasInvolucradas'];
    updates.forEach(field => {
      if (data[field] !== undefined) objective[field] = data[field];
    });
    validateSharedAreaObjectiveFields(objective.toObject());
    await company.save();
    return objective;
  }

  static async deleteEmployeeAreaObjective(empresaId, employeeProfile, objectiveId) {
    const { company, allowedTargets } = await this.getEmployeeAreaObjectiveScope(
      empresaId,
      employeeProfile
    );
    const objective = company.objetivos.id(objectiveId);
    if (!objective || objective.tipoArea !== 'especifico'
      || !(objective.areasInvolucradas || []).length
      || objective.areasInvolucradas.some(target => !allowedTargets.has(normalizeArea(target)))) {
      const error = new Error('No se encontró un indicador de tus áreas asignadas.');
      error.statusCode = 404;
      throw error;
    }
    company.objetivos.pull(objectiveId);
    await company.save();
  }

  static async addEmployeeToManagedArea(empresaId, managerId, profile) {
    const manager = await Empleado.findOne({ _id: managerId, empresaId });
    const company = await Empresa.findById(empresaId).select('departamentos directivos subareasRegistradas');
    if (!manager || !company || !this.isEmployeeAreaManager(manager)) {
      const error = new Error('No tienes permisos para administrar colaboradores.');
      error.statusCode = 403;
      throw error;
    }
    const area = String(profile.area || '').trim();
    const normalizedArea = normalizeArea(area);
    const managedAreas = this.getEmployeeManagedAreas(manager);
    if (!managedAreas.includes(normalizedArea)) {
      const error = new Error('Solo puedes agregar personas a las áreas que tienes asignadas.');
      error.statusCode = 403;
      throw error;
    }
    if (!(company.departamentos || []).some(department => normalizeArea(department) === normalizedArea)) {
      const error = new Error('Selecciona un área principal registrada por el organizador.');
      error.statusCode = 400;
      throw error;
    }
    const name = String(profile.nombre || '').trim();
    const email = String(profile.email || '').trim().toLowerCase();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      const error = new Error('Ingresa el nombre y un correo electrónico válido.');
      error.statusCode = 400;
      throw error;
    }
    const subarea = String(profile.subarea || '').trim();
    if (subarea) {
      const registeredSubareas = this.getSubareasPorDepartamento([
        ...(company.directivos || []),
        ...(await Empleado.find({ empresaId, dirigeSubareas: true }).select('area areasACargo subareas').lean())
      ], company.subareasRegistradas || []);
      const areaSubareas = Object.entries(registeredSubareas)
        .find(([department]) => normalizeArea(department) === normalizedArea)?.[1] || [];
      if (!areaSubareas.some(item => normalizeArea(item) === normalizeArea(subarea))) {
        const error = new Error('Selecciona una subárea registrada por el responsable del área.');
        error.statusCode = 400;
        throw error;
      }
    }

    let employee = await Empleado.findOne({ empresaId, email });
    const identity = await EmpleadoCuenta.findOne({ email }).select('_id').lean();
    if (employee?.rol === 'directivo') {
      const error = new Error('Ese correo pertenece a un directivo. Pide al organizador que gestione su asignación.');
      error.statusCode = 409;
      throw error;
    }
    if (employee?.asignacionConfirmada !== false
      && employee?.area
      && !managedAreas.includes(normalizeArea(employee.area))) {
      const error = new Error('Ese colaborador ya está asignado a un área que no tienes a cargo.');
      error.statusCode = 403;
      throw error;
    }
    if (!employee) {
      employee = new Empleado({
        empresaId,
        email,
        identityId: identity?._id || null,
        tieneCuenta: Boolean(identity)
      });
    } else if (identity) {
      employee.identityId = identity._id;
    }
    employee.nombre = name;
    employee.rol = 'trabajador';
    employee.area = area;
    employee.areasACargo = [];
    employee.subarea = subarea;
    employee.esJefeDepartamento = false;
    employee.esJefeEmpresa = false;
    employee.dirigeSubareas = false;
    employee.subareas = [];
    employee.liderazgoConfirmado = true;
    employee.jefaturaConfirmada = true;
    employee.asignacionConfirmada = true;
    employee.tieneCuenta = Boolean(employee.identityId);
    await employee.save();
    await IndicadorPersonalEmpleado.updateMany(
      { empresaId, empleadoId: employee._id },
      { $set: { area } }
    );
    const profileData = await this.getEmpleadoProfile(empresaId, employee._id);
    return { ...profileData, tieneCuenta: Boolean(employee.tieneCuenta) };
  }

  static async getCompanyOrganizationChart(empresaId) {
    const company = await Empresa.findById(empresaId).select('departamentos directivos subareasRegistradas').lean();
    if (!company) return [];
    const employees = await Empleado.find({ empresaId })
      .select('nombre email rol area areasACargo subarea esJefeDepartamento esJefeEmpresa subareas tieneCuenta asignacionConfirmada')
      .sort({ nombre: 1 })
      .lean();
    const registeredDirectors = (company.directivos || [])
      .filter(director => director.activo !== false)
      .map(director => ({
        nombre: director.nombre,
        area: director.area,
        areasACargo: director.areasACargo || [],
        cargo: director.cargo || (director.esJefeEmpresa ? 'Dirección de empresa' : 'Dirección de área'),
        esJefeEmpresa: Boolean(director.esJefeEmpresa),
        email: String(director.email || '').toLowerCase(),
        subareas: director.subareas || []
      }));
    employees.filter(employee => employee.rol === 'directivo').forEach(employee => {
      const email = String(employee.email || '').toLowerCase();
      if (!registeredDirectors.some(director => director.email === email)) {
        registeredDirectors.push({
          nombre: employee.nombre,
          area: employee.area,
          areasACargo: employee.areasACargo || [],
          cargo: employee.esJefeEmpresa ? 'Dirección de empresa' : 'Dirección de área',
          esJefeEmpresa: Boolean(employee.esJefeEmpresa),
          email,
          subareas: employee.subareas || []
        });
      }
    });

    const departments = [...new Set((company.departamentos || []).map(area => String(area).trim()).filter(Boolean))];
    return departments.map(area => {
      const departmentKey = normalizeArea(area);
      const directors = registeredDirectors.filter(director => {
        const areas = director.areasACargo?.length ? director.areasACargo : [director.area];
        return director.esJefeEmpresa
          || areas.some(item => normalizeArea(item) === departmentKey);
      });
      const areaEmployees = employees.filter(employee =>
        employee.rol !== 'directivo'
          && employee.asignacionConfirmada !== false
          && normalizeArea(employee.area) === departmentKey
      );
      const subareaNames = [...new Set([
        ...directors.flatMap(director => director.subareas || []),
        ...(company.subareasRegistradas || [])
          .filter(item => normalizeArea(item.area) === departmentKey)
          .flatMap(item => item.subareas || []),
        ...areaEmployees.map(employee => employee.subarea)
      ].map(item => String(item || '').trim()).filter(Boolean))];
      const subareas = subareaNames.map(name => ({
        nombre: name,
        empleados: areaEmployees
          .filter(employee => normalizeArea(employee.subarea) === normalizeArea(name))
          .map(employee => ({ nombre: employee.nombre || 'Colaborador', rol: employee.rol || 'trabajador' }))
      }));
      const employeesWithoutSubarea = areaEmployees
        .filter(employee => !employee.subarea)
        .map(employee => ({ nombre: employee.nombre || 'Colaborador', rol: employee.rol || 'trabajador' }));
      return {
        nombre: area,
        directivos: directors.map(director => ({ nombre: director.nombre || 'Directivo', cargo: director.cargo })),
        empleados: employeesWithoutSubarea,
        subareas
      };
    });
  }

  static async createEmployeePersonalObjective(empresaId, empleadoId, area, data, creadoPor) {
    const progreso = Number(data.progreso) || 0;
    const objective = new IndicadorPersonalEmpleado({
      empresaId,
      empleadoId,
      area,
      nombre: String(data.nombre || '').trim(),
      descripcion: String(data.descripcion || '').trim(),
      prioridad: data.prioridad || 'media',
      progreso,
      status: data.status || 'pendiente',
      tasks: Array.isArray(data.tasks) ? data.tasks : [],
      historialProgreso: [{
        progreso,
        nota: String(data.notaAvance || '').trim() || 'Avance inicial',
        registradoPor: creadoPor
      }],
      creadoPor
    });
    return objective.save();
  }

  static async updateEmployeePersonalObjective(empresaId, empleadoId, objectiveId, data, registradoPor = 'empleado') {
    const objective = await IndicadorPersonalEmpleado.findOne({ _id: objectiveId, empresaId, empleadoId });
    if (!objective) {
      const error = new Error('No se encontró ese indicador personal.');
      error.statusCode = 404;
      throw error;
    }
    const nextProgress = data.progreso === undefined ? objective.progreso : Number(data.progreso);
    const progressNote = String(data.notaAvance || '').trim();
    if ((data.progreso !== undefined && nextProgress !== Number(objective.progreso)) || progressNote) {
      objective.historialProgreso = objective.historialProgreso || [];
      objective.historialProgreso.push({
        progreso: nextProgress,
        nota: progressNote,
        registradoPor
      });
    }
    ['nombre', 'descripcion', 'prioridad', 'progreso', 'status', 'tasks'].forEach(field => {
      if (data[field] !== undefined) objective[field] = data[field];
    });
    return objective.save();
  }

  static async deleteEmployeePersonalObjective(empresaId, empleadoId, objectiveId) {
    const objective = await IndicadorPersonalEmpleado.findOne({ _id: objectiveId, empresaId, empleadoId });
    if (!objective) {
      const error = new Error('No se encontró ese indicador personal.');
      error.statusCode = 404;
      throw error;
    }
    await objective.deleteOne();
  }

  static async validateInvitedEmployees(empresaId, employeeIds = []) {
    if (!Array.isArray(employeeIds) || employeeIds.length === 0) return [];
    const uniqueIds = [...new Set(employeeIds.map(id => String(id)))];
    if (uniqueIds.some(id => !mongoose.isValidObjectId(id))) {
      const error = new Error('La lista de colaboradores invitados contiene identificadores no válidos.');
      error.statusCode = 400;
      throw error;
    }
    const employees = await Empleado.find({
      _id: { $in: uniqueIds },
      empresaId
    }).select('_id');
    if (employees.length !== uniqueIds.length) {
      const error = new Error('Solo puedes invitar colaboradores con cuenta vinculada a esta empresa.');
      error.statusCode = 400;
      throw error;
    }
    return employees.map(employee => employee._id);
  }

  // ---------- CREAR EMPRESA COMPLETA ----------
  static async createEmpresaCompleta(data) {
    try {
      const foda = {
        fortalezas: data.fortalezas || [],
        debilidades: data.debilidades || [],
        oportunidades: data.oportunidades || [],
        amenazas: data.amenazas || []
      };

      const objetivos = (data.objetivos || [])
        .filter(obj => obj?.nombre?.trim())
        .map(obj => ({
          nombre: obj.nombre.trim(),
          prioridad: obj.prioridad || 'media',
          progreso: obj.progreso || 0,
          status: obj.status || 'pendiente',
          descripcion: obj.descripcion || '',
          tasks: obj.tasks || [],
          tipoArea: obj.tipoArea || 'general',
          areasInvolucradas: obj.areasInvolucradas || []
        }));

      const empresa = new Empresa({
        nombre: data.nombre,
        tipoPersona: data.tipoPersona || 'fisica',
        razonSocial: data.razonSocial,
        rfc: data.rfc,
        domicilioFiscal: data.domicilioFiscal || '',
        regimenFiscal: data.regimenFiscal || '',
        representanteLegal: data.representanteLegal,
        telefonoContacto: data.telefonoContacto,
        verificacion: {
          estado: 'pendiente',
          rfcValidoLocalmente: data.rfcValidoLocalmente === true
        },
        mision: data.mision,
        vision: data.vision,
        valores: data.valores || [],
        estrategias: data.estrategias || [],
        metas: data.metas || [],
        indicadores: data.indicadores || [],
        departamentos: data.departamentos || [],
        directivos: data.directivos || [],
        correoConvocatorias: data.correoConvocatorias || '',
        objetivos,
        codigoInvitacion: `QRM-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
        foda,
      });

      if (data.email && data.passwordHash) {
        let identity = data.identityId
          ? await EmpleadoCuenta.findById(data.identityId)
          : await EmpleadoCuenta.findOne({ email: String(data.email).trim().toLowerCase() });
        if (data.identityId && !identity) {
          throw new Error('No se encontró la identidad de acceso vinculada a la empresa.');
        }
        if (identity && identity.email !== String(data.email).trim().toLowerCase()) {
          throw new Error('La identidad de acceso no corresponde al correo de la empresa.');
        }
        if (!identity) {
          identity = await EmpleadoCuenta.create({
            email: String(data.email).trim().toLowerCase(),
            passwordHash: data.passwordHash
          });
        }
        await empresa.save();
        await Usuario.create({
          empresaId: empresa._id,
          email: String(data.email).trim().toLowerCase(),
          passwordHash: data.passwordHash,
          identityId: identity._id,
          termsAcceptedAt: data.termsAcceptedAt,
          termsVersion: data.termsVersion
        });
      } else {
        await empresa.save();
      }

      return { id: empresa._id, success: true };
    } catch (error) {
      console.error('Error en createEmpresaCompleta:', error.message);
      throw error;
    }
  }

  // ---------- OBTENER EMPRESA COMPLETA ----------
  static async getEmpresaCompleta(empresaId) {
    try {
      const [empresa, reuniones] = await Promise.all([
        Empresa.findById(empresaId).lean(),
        Reunion.find({ empresaId }).sort({ fecha: -1, createdAt: -1 }).lean()
      ]);
      if (!empresa) return null;

      const empresaData = { ...empresa };
      delete empresaData.objetivos;
      delete empresaData.smtpConvocatorias;

      const smtpConvocatorias = empresa.smtpConvocatorias?.email
        ? {
          configured: true,
          provider: empresa.smtpConvocatorias.provider,
          email: empresa.smtpConvocatorias.email,
          host: empresa.smtpConvocatorias.host,
          port: empresa.smtpConvocatorias.port,
          secure: empresa.smtpConvocatorias.secure
        }
        : { configured: false };
      return {
        empresa: empresaData,
        foda: empresa.foda || {},
        objetivos: empresa.objetivos || [],
        reuniones: reuniones.map(meeting => ({
          ...meeting,
          status: normalizeMeetingStatus(meeting.status || meeting.estado),
          estado: normalizeMeetingStatus(meeting.status || meeting.estado),
          seguimientos: (meeting.seguimientos || []).map(followup => ({ ...followup, status: normalizeMeetingStatus(followup.status || followup.estado), estado: normalizeMeetingStatus(followup.status || followup.estado) }))
        })),
        directivos: empresa.directivos || [],
        smtpConvocatorias,
      };
    } catch (error) {
      console.error('Error en getEmpresaCompleta:', error.message);
      throw error;
    }
  }

  static async getStrategicPlan(empresaId) {
    const empresa = await Empresa.findById(empresaId).select('planEstrategico').lean();
    if (!empresa) return null;
    return empresa.planEstrategico || null;
  }

  static async getCompanyExportData(empresaId) {
    const empresa = await Empresa.findById(empresaId)
      .select('nombre mision vision valores estrategias metas indicadores departamentos directivos foda')
      .lean();
    if (!empresa) {
      const error = new Error('Empresa no encontrada.');
      error.statusCode = 404;
      throw error;
    }

    const empleados = await Empleado.find({ empresaId, tieneCuenta: true })
      .select('nombre email rol area subarea telefono trabajadoresACargo dirigeSubareas subareas esJefeDepartamento esJefeEmpresa')
      .sort({ nombre: 1 })
      .lean();
    const indicadores = empleados.length
      ? await IndicadorPersonalEmpleado.find({
        empresaId,
        empleadoId: { $in: empleados.map(empleado => empleado._id) }
      })
        .select('empleadoId area nombre descripcion prioridad progreso status tasks createdAt updatedAt')
        .sort({ area: 1, nombre: 1 })
        .lean()
      : [];
    const indicadoresPorEmpleado = new Map();
    indicadores.forEach(indicador => {
      const empleadoId = String(indicador.empleadoId);
      const employeeIndicators = indicadoresPorEmpleado.get(empleadoId) || [];
      employeeIndicators.push(indicador);
      indicadoresPorEmpleado.set(empleadoId, employeeIndicators);
    });

    return {
      empresa,
      empleados: empleados.map(empleado => ({
        ...empleado,
        indicadores: indicadoresPorEmpleado.get(String(empleado._id)) || []
      }))
    };
  }

  static getSubareasPorDepartamento(directivos = [], subareasRegistradas = []) {
    const subareasByDepartment = {};
    const departmentNames = new Map();
    const sources = [
      ...directivos,
      ...subareasRegistradas.map(item => ({ area: item.area, subareas: item.subareas || [] }))
    ];
    sources.forEach(directivo => {
      const areas = [...new Set([directivo.area, ...(directivo.areasACargo || [])]
        .map(area => String(area || '').trim())
        .filter(Boolean))];
      areas.forEach(area => {
        const key = normalizeArea(area);
        const departmentName = departmentNames.get(key) || area;
        departmentNames.set(key, departmentName);
        const existing = subareasByDepartment[departmentName] || [];
        const combined = [...existing, ...(directivo.subareas || [])]
          .map(subarea => String(subarea).trim())
          .filter(Boolean);
        const uniqueSubareas = new Map();
        combined.forEach(subarea => {
          const key = normalizeArea(subarea);
          if (!uniqueSubareas.has(key)) uniqueSubareas.set(key, subarea);
        });
        subareasByDepartment[departmentName] = [...uniqueSubareas.values()];
      });
    });
    return subareasByDepartment;
  }

  static async getEmployeePortalData(empresaId) {
    const empresa = await Empresa.findById(empresaId)
      .select('nombre representanteLegal departamentos directivos subareasRegistradas');
    if (!empresa) return null;
    const empleadosDirectivos = await Empleado.find({ empresaId, dirigeSubareas: true })
      .select('area areasACargo subareas')
      .lean();
    const directivosConSubareas = [...(empresa.directivos || []), ...empleadosDirectivos];
    return {
      empresa: {
        id: empresa._id,
        nombre: empresa.nombre,
        representanteLegal: empresa.representanteLegal,
        departamentos: empresa.departamentos,
        subareasPorDepartamento: this.getSubareasPorDepartamento(
          directivosConSubareas,
          empresa.subareasRegistradas || []
        )
      },
      organigrama: [],
      reuniones: []
    };
  }

  static async getEmployeeCompanyByCode(companyCode) {
    const empresa = await Empresa.findOne({
      codigoInvitacion: String(companyCode || '').trim().toUpperCase()
    }).select('_id nombre departamentos directivos subareasRegistradas');
    if (!empresa) {
      const error = new Error('El código de invitación no existe. Verifica el código con el organizador.');
      error.statusCode = 404;
      throw error;
    }
    const empleadosDirectivos = await Empleado.find({ empresaId: empresa._id, dirigeSubareas: true })
      .select('area areasACargo subareas')
      .lean();
    return {
      id: empresa._id,
      nombre: empresa.nombre,
      departamentos: empresa.departamentos || [],
      subareasPorDepartamento: this.getSubareasPorDepartamento([
        ...(empresa.directivos || []),
        ...empleadosDirectivos
      ], empresa.subareasRegistradas || []),
      organigrama: []
    };
  }

  static async registerEmpleado({ companyCode, nombre, email, password, area, subarea, verifiedCompanyAccountId }) {
    const empresa = await Empresa.findOne({ codigoInvitacion: String(companyCode || '').trim().toUpperCase() })
      .select('_id departamentos directivos subareasRegistradas verificacion.estado');
    if (!empresa) {
      const error = new Error('El código de invitación no existe. Solicita el código vigente al organizador.');
      error.statusCode = 404;
      throw error;
    }
    if (empresa.verificacion?.estado === 'suspendida') {
      const error = new Error('La empresa esta suspendida. No se pueden registrar colaboradores.');
      error.statusCode = 403;
      throw error;
    }
    const selectedArea = String(area || '').trim();
    const normalizedArea = normalizeArea(selectedArea);
    if (!selectedArea || !(empresa.departamentos || []).some(department =>
      normalizeArea(department) === normalizedArea
    )) {
      const error = new Error('Selecciona un departamento registrado en la empresa.');
      error.statusCode = 400;
      throw error;
    }
    const selectedSubarea = String(subarea || '').trim();
    const subareaManagers = await Empleado.find({ empresaId: empresa._id, dirigeSubareas: true })
      .select('area areasACargo subareas')
      .lean();
    const subareasByDepartment = this.getSubareasPorDepartamento([
      ...(empresa.directivos || []),
      ...subareaManagers
    ], empresa.subareasRegistradas || []);
    const registeredSubareas = Object.entries(subareasByDepartment)
      .find(([department]) => normalizeArea(department) === normalizedArea)?.[1] || [];
    if (registeredSubareas.length && !selectedSubarea) {
      const error = new Error('Selecciona el área derivada en la que estás asignado.');
      error.statusCode = 400;
      throw error;
    }
    if (selectedSubarea && !registeredSubareas.some(item => normalizeArea(item) === normalizeArea(selectedSubarea))) {
      const error = new Error('Selecciona un área derivada registrada para el departamento elegido.');
      error.statusCode = 400;
      throw error;
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const existingEmployee = await Empleado.findOne({ empresaId: empresa._id, email: normalizedEmail });
    const manualDirector = empresa.directivos.find(
      directivo => String(directivo.email || '').trim().toLowerCase() === normalizedEmail
    );
    if (manualDirector && !existingEmployee?.identityId) {
      const error = new Error('Esta cuenta directiva fue asignada por la empresa y no puede reclamarse desde el registro público. Pide al organizador que habilite tu acceso.');
      error.statusCode = 403;
      error.code = 'DIRECTOR_ACCOUNT_REQUIRES_ORGANIZER';
      throw error;
    }
    if (existingEmployee) {
      if (existingEmployee.identityId || existingEmployee.tieneCuenta) {
        const error = new Error('Ya existe una cuenta de colaborador con este correo. Inicia sesión para continuar.');
        error.statusCode = 409;
        error.code = 'EMPLOYEE_ACCOUNT_EXISTS';
        throw error;
      }
      if (String(verifiedCompanyAccountId || '') !== String(empresa._id)) {
        const error = new Error('Este perfil ya está registrado por la empresa. Pide al organizador que te habilite el acceso antes de iniciar sesión.');
        error.statusCode = 403;
        error.code = 'EMPLOYEE_ACCOUNT_REQUIRES_ORGANIZER';
        throw error;
      }
    }

    let identity = await EmpleadoCuenta.findOne({ email: normalizedEmail });
    if (identity) {
      if (!await bcrypt.compare(String(password), identity.passwordHash)) {
        const error = new Error('La contraseña no coincide con la cuenta de colaborador existente.');
        error.statusCode = 401;
        throw error;
      }
    } else {
      const companyAccount = await Usuario.findOne({ email: normalizedEmail })
        .select('_id identityId passwordHash');
      if (companyAccount) {
        if (companyAccount.identityId) {
          const error = new Error('La identidad organizadora está temporalmente incompleta. Contacta al responsable de Quorum.');
          error.statusCode = 409;
          throw error;
        }
        if (!await bcrypt.compare(String(password), companyAccount.passwordHash)) {
          const error = new Error('La contraseña no coincide con tu cuenta existente.');
          error.statusCode = 401;
          throw error;
        }
        identity = await EmpleadoCuenta.create({
          email: normalizedEmail,
          passwordHash: companyAccount.passwordHash
        });
        companyAccount.identityId = identity._id;
        await companyAccount.save();
      } else {
        try {
          identity = await EmpleadoCuenta.create({
            email: normalizedEmail,
            passwordHash: await bcrypt.hash(String(password), 10)
          });
        } catch (error) {
          if (error.code !== 11000) throw error;
          identity = await EmpleadoCuenta.findOne({ email: normalizedEmail });
          if (!identity || !await bcrypt.compare(String(password), identity.passwordHash)) throw error;
        }
      }
    }
    const employeeData = {
      empresaId: empresa._id,
      identityId: identity._id,
      nombre: String(nombre || manualDirector?.nombre || '').trim(),
      email: normalizedEmail,
      tieneCuenta: true,
      asignacionConfirmada: Boolean(manualDirector),
      rol: manualDirector ? 'directivo' : '',
      area: manualDirector?.area || selectedArea,
      subarea: manualDirector ? '' : selectedSubarea,
      areasACargo: manualDirector?.areasACargo || [],
      telefono: manualDirector?.telefono || '',
      trabajadoresACargo: manualDirector?.trabajadoresACargo || 0,
      dirigeSubareas: Boolean(manualDirector?.subareas?.length),
      subareas: manualDirector?.subareas || [],
      esJefeDepartamento: Boolean(manualDirector && !manualDirector.esJefeEmpresa),
      esJefeEmpresa: Boolean(manualDirector?.esJefeEmpresa),
      liderazgoConfirmado: Boolean(manualDirector),
      jefaturaConfirmada: Boolean(manualDirector)
    };
    const empleado = existingEmployee
      ? Object.assign(existingEmployee, employeeData)
      : await Empleado.create(employeeData);
    if (existingEmployee) {
      empleado.nombre = String(nombre || empleado.nombre).trim();
      if (empleado.asignacionConfirmada === false) {
        empleado.area = selectedArea;
        empleado.subarea = selectedSubarea;
      }
      await empleado.save();
    }
    if (manualDirector) {
      manualDirector.empleadoId = empleado._id;
      manualDirector.tieneCuenta = true;
      await empresa.save();
    }
    return {
      id: empleado._id,
      empresaId: empresa._id,
      identityId: identity._id,
      departamentos: empresa.departamentos || [],
      subareasPorDepartamento,
      profileComplete: Boolean(empleado.asignacionConfirmada !== false
        && empleado.liderazgoConfirmado
        && empleado.jefaturaConfirmada)
    };
  }

  static async getCompanyAccountForEmployee(email) {
    const usuario = await Usuario.findOne({ email: String(email || '').trim().toLowerCase() })
      .select('empresaId passwordHash');
    if (!usuario) return null;
    return { empresaId: usuario.empresaId, passwordHash: usuario.passwordHash };
  }

  static async getEmployeeIdentity(email) {
    return EmpleadoCuenta.findOne({ email: String(email || '').trim().toLowerCase() })
      .select('_id email passwordHash')
      .lean();
  }

  static async getEmployeeMembership(identityId, empresaId) {
    const employee = await Empleado.findOne({
      identityId,
      empresaId,
      tieneCuenta: true
    }).select('_id empresaId');
    return employee ? { id: employee._id, empresaId: employee.empresaId } : null;
  }

  static async getEmployeeIdentityForLogin(email, password) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    let identity = await EmpleadoCuenta.findOne({ email: normalizedEmail })
      .select('_id email passwordHash')
      .lean();
    let companyAccount = await Usuario.findOne({ email: normalizedEmail })
      .select('_id empresaId email passwordHash identityId')
      .lean();
    if (!identity && !companyAccount) return null;

    if (!identity && companyAccount) {
      if (companyAccount.identityId) {
        const error = new Error('La identidad organizadora está temporalmente incompleta. Contacta al responsable de Quorum.');
        error.statusCode = 409;
        throw error;
      }
      if (!await bcrypt.compare(String(password || ''), companyAccount.passwordHash)) return null;
      const created = await EmpleadoCuenta.create({
        email: normalizedEmail,
        passwordHash: companyAccount.passwordHash
      });
      identity = { _id: created._id, email: normalizedEmail, passwordHash: created.passwordHash };
      await Usuario.updateOne(
        { _id: companyAccount._id },
        { $set: { identityId: identity._id } }
      );
      companyAccount.identityId = identity._id;
    }

    if (companyAccount && String(companyAccount.identityId || '') !== String(identity._id)) {
      const [employeePasswordValid, companyPasswordValid] = await Promise.all([
        bcrypt.compare(String(password || ''), identity.passwordHash),
        bcrypt.compare(String(password || ''), companyAccount.passwordHash)
      ]);
      if (!employeePasswordValid && !companyPasswordValid) return null;
      return { requiresAccountLinking: true };
    } else if (!await bcrypt.compare(String(password || ''), identity.passwordHash)) {
      return null;
    }

    const companies = await Empresa.find({
      directivos: {
        $elemMatch: {
          email: { $regex: `^${escapeRegex(normalizedEmail)}$`, $options: 'i' },
          tieneCuenta: { $ne: true }
        }
      }
    }).select('_id directivos');
    for (const company of companies) {
      await this.syncManualDirectivoMembers(company);
    }

    const employees = await Empleado.find({ identityId: identity._id, tieneCuenta: true })
      .select('_id empresaId nombre asignacionConfirmada rol esJefeEmpresa area liderazgoConfirmado jefaturaConfirmada dirigeSubareas subareas')
      .lean();
    const companyIds = employees.map(employee => employee.empresaId);
    if (companyAccount) companyIds.push(companyAccount.empresaId);
    const companiesById = new Map((await Empresa.find({ _id: { $in: companyIds } })
      .select('_id nombre verificacion.estado')
      .lean())
      .map(company => [String(company._id), company]));

    const memberships = employees
      .map(employee => {
        const company = companiesById.get(String(employee.empresaId));
        if (!company || company.verificacion?.estado === 'suspendida') return null;
        const missingProfileFields = this.getMissingEmployeeProfileFields(employee);
        return {
          id: employee._id,
          role: 'employee',
          empresaId: employee.empresaId,
          companyName: company.nombre,
          profileComplete: missingProfileFields.length === 0,
          missingProfileFields
        };
      })
      .filter(Boolean);
    if (companyAccount) {
      const company = companiesById.get(String(companyAccount.empresaId));
      if (company && company.verificacion?.estado !== 'suspendida') {
        memberships.push({
          id: companyAccount._id,
          role: 'company',
          empresaId: companyAccount.empresaId,
          companyName: company.nombre
        });
      }
    }
    memberships.sort((first, second) => first.companyName.localeCompare(second.companyName));

    return { identity, memberships };
  }

  static async unifyAccountCredentials({ email, organizerPassword, employeePassword, newPassword }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const [companyAccount, identity] = await Promise.all([
      Usuario.findOne({ email: normalizedEmail }).select('_id passwordHash identityId'),
      EmpleadoCuenta.findOne({ email: normalizedEmail }).select('_id email passwordHash')
    ]);
    if (!companyAccount || !identity || String(companyAccount.identityId || '') === String(identity._id)) {
      const error = new Error('No hay dos accesos pendientes de vincular para ese correo.');
      error.statusCode = 409;
      throw error;
    }
    const [organizerPasswordValid, employeePasswordValid] = await Promise.all([
      bcrypt.compare(String(organizerPassword || ''), companyAccount.passwordHash),
      bcrypt.compare(String(employeePassword || ''), identity.passwordHash)
    ]);
    if (!organizerPasswordValid || !employeePasswordValid) {
      const error = new Error('Una o más contraseñas actuales no son correctas.');
      error.statusCode = 401;
      throw error;
    }

    const passwordHash = await bcrypt.hash(String(newPassword), 10);
    const previousIdentityId = companyAccount.identityId || null;
    const identityUpdate = await EmpleadoCuenta.updateOne(
      { _id: identity._id, passwordHash: identity.passwordHash },
      { $set: { passwordHash } }
    );
    if (!identityUpdate.matchedCount) {
      const error = new Error('La identidad del colaborador cambió mientras se vinculaba.');
      error.statusCode = 409;
      throw error;
    }
    try {
      const userUpdate = await Usuario.updateOne(
        { _id: companyAccount._id, identityId: previousIdentityId },
        { $set: { identityId: identity._id, passwordHash } }
      );
      if (!userUpdate.matchedCount) {
        const error = new Error('La cuenta cambió mientras se vinculaba. Vuelve a intentarlo.');
        error.statusCode = 409;
        throw error;
      }
    } catch (error) {
      await EmpleadoCuenta.updateOne(
        { _id: identity._id, passwordHash },
        { $set: { passwordHash: identity.passwordHash } }
      );
      throw error;
    }
  }

  static async getLoginMembership(identityId, role, membershipId) {
    if (role === 'company') {
      const user = await Usuario.findOne({ _id: membershipId, identityId }).select('empresaId');
      if (!user) return null;
      const company = await Empresa.findById(user.empresaId).select('_id nombre verificacion.estado').lean();
      if (!company || company.verificacion?.estado === 'suspendida') return null;
      return {
        id: user._id,
        role,
        empresaId: user.empresaId,
        companyName: company.nombre
      };
    }
    if (role !== 'employee') return null;
    const employee = await Empleado.findOne({
      _id: membershipId,
      identityId,
      tieneCuenta: true
    })
      .select('_id empresaId nombre asignacionConfirmada rol esJefeEmpresa area liderazgoConfirmado jefaturaConfirmada dirigeSubareas subareas')
      .lean();
    if (!employee) return null;
    const company = await Empresa.findById(employee.empresaId).select('_id nombre verificacion.estado').lean();
    if (!company || company.verificacion?.estado === 'suspendida') return null;
    const missingProfileFields = this.getMissingEmployeeProfileFields(employee);
    return {
      id: employee._id,
      role,
      empresaId: employee.empresaId,
      companyName: company.nombre,
      profileComplete: missingProfileFields.length === 0,
      missingProfileFields
    };
  }

  static getMissingEmployeeProfileFields(profile) {
    const missing = [];
    if (profile.asignacionConfirmada === false) missing.push('asignación por un directivo');
    if (!String(profile.nombre || '').trim()) missing.push('nombre completo');
    if (!['trabajador', 'directivo'].includes(profile.rol)) missing.push('puesto');
    if (!profile.esJefeEmpresa && !String(profile.area || '').trim()) missing.push('departamento');
    if (!profile.liderazgoConfirmado || !profile.jefaturaConfirmada) {
      missing.push('responsabilidad de jefatura');
    }
    if (profile.dirigeSubareas
      && !(Array.isArray(profile.subareas) && profile.subareas.some(item => String(item).trim()))) {
      missing.push('subáreas a cargo');
    }
    return missing;
  }

  static async completeEmpleadoProfile(empresaId, empleadoId, profile) {
    const empleado = await Empleado.findOne({ _id: empleadoId, empresaId });
    if (!empleado) {
      const error = new Error('No se encontró el perfil del colaborador.');
      error.statusCode = 404;
      throw error;
    }
    const empresa = await Empresa.findById(empleado.empresaId)
      .select('departamentos directivos subareasRegistradas');
    if (!empresa) {
      const error = new Error('La empresa vinculada ya no existe.');
      error.statusCode = 404;
      throw error;
    }
    if (empleado.asignacionConfirmada === false) {
      const error = new Error('Un directivo debe asignar tu área antes de que puedas completar el perfil.');
      error.statusCode = 403;
      throw error;
    }
    const area = String(profile.area || '').trim();
    const subarea = String(profile.subarea || '').trim();
    const rol = String(profile.rol || '').trim();
    const jefatura = String(profile.jefatura || '');
    if (!['ninguna', 'departamento', 'empresa'].includes(jefatura)) {
      const error = new Error('Indica si eres jefe de departamento, jefe de la empresa o si no tienes una jefatura.');
      error.statusCode = 400;
      throw error;
    }
    const esJefeDepartamento = Boolean(profile.esJefeDepartamento);
    const esJefeEmpresa = Boolean(profile.esJefeEmpresa);
    if (esJefeDepartamento !== (jefatura === 'departamento') || esJefeEmpresa !== (jefatura === 'empresa')) {
      const error = new Error('La responsabilidad de jefatura seleccionada no coincide con el perfil.');
      error.statusCode = 400;
      throw error;
    }
    const tieneJefaturaAprobada = Boolean(empleado.esJefeDepartamento || empleado.esJefeEmpresa);
    if ((esJefeDepartamento || esJefeEmpresa) && !tieneJefaturaAprobada) {
      const error = new Error('La jefatura debe ser asignada por el organizador de la empresa.');
      error.statusCode = 403;
      throw error;
    }
    if (profile.dirigeSubareas && !empleado.dirigeSubareas) {
      const error = new Error('La responsabilidad de subáreas debe ser asignada por el organizador de la empresa.');
      error.statusCode = 403;
      throw error;
    }
    if (!['trabajador', 'directivo'].includes(rol)) {
      const error = new Error('Selecciona si eres trabajador o directivo.');
      error.statusCode = 400;
      throw error;
    }
    if (rol === 'directivo' && empleado.rol !== 'directivo') {
      const error = new Error('El puesto de directivo debe asignarlo el organizador de la empresa.');
      error.statusCode = 403;
      throw error;
    }
    if (empleado.rol === 'directivo' && rol !== 'directivo') {
      const error = new Error('El puesto de directivo solo puede cambiarlo el organizador de la empresa.');
      error.statusCode = 403;
      throw error;
    }
    if ((tieneJefaturaAprobada || esJefeDepartamento || esJefeEmpresa) && rol !== 'directivo') {
      const error = new Error('Las jefaturas deben registrarse con el rol de directivo.');
      error.statusCode = 400;
      throw error;
    }
    if (tieneJefaturaAprobada && normalizeArea(area) !== normalizeArea(empleado.area)) {
      const error = new Error('El departamento de una jefatura debe cambiarlo el organizador de la empresa.');
      error.statusCode = 403;
      throw error;
    }
    if (normalizeArea(empleado.area) && normalizeArea(area) !== normalizeArea(empleado.area)) {
      const error = new Error('El departamento asignado debe cambiarlo el organizador de la empresa.');
      error.statusCode = 403;
      throw error;
    }
    if ((!esJefeEmpresa || area) && !(empresa.departamentos || []).some(department =>
      normalizeArea(department) === normalizeArea(area)
    )) {
      const error = new Error('Selecciona un área registrada en tu empresa.');
      error.statusCode = 400;
      throw error;
    }
    const registeredSubareas = this.getSubareasPorDepartamento(
      empresa.directivos || [],
      empresa.subareasRegistradas || []
    );
    const areaSubareas = Object.entries(registeredSubareas)
      .find(([department]) => normalizeArea(department) === normalizeArea(area))?.[1] || [];
    const dirigeSubareas = Boolean(empleado.dirigeSubareas);
    const managerSubareas = rol === 'directivo' && dirigeSubareas
      ? (Array.isArray(empleado.subareas) ? empleado.subareas : []).map(item => String(item).trim()).filter(Boolean)
      : [];
    if (rol === 'directivo' && dirigeSubareas && !managerSubareas.length) {
      const error = new Error('Escribe al menos una subárea para que los colaboradores puedan seleccionarla.');
      error.statusCode = 400;
      throw error;
    }
    const keepCurrentSubarea = areaSubareas.length === 0
      && normalizeArea(subarea) === normalizeArea(empleado.subarea)
      && normalizeArea(area) === normalizeArea(empleado.area);
    if (subarea && !keepCurrentSubarea
      && ![...areaSubareas, ...managerSubareas].some(item => normalizeArea(item) === normalizeArea(subarea))) {
      const error = new Error('Selecciona una subárea registrada por el responsable de tu departamento.');
      error.statusCode = 400;
      throw error;
    }
    empleado.nombre = String(profile.nombre || empleado.nombre).trim();
    empleado.rol = tieneJefaturaAprobada ? 'directivo' : rol;
    empleado.area = area;
    empleado.subarea = subarea;
    empleado.telefono = String(profile.telefono || '').trim();
    empleado.dirigeSubareas = dirigeSubareas;
    empleado.subareas = dirigeSubareas ? [...new Set(managerSubareas)] : [];
    empleado.esJefeDepartamento = Boolean(empleado.esJefeDepartamento);
    empleado.esJefeEmpresa = Boolean(empleado.esJefeEmpresa);
    empleado.liderazgoConfirmado = true;
    empleado.jefaturaConfirmada = true;
    empleado.asignacionConfirmada = true;
    await this.syncEmpleadoDirectivo(empleado);
    await empleado.save();
    await IndicadorPersonalEmpleado.updateMany(
      { empresaId: empleado.empresaId, empleadoId: empleado._id },
      { $set: { area: empleado.area } }
    );
    return this.getEmpleadoProfile(empresaId, empleadoId);
  }

  static async updateEmployeePersonalStrategy(empresaId, empleadoId, data) {
    const empleado = await Empleado.findOne({ _id: empleadoId, empresaId });
    if (!empleado) {
      const error = new Error('No se encontró el perfil del colaborador.');
      error.statusCode = 404;
      throw error;
    }
    if (data.trabajadoresACargo !== undefined) {
      if (!empleado.esJefeDepartamento) {
        const error = new Error('Solo una jefatura de departamento puede actualizar la cantidad de personas a su cargo.');
        error.statusCode = 403;
        throw error;
      }
      empleado.trabajadoresACargo = Number(data.trabajadoresACargo);
    }
    ['misionPersonal', 'visionPersonal'].forEach(field => {
      if (data[field] !== undefined) empleado[field] = String(data[field] || '').trim();
    });
    ['valoresPersonales', 'estrategiasPersonales', 'metasPersonales'].forEach(field => {
      if (data[field] !== undefined) empleado[field] = data[field];
    });
    if (data.fodaPersonal !== undefined) {
      empleado.fodaPersonal = data.fodaPersonal;
    }
    if (data.trabajadoresACargo !== undefined) {
      await this.syncEmpleadoDirectivo(empleado);
    }
    await empleado.save();
    return this.getEmpleadoProfile(empresaId, empleadoId);
  }

  static async syncEmpleadoDirectivo(empleado, session = null, previousEmail = '') {
    let companyQuery = Empresa.findById(empleado.empresaId);
    if (session) companyQuery = companyQuery.session(session);
    const empresa = await companyQuery;
    if (!empresa) {
      const error = new Error('No se encontró la empresa vinculada.');
      error.statusCode = 404;
      throw error;
    }
    const email = String(empleado.email || '').trim().toLowerCase();
    const oldEmail = String(previousEmail || '').trim().toLowerCase();
    const emailIndex = empresa.directivos.findIndex(
      directivo => String(directivo.empleadoId || '') === String(empleado._id)
        || [email, oldEmail].includes(String(directivo.email || '').trim().toLowerCase())
    );

    if (empleado.rol !== 'directivo') {
      if (emailIndex !== -1) {
        empresa.directivos.splice(emailIndex, 1);
        await empresa.save(session ? { session } : undefined);
      }
      return;
    }

    const area = String(empleado.area || '').trim();
    const managedAreas = [...new Set([area, ...(empleado.areasACargo || [])]
      .map(normalizeArea)
      .filter(Boolean))];
    const areaIndex = empresa.directivos.findIndex(directivo => {
      if (String(directivo.empleadoId || '') === String(empleado._id)
        || [email, oldEmail].includes(String(directivo.email || '').trim().toLowerCase())) return false;
      const otherManagedAreas = [...new Set([
        directivo.area,
        ...(directivo.areasACargo || [])
      ].map(normalizeArea).filter(Boolean))];
      return managedAreas.some(assignedArea => otherManagedAreas.includes(assignedArea));
    });
    if (areaIndex !== -1) {
      const error = new Error('Ya hay un directivo registrado para esta área. Pide al organizador que revise el registro antes de continuar.');
      error.statusCode = 409;
      throw error;
    }

    const directorData = {
      empleadoId: empleado._id,
      nombre: empleado.nombre || empleado.email,
      email,
      area,
      areasACargo: empleado.areasACargo || [],
      cargo: empleado.esJefeEmpresa
        ? 'Dirección de empresa'
        : empleado.esJefeDepartamento ? 'Jefe de área' : 'Directivo',
      telefono: empleado.telefono || '',
      trabajadoresACargo: empleado.trabajadoresACargo || 0,
      subareas: empleado.dirigeSubareas ? empleado.subareas || [] : [],
      esJefeEmpresa: Boolean(empleado.esJefeEmpresa),
      tieneCuenta: Boolean(empleado.tieneCuenta),
      activo: true
    };
    if (emailIndex !== -1) {
      Object.assign(empresa.directivos[emailIndex], directorData);
    } else {
      empresa.directivos.push(directorData);
    }
    await empresa.save(session ? { session } : undefined);
  }

  static async getEmpleadoProfile(empresaId, empleadoId) {
    return Empleado.findOne({ _id: empleadoId, empresaId })
      .select('empresaId nombre email tieneCuenta rol area areasACargo subarea telefono trabajadoresACargo misionPersonal visionPersonal valoresPersonales estrategiasPersonales metasPersonales fodaPersonal dirigeSubareas subareas esJefeDepartamento esJefeEmpresa liderazgoConfirmado jefaturaConfirmada asignacionConfirmada')
      .lean();
  }

  static async getEmployeeAreaObjectives(empresaId, employeeProfile) {
    if (!['directivo', 'trabajador'].includes(employeeProfile?.rol)
      || employeeProfile.asignacionConfirmada === false) {
      return [];
    }
    const company = await Empresa.findById(empresaId).select('objetivos departamentos directivos subareasRegistradas');
    if (!company) return [];
    const isManager = this.isEmployeeAreaManager(employeeProfile);
    const scopedAreas = isManager
      ? (await this.getEmployeeAreaObjectiveScope(empresaId, employeeProfile, company)).allowedTargets
      : new Map([employeeProfile.area, employeeProfile.subarea]
        .filter(Boolean)
        .map(area => [normalizeArea(area), String(area).trim()]));

    return (company.objetivos || [])
      .filter(objective => objective.tipoArea === 'especifico'
        && (objective.areasInvolucradas || []).some(area => scopedAreas.has(normalizeArea(area))))
      .map(objective => {
        const objectiveData = objective.toObject();
        objectiveData.canAdministrar = isManager
          && (objective.areasInvolucradas || []).length > 0
          && objective.areasInvolucradas.every(area => scopedAreas.has(normalizeArea(area)));
        return objectiveData;
      });
  }

  static async updateEmpleadoProfile(empresaId, empleadoId, profile) {
    const companyId = String(empresaId || '');
    const employeeId = String(empleadoId || '');
    if (!/^[a-f\d]{24}$/i.test(companyId)) {
      const error = new Error('No se pudo identificar la empresa para actualizar el colaborador.');
      error.statusCode = 403;
      throw error;
    }
    if (!/^[a-f\d]{24}$/i.test(employeeId)) {
      const error = new Error('El identificador del colaborador no es válido.');
      error.statusCode = 400;
      throw error;
    }
    const empleado = await Empleado.findOne({
      _id: new mongoose.Types.ObjectId(employeeId),
      empresaId: new mongoose.Types.ObjectId(companyId)
    });
    if (!empleado) {
      const error = new Error('No se encontró una cuenta de colaborador de esta empresa.');
      error.statusCode = 404;
      throw error;
    }
    const empresa = await Empresa.findById(empresaId)
      .select('departamentos directivos subareasRegistradas');
    const area = String(profile.area || '').trim();
    const subarea = String(profile.subarea || '').trim();
    const rol = String(profile.rol || '').trim();
    const esJefeDepartamento = Boolean(profile.esJefeDepartamento);
    const esJefeEmpresa = Boolean(profile.esJefeEmpresa);
    if (!['trabajador', 'directivo'].includes(rol)) {
      const error = new Error('Selecciona si la persona es trabajador o directivo.');
      error.statusCode = 400;
      throw error;
    }
    if ((esJefeDepartamento || esJefeEmpresa) && rol !== 'directivo') {
      const error = new Error('Las jefaturas deben registrarse con el rol de directivo.');
      error.statusCode = 400;
      throw error;
    }
    if ((!esJefeEmpresa || area) && !(empresa?.departamentos || []).some(department =>
      normalizeArea(department) === normalizeArea(area)
    )) {
      const error = new Error('Selecciona un área registrada en la empresa.');
      error.statusCode = 400;
      throw error;
    }
    const areasACargo = [...new Set((Array.isArray(profile.areasACargo) ? profile.areasACargo : [])
      .map(item => String(item).trim())
      .filter(Boolean))];
    if (areasACargo.some(assignedArea => !(empresa?.departamentos || []).some(department =>
      normalizeArea(department) === normalizeArea(assignedArea)
    ))) {
      const error = new Error('Todas las áreas a cargo deben existir en los departamentos de la empresa.');
      error.statusCode = 400;
      throw error;
    }
    const registeredSubareas = this.getSubareasPorDepartamento(
      empresa?.directivos || [],
      empresa?.subareasRegistradas || []
    );
    const areaSubareas = Object.entries(registeredSubareas)
      .find(([department]) => normalizeArea(department) === normalizeArea(area))?.[1] || [];
    const managerSubareas = rol === 'directivo' && profile.dirigeSubareas
      ? (Array.isArray(profile.subareas) ? profile.subareas : []).map(item => String(item).trim()).filter(Boolean)
      : [];
    if (rol === 'directivo' && profile.dirigeSubareas && !managerSubareas.length) {
      const error = new Error('Escribe al menos una subárea para que los colaboradores puedan seleccionarla.');
      error.statusCode = 400;
      throw error;
    }
    const keepCurrentSubarea = areaSubareas.length === 0
      && normalizeArea(subarea) === normalizeArea(empleado.subarea)
      && normalizeArea(area) === normalizeArea(empleado.area);
    if (subarea && !keepCurrentSubarea
      && ![...areaSubareas, ...managerSubareas].some(item => normalizeArea(item) === normalizeArea(subarea))) {
      const error = new Error('Selecciona una subárea registrada por el responsable de tu departamento.');
      error.statusCode = 400;
      throw error;
    }
    if (profile.email !== undefined) {
      const email = String(profile.email || '').trim().toLowerCase();
      if (email !== String(empleado.email || '').trim().toLowerCase()) {
        await this.updateEmployeeLoginEmail(empresaId, empleadoId, email);
        empleado.email = email;
      }
    }
    empleado.nombre = String(profile.nombre || '').trim();
    empleado.rol = rol;
    empleado.area = area;
    empleado.areasACargo = rol === 'directivo'
      ? [...new Set([area, ...areasACargo].filter(Boolean))]
      : [];
    empleado.subarea = subarea;
    empleado.telefono = String(profile.telefono || '').trim();
    empleado.trabajadoresACargo = Math.max(0, Number(profile.trabajadoresACargo) || 0);
    empleado.dirigeSubareas = rol === 'directivo' && Boolean(profile.dirigeSubareas);
    empleado.subareas = empleado.dirigeSubareas
      ? [...new Set((Array.isArray(profile.subareas) ? profile.subareas : [])
        .map(item => String(item).trim()).filter(Boolean))]
      : [];
    empleado.esJefeDepartamento = esJefeDepartamento;
    empleado.esJefeEmpresa = esJefeEmpresa;
    empleado.liderazgoConfirmado = true;
    empleado.jefaturaConfirmada = true;
    empleado.asignacionConfirmada = true;
    if (profile.passwordHash) {
      const identity = await EmpleadoCuenta.findOneAndUpdate(
        { email: empleado.email },
        { $set: { passwordHash: profile.passwordHash } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
      empleado.identityId = identity._id;
      empleado.tieneCuenta = true;
      await Usuario.updateMany(
        { identityId: identity._id },
        { $set: { passwordHash: profile.passwordHash } }
      );
    }
    await this.syncEmpleadoDirectivo(empleado);
    await empleado.save();
    await IndicadorPersonalEmpleado.updateMany(
      { empresaId, empleadoId: empleado._id },
      { $set: { area: empleado.area } }
    );
    return this.getEmpleadoProfile(empresaId, empleadoId);
  }

  static async createManualEmpleado(empresaId, profile) {
    const empresa = await Empresa.findById(empresaId)
      .select('departamentos directivos subareasRegistradas');
    if (!empresa) {
      const error = new Error('No se encontró la empresa.');
      error.statusCode = 404;
      throw error;
    }
    const nombre = String(profile.nombre || '').trim();
    const email = String(profile.email || '').trim().toLowerCase();
    const rol = String(profile.rol || '').trim();
    const area = String(profile.area || '').trim();
    const esJefeEmpresa = Boolean(profile.esJefeEmpresa);
    const areasACargo = [...new Set((Array.isArray(profile.areasACargo) ? profile.areasACargo : [])
      .map(item => String(item).trim())
      .filter(Boolean))];
    const passwordHash = String(profile.passwordHash || '');
    if (!nombre || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || !['trabajador', 'directivo'].includes(rol) || (!profile.identityId && !passwordHash)) {
      const error = new Error('Indica el nombre, un correo válido, el puesto y una contraseña inicial.');
      error.statusCode = 400;
      throw error;
    }
    if ((rol === 'directivo' && !esJefeEmpresa) || area) {
      if (!(empresa.departamentos || []).some(department => normalizeArea(department) === normalizeArea(area))) {
        const error = new Error('Selecciona un departamento registrado en la empresa.');
        error.statusCode = 400;
        throw error;
      }
    }
    if (areasACargo.some(assignedArea => !(empresa.departamentos || []).some(department =>
      normalizeArea(department) === normalizeArea(assignedArea)
    ))) {
      const error = new Error('Todas las áreas a cargo deben existir en los departamentos de la empresa.');
      error.statusCode = 400;
      throw error;
    }
    if (rol === 'trabajador' && esJefeEmpresa) {
      const error = new Error('El responsable de la empresa debe registrarse con el puesto de directivo.');
      error.statusCode = 400;
      throw error;
    }
    const assignedAreas = [...new Set([area, ...areasACargo].map(normalizeArea).filter(Boolean))];
    if (rol === 'directivo' && !esJefeEmpresa
      && (empresa.directivos || []).some(directivo => {
        const otherAreas = [...new Set([directivo.area, ...(directivo.areasACargo || [])]
          .map(normalizeArea)
          .filter(Boolean))];
        return assignedAreas.some(assignedArea => otherAreas.includes(assignedArea));
      })) {
      const error = new Error('Una o más áreas seleccionadas ya tienen directivo asignado.');
      error.statusCode = 409;
      throw error;
    }
    if (await Empleado.exists({ empresaId, email })) {
      const error = new Error('Ya existe una persona con ese correo. Revisa el directorio.');
      error.statusCode = 409;
      throw error;
    }
    const subareas = [...new Set((Array.isArray(profile.subareas) ? profile.subareas : [])
      .map(item => String(item).trim()).filter(Boolean))];
    const subarea = String(profile.subarea || '').trim();
    if (subarea) {
      const subareaManagers = await Empleado.find({ empresaId, dirigeSubareas: true })
        .select('area areasACargo subareas')
        .lean();
      const registeredSubareas = this.getSubareasPorDepartamento([
        ...(empresa.directivos || []),
        ...subareaManagers
      ], empresa.subareasRegistradas || []);
      const areaSubareas = Object.entries(registeredSubareas)
        .find(([department]) => normalizeArea(department) === normalizeArea(area))?.[1] || [];
      if (!areaSubareas.some(item => normalizeArea(item) === normalizeArea(subarea))) {
        const error = new Error('Selecciona una subárea registrada para el departamento.');
        error.statusCode = 400;
        throw error;
      }
    }
    if (rol === 'directivo' && profile.dirigeSubareas && !subareas.length) {
      const error = new Error('Agrega al menos una subárea o desactiva la opción de dirigir subáreas.');
      error.statusCode = 400;
      throw error;
    }
    let identity = profile.identityId
      ? await EmpleadoCuenta.findById(profile.identityId)
      : await EmpleadoCuenta.findOne({ email });
    if (identity && identity.email !== email) {
      const error = new Error('La cuenta no corresponde al correo indicado.');
      error.statusCode = 409;
      throw error;
    }
    if (identity && !profile.identityId) {
      const error = new Error('Ese correo ya tiene una cuenta. La persona debe vincularse con su contraseña actual.');
      error.statusCode = 409;
      throw error;
    }
    if (!identity) {
      const passwordHash = String(profile.passwordHash || '');
      if (!passwordHash) {
        const error = new Error('La cuenta necesita una contraseña inicial.');
        error.statusCode = 400;
        throw error;
      }
      identity = await EmpleadoCuenta.create({ email, passwordHash });
    }
    const empleado = await Empleado.create({
      empresaId,
      nombre,
      email,
      identityId: identity._id,
      tieneCuenta: true,
      rol,
      area,
      subarea,
      areasACargo: rol === 'directivo'
        ? [...new Set([area, ...areasACargo].filter(Boolean))]
        : [],
      telefono: String(profile.telefono || '').trim(),
      trabajadoresACargo: Math.max(0, Number(profile.trabajadoresACargo) || 0),
      dirigeSubareas: rol === 'directivo' && Boolean(profile.dirigeSubareas),
      subareas: rol === 'directivo' && profile.dirigeSubareas ? subareas : [],
      esJefeDepartamento: rol === 'directivo' && Boolean(profile.esJefeDepartamento),
      esJefeEmpresa,
      liderazgoConfirmado: true,
      jefaturaConfirmada: true,
      asignacionConfirmada: true
    });
    if (rol === 'directivo') {
      empresa.directivos.push({
        empleadoId: empleado._id,
        tieneCuenta: true,
        nombre,
        email,
        area,
        areasACargo: empleado.areasACargo,
        cargo: esJefeEmpresa
          ? 'Dirección de empresa'
          : empleado.esJefeDepartamento ? 'Jefe de área' : 'Directivo',
        telefono: empleado.telefono,
        trabajadoresACargo: empleado.trabajadoresACargo,
        subareas: empleado.subareas,
        esJefeEmpresa,
        activo: true
      });
      await empresa.save();
    }
    return this.getEmpleadoProfile(empresaId, empleado._id);
  }

  static async deleteEmpleado(empresaId, empleadoId) {
    const empleado = await Empleado.findOne({ _id: empleadoId, empresaId }).select('_id email identityId');
    if (!empleado) {
      const error = new Error('No se encontró a esa persona en el directorio de la empresa.');
      error.statusCode = 404;
      throw error;
    }
    const email = String(empleado.email || '').trim().toLowerCase();
    await Promise.all([
      Reunion.updateMany(
        { empresaId, status: { $in: ['pendiente', 'en-progreso', 'en_curso'] } },
        { $pull: { empleadosInvitados: empleado._id } }
      ),
      ReunionPersonalEmpleado.deleteMany({ empresaId, empleadoId: empleado._id }),
      IndicadorPersonalEmpleado.deleteMany({ empresaId, empleadoId: empleado._id }),
      Empresa.updateOne(
        { _id: empresaId },
        { $pull: { directivos: { email } } }
      )
    ]);
    await Empleado.deleteOne({ _id: empleado._id, empresaId });
    if (empleado.identityId && !await Empleado.exists({ identityId: empleado.identityId })
      && !await Usuario.exists({ identityId: empleado.identityId })) {
      await EmpleadoCuenta.deleteOne({ _id: empleado.identityId });
    }
    return { id: empleado._id };
  }

  static async getEmpleadoDirectory(empresaId) {
    const empleados = await Empleado.find({ empresaId })
      .select('nombre email tieneCuenta rol area areasACargo subarea telefono trabajadoresACargo dirigeSubareas subareas esJefeDepartamento esJefeEmpresa liderazgoConfirmado jefaturaConfirmada asignacionConfirmada createdAt')
      .sort({ nombre: 1 })
      .lean();
    return empleados;
  }

  static async syncManualDirectivoMembers(empresa) {
    const manualDirectivos = (empresa.directivos || []).filter(directivo => !directivo.tieneCuenta);
    const manualEmails = manualDirectivos.map(directivo => String(directivo.email || '').trim().toLowerCase());
    await this.validateManualDirectivoMembers(empresa, manualEmails);
    await Empleado.deleteMany({
      empresaId: empresa._id,
      tieneCuenta: false,
      rol: 'directivo',
      email: { $nin: manualEmails }
    });

    for (const directivo of manualDirectivos) {
      const email = String(directivo.email || '').trim().toLowerCase();
      let empleado = await Empleado.findOne({ empresaId: empresa._id, email });
      const identity = await EmpleadoCuenta.findOne({ email }).select('_id').lean();
      if (!empleado) {
        empleado = new Empleado({
          empresaId: empresa._id,
          email,
          identityId: identity?._id || null,
          tieneCuenta: Boolean(identity)
        });
      } else if (identity) {
        empleado.identityId = identity._id;
      }
      if (empleado.identityId) {
        empleado.nombre = String(directivo.nombre || empleado.nombre).trim();
        empleado.rol = 'directivo';
        empleado.area = String(directivo.area || '').trim();
        empleado.areasACargo = directivo.areasACargo || [];
        empleado.telefono = String(directivo.telefono || '').trim();
        empleado.trabajadoresACargo = Math.max(0, Number(directivo.trabajadoresACargo) || 0);
        empleado.dirigeSubareas = Boolean(directivo.subareas?.length);
        empleado.subareas = directivo.subareas || [];
        empleado.esJefeDepartamento = Boolean(empleado.area && !directivo.esJefeEmpresa);
        empleado.esJefeEmpresa = Boolean(directivo.esJefeEmpresa);
        empleado.liderazgoConfirmado = true;
        empleado.jefaturaConfirmada = true;
        empleado.asignacionConfirmada = true;
        empleado.tieneCuenta = true;
        await empleado.save();
        directivo.empleadoId = empleado._id;
        directivo.tieneCuenta = true;
        continue;
      }
      empleado.empresaId = empresa._id;
      empleado.nombre = String(directivo.nombre || '').trim();
      empleado.rol = 'directivo';
      empleado.area = String(directivo.area || '').trim();
      empleado.areasACargo = directivo.areasACargo || [];
      empleado.telefono = String(directivo.telefono || '').trim();
      empleado.trabajadoresACargo = Math.max(0, Number(directivo.trabajadoresACargo) || 0);
      empleado.dirigeSubareas = Boolean(directivo.subareas?.length);
      empleado.subareas = directivo.subareas || [];
      empleado.esJefeDepartamento = Boolean(empleado.area && !directivo.esJefeEmpresa);
      empleado.esJefeEmpresa = Boolean(directivo.esJefeEmpresa);
      empleado.liderazgoConfirmado = true;
      empleado.jefaturaConfirmada = true;
      empleado.asignacionConfirmada = true;
      empleado.tieneCuenta = false;
      await empleado.save();
      directivo.empleadoId = empleado._id;
      directivo.tieneCuenta = false;
    }
    await empresa.save();
  }

  static async validateManualDirectivoMembers(empresa, manualEmails = (empresa.directivos || [])
    .filter(directivo => !directivo.tieneCuenta)
    .map(directivo => String(directivo.email || '').trim().toLowerCase())) {
    const duplicateEmail = manualEmails.find((email, index) => manualEmails.indexOf(email) !== index);
    if (duplicateEmail) {
      const error = new Error(`El correo ${duplicateEmail} aparece más de una vez en los directivos de esta empresa.`);
      error.statusCode = 409;
      throw error;
    }
  }

  static async ensureManualDirectivoDirectory(empresaId) {
    const empresa = await Empresa.findById(empresaId).select('directivos');
    if (empresa?.directivos?.some(directivo => !directivo.tieneCuenta && !directivo.empleadoId)) {
      await this.syncManualDirectivoMembers(empresa);
    }
  }

  static async getCompanyInviteCode(empresaId) {
    const empresa = await Empresa.findById(empresaId).select('_id codigoInvitacion');
    if (!empresa) {
      const error = new Error('No se encontró la empresa.');
      error.statusCode = 404;
      throw error;
    }
    if (empresa.codigoInvitacion) return empresa.codigoInvitacion;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const codigoInvitacion = `QRM-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      try {
        const updatedEmpresa = await Empresa.findOneAndUpdate(
          {
            _id: empresaId,
            $or: [
              { codigoInvitacion: { $exists: false } },
              { codigoInvitacion: null },
              { codigoInvitacion: '' }
            ]
          },
          { $set: { codigoInvitacion } },
          { new: true, runValidators: false }
        ).select('codigoInvitacion');

        if (updatedEmpresa?.codigoInvitacion) return updatedEmpresa.codigoInvitacion;

        const currentEmpresa = await Empresa.findById(empresaId).select('codigoInvitacion');
        if (currentEmpresa?.codigoInvitacion) return currentEmpresa.codigoInvitacion;
        if (!currentEmpresa) {
          const error = new Error('No se encontró la empresa.');
          error.statusCode = 404;
          throw error;
        }
      } catch (error) {
        if (error.code !== 11000) throw error;
      }
    }

    const error = new Error('No se pudo generar un código de invitación único. Inténtalo nuevamente.');
    error.statusCode = 503;
    throw error;
  }

  static async saveSmtpCredentials(empresaId, { provider, email, password, host, port, secure }) {
    const encryptedCredentials = encryptPassword(password);
    const empresa = await Empresa.findByIdAndUpdate(
      empresaId,
      {
        $set: {
          smtpConvocatorias: {
            provider,
            email: String(email).trim().toLowerCase(),
            ...(provider === 'custom' ? { host, port, secure } : {}),
            ...encryptedCredentials,
            configuredAt: new Date()
          },
          correoConvocatorias: String(email).trim().toLowerCase()
        }
      },
      { new: true, runValidators: true }
    ).select('smtpConvocatorias.provider smtpConvocatorias.email smtpConvocatorias.host smtpConvocatorias.port smtpConvocatorias.secure smtpConvocatorias.configuredAt');

    if (!empresa) {
      const error = new Error('No se encontró la empresa.');
      error.statusCode = 404;
      throw error;
    }

    return {
      configured: true,
      provider: empresa.smtpConvocatorias.provider,
      email: empresa.smtpConvocatorias.email,
      host: empresa.smtpConvocatorias.host,
      port: empresa.smtpConvocatorias.port,
      secure: empresa.smtpConvocatorias.secure,
      configuredAt: empresa.smtpConvocatorias.configuredAt
    };
  }

  static async getSmtpCredentials(empresaId) {
    const empresa = await Empresa.findById(empresaId)
      .select('+smtpConvocatorias.encryptedPassword +smtpConvocatorias.encryptionIv +smtpConvocatorias.encryptionTag');
    const settings = empresa?.smtpConvocatorias;
    if (!settings?.encryptedPassword || !settings.encryptionIv || !settings.encryptionTag) return null;
    return {
      provider: settings.provider,
      email: settings.email,
      ...(settings.provider === 'custom' ? {
        host: settings.host,
        port: settings.port,
        secure: settings.secure
      } : {}),
      password: decryptPassword(settings)
    };
  }

  static async getInvitedEmployees(empresaId, employeeIds = []) {
    if (!Array.isArray(employeeIds) || !employeeIds.length) return [];
    return Empleado.find({ _id: { $in: employeeIds }, empresaId })
      .select('nombre email area')
      .lean();
  }

  static async getAllCompanyEmployees(empresaId) {
    return Empleado.find({ empresaId }).select('nombre email area').lean();
  }

  static async createNextWeeklyReunions(now = new Date()) {
    const activeMeetings = await Reunion.find({
      recurrenciaSemanal: true,
      recurrenciaActiva: true,
      serieReunionId: { $ne: '' }
    }).sort({ fecha: 1 }).lean();
    const groups = new Map();
    activeMeetings.forEach(meeting => {
      const seriesId = meeting.serieReunionId;
      const current = groups.get(seriesId);
      if (!current || meeting.fecha > current.fecha) groups.set(seriesId, meeting);
    });

    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const generationLimit = new Date(today);
    generationLimit.setUTCDate(generationLimit.getUTCDate() + 7);
    const created = [];

    for (const [seriesId, latest] of groups) {
      if (latest.fecha > generationLimit.toISOString().slice(0, 10)) continue;

      const lockedMeeting = await Reunion.findOneAndUpdate(
        {
          _id: latest._id,
          recurrenciaActiva: true,
          $or: [
            { recurrenceLockUntil: { $exists: false } },
            { recurrenceLockUntil: null },
            { recurrenceLockUntil: { $lte: now } }
          ]
        },
        { $set: { recurrenceLockUntil: new Date(now.getTime() + 30 * 1000) } },
        { new: true }
      ).lean();
      if (!lockedMeeting) continue;

      try {
        const latestDate = new Date(`${lockedMeeting.fecha}T00:00:00.000Z`);
        let nextDate = new Date(latestDate);
        nextDate.setUTCDate(nextDate.getUTCDate() + 7);
        while (nextDate <= today) nextDate.setUTCDate(nextDate.getUTCDate() + 7);
        const nextDateString = nextDate.toISOString().slice(0, 10);
        const next = {
          ...lockedMeeting,
          fecha: nextDateString,
          serieReunionId: seriesId,
          recurrenciaSemanal: true,
          recurrenciaActiva: true,
          recurrenceOccurrenceKey: `${seriesId}-${nextDateString}`,
          recurrenceLockUntil: null,
          convocatoriaEnviada: false,
          fechaConvocatoria: undefined,
          documentos: [],
          convocatoriaImagenes: [],
          acuerdos: [],
          conclusion: '',
          minuta: '',
          resultadoExitoso: false,
          status: 'pendiente',
          estado: 'pendiente',
          cronograma: (lockedMeeting.cronograma || []).map(area => ({
            ...area,
            _id: undefined,
            documentos: []
          }))
        };
        delete next._id;
        delete next.__v;
        delete next.createdAt;
        delete next.updatedAt;
        const seriesIsStillActive = await Reunion.exists({
          _id: lockedMeeting._id,
          recurrenciaActiva: true
        });
        if (!seriesIsStillActive) continue;
        created.push(await this.createReunion(latest.empresaId, next));
      } catch (error) {
        if (error.code !== 11000) throw error;
      } finally {
        await Reunion.updateOne({ _id: lockedMeeting._id }, { $set: { recurrenceLockUntil: null } });
      }
    }
    return created;
  }

  static async deleteSmtpCredentials(empresaId) {
    const empresa = await Empresa.findByIdAndUpdate(
      empresaId,
      {
        $unset: { smtpConvocatorias: '' },
        $set: { correoConvocatorias: '' }
      },
      { new: true }
    ).select('_id');
    if (!empresa) {
      const error = new Error('No se encontró la empresa.');
      error.statusCode = 404;
      throw error;
    }
  }

  static async savePlanEstrategico(empresaId, planEstrategico) {
    const empresa = await Empresa.findByIdAndUpdate(
      empresaId,
      { $set: { planEstrategico } },
      { new: true, runValidators: true }
    ).select('planEstrategico');
    if (!empresa) {
      const error = new Error('No se encontró la empresa.');
      error.statusCode = 404;
      throw error;
    }
    return empresa.planEstrategico;
  }

  // ---------- ACTUALIZAR EMPRESA ----------
  static async updateEmpresa(id, data) {
    try {
      const empresa = await Empresa.findById(id);
      if (!empresa) throw new Error('Empresa no encontrada');

      if (data.directivos !== undefined) {
        const departamentos = new Set((data.departamentos || empresa.departamentos || [])
          .map(normalizeArea)
          .filter(Boolean));
        const directivosRecibidos = Array.isArray(data.directivos) ? data.directivos : [];
        const directivosVinculados = (empresa.directivos || []).filter(directivo =>
          directivo.empleadoId && directivo.tieneCuenta
          && !directivosRecibidos.some(item =>
            String(item.email || '').trim().toLowerCase() === String(directivo.email || '').trim().toLowerCase()
          )
        );
        const directivos = [...directivosRecibidos, ...directivosVinculados];
        const areas = new Set();
        directivos.forEach(directivo => {
          const area = String(directivo?.area || '').trim();
          const normalizedArea = normalizeArea(area);
          if ((!area && !directivo?.esJefeEmpresa) || (area && !departamentos.has(normalizedArea))) {
            const error = new Error(`El área "${area || 'sin área'}" no existe en los departamentos de la empresa. Registra primero el departamento y después asigna su directivo.`);
            error.statusCode = 400;
            throw error;
          }
          const assignedAreas = [...new Set([
            area,
            ...(Array.isArray(directivo?.areasACargo) ? directivo.areasACargo : [])
          ].map(item => String(item || '').trim()).filter(Boolean))];
          if (assignedAreas.some(assignedArea => !departamentos.has(normalizeArea(assignedArea)))) {
            const error = new Error('Todas las áreas asignadas a un directivo deben existir en los departamentos de la empresa.');
            error.statusCode = 400;
            throw error;
          }
          for (const assignedArea of assignedAreas) {
            const assignedAreaKey = normalizeArea(assignedArea);
            if (areas.has(assignedAreaKey)) {
              const error = new Error(`El área "${assignedArea}" ya tiene un directivo asignado.`);
              error.statusCode = 409;
              throw error;
            }
            areas.add(assignedAreaKey);
          }
        });
        data.directivos = directivos;
      }

      if (data.subareasRegistradas !== undefined) {
        if (!Array.isArray(data.subareasRegistradas) || data.subareasRegistradas.length > 100) {
          const error = new Error('La lista de subáreas no es válida.');
          error.statusCode = 400;
          throw error;
        }
        const departments = data.departamentos || empresa.departamentos || [];
        const seenDepartments = new Set();
        const subareasRegistradas = data.subareasRegistradas.map(item => {
          if (!item || typeof item !== 'object' || Array.isArray(item) || !Array.isArray(item.subareas)) {
            const error = new Error('Cada registro debe incluir un departamento y una lista de subáreas.');
            error.statusCode = 400;
            throw error;
          }
          const requestedArea = String(item.area || '').trim();
          const area = departments.find(department => normalizeArea(department) === normalizeArea(requestedArea));
          const areaKey = normalizeArea(area);
          if (!area || seenDepartments.has(areaKey)) {
            const error = new Error('Selecciona un departamento válido una sola vez para cada lista de subáreas.');
            error.statusCode = 400;
            throw error;
          }
          seenDepartments.add(areaKey);
          if (item.subareas.length > 30 || item.subareas.some(subarea =>
            typeof subarea !== 'string' || subarea.trim().length > 120
          )) {
            const error = new Error('Registra hasta 30 subáreas por departamento y usa nombres de hasta 120 caracteres.');
            error.statusCode = 400;
            throw error;
          }
          const uniqueSubareas = [...new Map(item.subareas
            .map(subarea => subarea.trim())
            .filter(Boolean)
            .map(subarea => [normalizeArea(subarea), subarea])).values()];
          return { area, subareas: uniqueSubareas };
        });

        const employeeSubareaManagers = await Empleado.find({ empresaId: id, dirigeSubareas: true })
          .select('area areasACargo subareas')
          .lean();
        const nextSubareas = this.getSubareasPorDepartamento(
          [...(data.directivos || empresa.directivos || []), ...employeeSubareaManagers],
          subareasRegistradas
        );
        const nextSubareasByArea = new Map(Object.entries(nextSubareas)
          .map(([area, subareas]) => [normalizeArea(area), new Set(subareas.map(normalizeArea))]));
        const removedSubareas = (empresa.subareasRegistradas || []).flatMap(item =>
          (item.subareas || [])
            .filter(subarea => !nextSubareasByArea.get(normalizeArea(item.area))?.has(normalizeArea(subarea)))
            .map(subarea => ({ area: normalizeArea(item.area), subarea: normalizeArea(subarea) }))
        );
        if (removedSubareas.length) {
          const employeesWithSubareas = await Empleado.find({ empresaId: id })
            .select('area subarea')
            .lean();
          const hasAssignedEmployee = employeesWithSubareas.some(employee =>
            removedSubareas.some(removed =>
              normalizeArea(employee.area) === removed.area
              && normalizeArea(employee.subarea) === removed.subarea
            )
          );
          if (hasAssignedEmployee) {
            const error = new Error('Reasigna a los colaboradores antes de eliminar una subárea que tengan asignada.');
            error.statusCode = 409;
            throw error;
          }
        }
        data.subareasRegistradas = subareasRegistradas;
      }

      const campos = ['nombre', 'tipoPersona', 'razonSocial', 'rfc', 'domicilioFiscal', 'regimenFiscal', 'representanteLegal', 'telefonoContacto', 'mision', 'vision', 'valores', 'estrategias', 'metas', 'indicadores', 'departamentos', 'directivos', 'subareasRegistradas'];
      campos.forEach(campo => {
        if (data[campo] !== undefined) empresa[campo] = data[campo];
      });
      if (data.foda !== undefined) this.applyFodaUpdate(empresa, data.foda);
      if (data.directivos !== undefined) await this.validateManualDirectivoMembers(empresa);

      await empresa.save();
      if (data.directivos !== undefined) {
        await this.syncManualDirectivoMembers(empresa);
      }
      return empresa;
    } catch (error) {
      console.error('Error en updateEmpresa:', error.message);
      throw error;
    }
  }

  static applyFodaUpdate(empresa, data = {}) {
    if (!empresa.foda) empresa.foda = {};
    ['fortalezas', 'debilidades', 'oportunidades', 'amenazas'].forEach(campo => {
      if (data[campo] !== undefined) empresa.foda[campo] = data[campo];
    });
  }

  // ---------- ACTUALIZAR FODA ----------
  static async updateFODA(empresaId, data) {
    try {
      const empresa = await Empresa.findById(empresaId);
      if (!empresa) throw new Error('Empresa no encontrada');

      this.applyFodaUpdate(empresa, data);

      await empresa.save();
      return empresa.foda;
    } catch (error) {
      console.error('Error en updateFODA:', error.message);
      throw error;
    }
  }

  // ---------- REUNIONES (colección independiente) ----------
  static async createReunion(empresaId, data) {
    try {
      const empresa = await Empresa.findById(empresaId).select('_id directivos');
      if (!empresa) throw new Error('Empresa no encontrada');
      if (!data.titulo || !data.fecha || !data.hora) throw new Error('Los campos titulo, fecha y hora son obligatorios');
      const estadoNorm = normalizeMeetingStatus(data.estado ?? data.status ?? 'pendiente');
      const empleadosInvitados = await this.validateInvitedEmployees(empresaId, data.empleadosInvitados);
      const selectedDirectorIds = [...new Set((Array.isArray(data.directivosSeleccionados) ? data.directivosSeleccionados : [])
        .map(id => String(id)))];
      if (selectedDirectorIds.some(id => !mongoose.isValidObjectId(id))) {
        const error = new Error('La selección contiene un identificador de directivo no válido. Actualiza el directorio e inténtalo de nuevo.');
        error.statusCode = 400;
        throw error;
      }
      const companyDirectorIds = new Set((empresa.directivos || []).map(directivo => String(directivo._id)));
      if (selectedDirectorIds.some(id => !companyDirectorIds.has(id))) {
        const error = new Error('Revisa la selección de directivos: alguno ya no pertenece al directorio de la empresa.');
        error.statusCode = 400;
        throw error;
      }
      const departments = Array.isArray(data.departamentos) ? data.departamentos : [];
      const isCompanyWide = departments.length === 0
        && empleadosInvitados.length === 0
        && selectedDirectorIds.length === 0;
      const serieReunionId = data.serieReunionId
        || (data.recurrenciaSemanal ? new mongoose.Types.ObjectId().toString() : '');
      const recurrenceActive = Boolean(data.recurrenciaSemanal && (data.recurrenciaActiva ?? true));
      const recurrenceOccurrenceKey = recurrenceActive
        ? (data.recurrenceOccurrenceKey || `${serieReunionId}-${data.fecha}`)
        : undefined;
      const reunion = new Reunion({
        empresaId, titulo: data.titulo.trim(), fecha: data.fecha, hora: data.hora,
        lugar: data.lugar || '', duracion: data.duracion || '', objetivo: data.objetivo || '',
        coordinador: data.coordinador || '', participantes: data.participantes || [],
        directivosSeleccionados: selectedDirectorIds,
        empleadosInvitados,
        departamentos: departments, agenda: data.agenda || [],
        tipoReunion: 'general',
        esParaTodos: isCompanyWide,
        recurrenciaSemanal: Boolean(data.recurrenciaSemanal),
        recurrenciaActiva: recurrenceActive,
        serieReunionId,
        recurrenceOccurrenceKey,
        convocatoriaEnviada: false,
        status: estadoNorm, estado: estadoNorm, resultadoExitoso: Boolean(data.resultadoExitoso),
        cronograma: normalizeCronograma(data.cronograma || []),
        documentos: [],
        indicadoresVinculados: Array.isArray(data.indicadoresVinculados) ? data.indicadoresVinculados : [],
        objetivosDefinidos: Array.isArray(data.objetivosDefinidos) ? data.objetivosDefinidos : [], seguimientos: []
      });
      return await reunion.save();
    } catch (error) { console.error('Error en createReunion:', error.message); throw error; }
  }

  static async findReunion(empresaId, reunionId) {
    const reunion = await Reunion.findOne({ _id: reunionId, empresaId });
    if (!reunion) { const error = new Error('Reunion no encontrada.'); error.statusCode = 404; throw error; }
    return reunion;
  }

  static async updateReunion(empresaId, reunionId, data, actor) {
    try {
      const reunion = await this.findReunion(empresaId, reunionId);
      const editableFields = ['titulo', 'fecha', 'hora', 'lugar', 'duracion', 'objetivo', 'coordinador', 'agenda'];
      let invitationDetailsChanged = editableFields.some(field =>
        data[field] !== undefined
        && JSON.stringify(data[field]) !== JSON.stringify(reunion[field])
      );
      if (data.departamentos !== undefined || data.empleadosInvitados !== undefined) {
        const company = await Empresa.findById(empresaId).select('departamentos directivos');
        if (!company) {
          const error = new Error('No se encontró la empresa.');
          error.statusCode = 404;
          throw error;
        }

        if (data.departamentos !== undefined) {
          if (!Array.isArray(data.departamentos) || data.departamentos.length > 50
            || data.departamentos.some(area => typeof area !== 'string' || !area.trim())) {
            const error = new Error('La lista de áreas no es válida.');
            error.statusCode = 400;
            throw error;
          }
          const knownAreas = new Map((company.departamentos || [])
            .map(area => [normalizeArea(area), String(area).trim()]));
          const existingAreas = reunion.departamentos || [];
          const requestedAreas = [...new Map(data.departamentos
            .map(area => [normalizeArea(area), String(area).trim()])).values()];
          const unknownArea = requestedAreas.find(area =>
            !existingAreas.some(existing => normalizeArea(existing) === normalizeArea(area))
            && !knownAreas.has(normalizeArea(area))
          );
          if (unknownArea) {
            const error = new Error(`El área "${unknownArea}" no pertenece a esta empresa.`);
            error.statusCode = 400;
            throw error;
          }
          const existingKeys = new Set(existingAreas.map(normalizeArea));
          const addedAreas = requestedAreas
            .filter(area => !existingKeys.has(normalizeArea(area)))
            .map(area => knownAreas.get(normalizeArea(area)));
          reunion.departamentos = [...existingAreas, ...addedAreas];
          invitationDetailsChanged = invitationDetailsChanged || addedAreas.length > 0;

          if (addedAreas.length) {
            const selectedDirectorIds = new Set((reunion.directivosSeleccionados || []).map(String));
            const areasToAddDirectors = new Set([
              ...(selectedDirectorIds.size ? [] : existingAreas),
              ...addedAreas
            ].map(normalizeArea));
            (company.directivos || [])
              .filter(director => areasToAddDirectors.has(normalizeArea(director.area)))
              .forEach(director => selectedDirectorIds.add(String(director._id)));
            reunion.directivosSeleccionados = [...selectedDirectorIds];
          }

          for (const area of addedAreas) {
            const hasSchedule = (reunion.cronograma || [])
              .some(item => normalizeArea(item.area) === normalizeArea(area));
            if (!hasSchedule) {
              reunion.cronograma.push({
                area,
                tiempo: '00:15',
                indicadoresCompromiso: [],
                indicadoresMetas: [],
                documentos: []
              });
            }
          }
        }

        if (data.empleadosInvitados !== undefined) {
          const requestedEmployees = await this.validateInvitedEmployees(
            empresaId,
            data.empleadosInvitados
          );
          const existingEmployeeIds = new Set((reunion.empleadosInvitados || []).map(String));
          const addedEmployees = requestedEmployees.filter(id => !existingEmployeeIds.has(String(id)));
          reunion.empleadosInvitados = [
            ...(reunion.empleadosInvitados || []),
            ...addedEmployees
          ];
          invitationDetailsChanged = invitationDetailsChanged || addedEmployees.length > 0;
        }
      }

      const newConvocationImages = data.convocatoriaImagenesToAdd || [];
      if (!Array.isArray(newConvocationImages)
        || reunion.convocatoriaImagenes.length + newConvocationImages.length > 3) {
        const error = new Error('Una convocatoria puede tener hasta 3 imágenes.');
        error.statusCode = 400;
        throw error;
      }
      if (newConvocationImages.length) {
        reunion.convocatoriaImagenes.push(...newConvocationImages);
        invitationDetailsChanged = true;
      }
      if (data.fecha !== undefined && data.fecha !== reunion.fecha) {
        if (reunion.recurrenciaSemanal && reunion.recurrenciaActiva) {
          await this.rescheduleWeeklyReunion(empresaId, reunionId, data.fecha);
          reunion.fecha = data.fecha;
          reunion.recurrenceOccurrenceKey = `${reunion.serieReunionId}-${data.fecha}`;
        } else {
          const parsedDate = new Date(`${data.fecha}T00:00:00.000Z`);
          if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== data.fecha) {
            const error = new Error('La fecha no es válida.');
            error.statusCode = 400;
            throw error;
          }
          reunion.fecha = data.fecha;
          if (reunion.recurrenciaSemanal && reunion.serieReunionId) {
            reunion.recurrenceOccurrenceKey = `${reunion.serieReunionId}-${data.fecha}`;
          }
        }
      }
      if (data.status !== undefined || data.estado !== undefined) {
        const requestedStatus = normalizeMeetingStatus(data.estado ?? data.status);
        if (!['pendiente', 'en_curso', 'finalizada'].includes(requestedStatus)) {
          const error = new Error('El estado de la reunión no es válido. Usa pendiente, en curso o finalizada.'); error.statusCode = 400; throw error;
        }

      }
      editableFields.forEach(campo => {
        if (data[campo] !== undefined && campo !== 'fecha') reunion[campo] = data[campo];
      });
      if (invitationDetailsChanged) {
        reunion.convocatoriaEnviada = false;
        reunion.fechaConvocatoria = undefined;
      }
      const campos = ['status', 'estado', 'conclusion', 'minuta', 'acuerdos', 'resultadoExitoso', 'tipoReunion', 'convocatoriaEnviada', 'fechaConvocatoria', 'cronograma', 'indicadoresVinculados', 'objetivosDefinidos'];
      campos.forEach(campo => {
        if (data[campo] !== undefined) reunion[campo] = campo === 'status' || campo === 'estado'
          ? normalizeMeetingStatus(data[campo], reunion[campo] || 'pendiente')
          : campo === 'cronograma'
            ? normalizeCronograma(data[campo])
            : campo === 'fechaConvocatoria'
              ? new Date(data[campo])
              : campo === 'acuerdos'
                ? mergeAgreementRecords(reunion.acuerdos, data[campo], actor)
                : data[campo];
      });
      if (data.status !== undefined || data.estado !== undefined) {
        const status = normalizeMeetingStatus(data.estado ?? data.status ?? reunion.status, 'pendiente'); reunion.status = status; reunion.estado = status;
      }
      await reunion.save(); return reunion;
    } catch (error) { console.error('Error en updateReunion:', error.message); throw error; }
  }

  static async updateEmployeeLoginEmail(empresaId, empleadoId, emailValue) {
    const email = String(emailValue || '').trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      const error = new Error('Ingresa un correo electrónico válido.');
      error.statusCode = 400;
      throw error;
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const empleado = await Empleado.findOne({ _id: empleadoId, empresaId }).session(session);
        if (!empleado) {
          const error = new Error('No se encontró una cuenta de colaborador de esta empresa.');
          error.statusCode = 404;
          throw error;
        }
        const currentEmail = String(empleado.email || '').trim().toLowerCase();
        if (email === currentEmail) return;

        const identityId = empleado.identityId ? String(empleado.identityId) : '';
        let linkedEmployees = [empleado];
        let identity = null;
        if (identityId) {
          identity = await EmpleadoCuenta.findById(empleado.identityId).session(session);
          if (!identity || String(identity.email || '').trim().toLowerCase() !== currentEmail) {
            const error = new Error('No se pudo verificar la cuenta de acceso vinculada. Contacta al responsable de Quorum.');
            error.statusCode = 409;
            throw error;
          }
          linkedEmployees = await Empleado.find({ identityId: empleado.identityId }).session(session);
          if (!linkedEmployees.some(item => String(item._id) === String(empleado._id))) {
            linkedEmployees.push(empleado);
          }
          if (linkedEmployees.some(item => String(item.email || '').trim().toLowerCase() !== currentEmail)) {
            const error = new Error('Los perfiles vinculados tienen correos distintos. Contacta al responsable de Quorum antes de cambiarlos.');
            error.statusCode = 409;
            throw error;
          }
        } else if (empleado.tieneCuenta) {
          const error = new Error('No se pudo verificar la cuenta de acceso vinculada. Contacta al responsable de Quorum.');
          error.statusCode = 409;
          throw error;
        }

        const identityAtEmail = await EmpleadoCuenta.findOne({ email }).session(session);
        if (identityAtEmail && String(identityAtEmail._id) !== identityId) {
          const error = new Error('Ese correo ya está asociado a otra cuenta de acceso.');
          error.statusCode = 409;
          throw error;
        }
        const organizerAccountAtEmail = await Usuario.findOne({ email })
          .select('identityId')
          .session(session)
          .lean();
        if (organizerAccountAtEmail
          && (!identityId || String(organizerAccountAtEmail.identityId || '') !== identityId)) {
          const error = new Error('Ese correo ya está asociado a otra cuenta de Quorum.');
          error.statusCode = 409;
          throw error;
        }

        for (const linkedEmployee of linkedEmployees) {
          const duplicate = await Empleado.exists({
            empresaId: linkedEmployee.empresaId,
            email,
            _id: { $ne: linkedEmployee._id }
          }).session(session);
          if (duplicate) {
            const error = new Error('Ese correo ya está registrado en uno de los directorios vinculados.');
            error.statusCode = 409;
            throw error;
          }
        }

        if (identity) {
          identity.email = email;
          await identity.save({ session });
        }
        for (const linkedEmployee of linkedEmployees) {
          linkedEmployee.email = email;
          await linkedEmployee.save({ session });
          await this.syncEmpleadoDirectivo(linkedEmployee, session, currentEmail);
        }
        if (identityId) {
          await Usuario.updateMany(
            { identityId: empleado.identityId },
            { $set: { email } },
            { session }
          );
        }
        empleado.email = email;
      });
    } catch (error) {
      if (error.code === 11000) {
        const conflict = new Error('Ese correo ya está asociado a otra cuenta de Quorum.');
        conflict.statusCode = 409;
        throw conflict;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }

  static async updateMeetingAttendance(empresaId, reunionId, attendance) {
    const invalid = message => {
      const error = new Error(message);
      error.statusCode = 400;
      return error;
    };
    if (!Array.isArray(attendance) || attendance.length > 500) {
      throw invalid('La lista de asistencia no es válida.');
    }

    const ids = new Set();
    const normalizedAttendance = attendance.map(entry => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw invalid('Hay un registro de asistencia no válido.');
      }
      const personaId = typeof entry.personaId === 'string' ? entry.personaId.trim() : '';
      const nombre = typeof entry.nombre === 'string' ? entry.nombre.trim() : '';
      const area = typeof entry.area === 'string' ? entry.area.trim() : '';
      const tipo = entry.tipo;
      const estatus = entry.estatus;
      const horaLlegada = typeof entry.horaLlegada === 'string' ? entry.horaLlegada.trim() : '';

      if (!personaId || personaId.length > 160 || !nombre || nombre.length > 160 || area.length > 160) {
        throw invalid('El nombre o identificador de un asistente no es válido.');
      }
      if (ids.has(personaId)) {
        throw invalid('La lista contiene asistentes duplicados.');
      }
      ids.add(personaId);
      if (!['directivo', 'colaborador', 'participante', 'invitado'].includes(tipo)) {
        throw invalid('El tipo de asistente no es válido.');
      }
      if (!['presente', 'ausente', 'retardo'].includes(estatus)) {
        throw invalid('El estatus de asistencia no es válido.');
      }
      if (horaLlegada && !/^([01]\d|2[0-3]):[0-5]\d$/.test(horaLlegada)) {
        throw invalid('La hora de llegada debe tener formato HH:MM.');
      }
      if (estatus !== 'ausente' && !horaLlegada) {
        throw invalid('La hora de llegada es obligatoria para personas presentes o con retardo.');
      }
      if (estatus === 'ausente' && horaLlegada) {
        throw invalid('Una persona ausente no puede tener hora de llegada.');
      }
      return { personaId, nombre, area, tipo, estatus, horaLlegada };
    });

    const reunion = await this.findReunion(empresaId, reunionId);
    reunion.asistencia = normalizedAttendance;
    await reunion.save();
    return reunion.asistencia;
  }

  static getAgreementMeetingScope(meeting, seguimiento) {
    const seguimientoAreas = [
      ...(seguimiento?.departamentos || []),
      ...(seguimiento?.cronograma || []).map(item => item.area)
    ].filter(Boolean);
    const areas = seguimientoAreas.length
      ? seguimientoAreas
      : [
        ...(meeting.departamentos || []),
        ...(meeting.cronograma || []).map(item => item.area)
      ].filter(Boolean);
    return {
      areas: [...new Set(areas)],
      isCompanyWide: Boolean(meeting.esParaTodos && !seguimientoAreas.length)
    };
  }

  static async getAgreementLedger(empresaId, assignedAreas = null) {
    const meetings = await Reunion.find({ empresaId })
      .select('titulo fecha departamentos cronograma esParaTodos acuerdos seguimientos')
      .sort({ fecha: -1, createdAt: -1 })
      .lean();
    const allowedAreas = assignedAreas === null
      ? null
      : new Set(assignedAreas.map(normalizeArea).filter(Boolean));
    const entries = [];
    const addAgreements = (meeting, agreements, seguimiento = null) => {
      const scope = this.getAgreementMeetingScope(meeting, seguimiento);
      if (allowedAreas && (scope.isCompanyWide
        || !scope.areas.some(area => allowedAreas.has(normalizeArea(area))))) return;
      agreements.forEach(agreement => {
        entries.push({
          reunionId: String(meeting._id),
          seguimientoId: seguimiento ? String(seguimiento._id) : '',
          acuerdoId: String(agreement._id),
          reunionTitulo: meeting.titulo,
          seguimientoTitulo: seguimiento?.titulo || '',
          fechaReunion: seguimiento?.fecha || meeting.fecha,
          areas: scope.isCompanyWide ? ['Toda la empresa'] : scope.areas,
          descripcion: agreement.descripcion,
          responsable: agreement.responsable || '',
          fechaCompromiso: agreement.fechaCompromiso || '',
          estado: agreement.estado || 'pendiente',
          activo: agreement.activo !== false,
          historial: agreement.historial || [],
          actualizadoEn: agreement.updatedAt || agreement.createdAt || null
        });
      });
    };

    meetings.forEach(meeting => {
      addAgreements(meeting, meeting.acuerdos || []);
      (meeting.seguimientos || []).forEach(seguimiento =>
        addAgreements(meeting, seguimiento.acuerdos || [], seguimiento)
      );
    });
    return entries.sort((first, second) =>
      String(first.fechaCompromiso || '9999-12-31').localeCompare(String(second.fechaCompromiso || '9999-12-31'))
    );
  }

  static async updateAgreementStatus(empresaId, reunionId, agreementId, estado, actor, seguimientoId = '', assignedAreas = null) {
    if (![reunionId, agreementId, ...(seguimientoId ? [seguimientoId] : [])]
      .every(mongoose.isValidObjectId)) {
      const error = new Error('El identificador del acuerdo no es válido.');
      error.statusCode = 400;
      throw error;
    }
    if (!['pendiente', 'en-proceso', 'completado'].includes(estado)) {
      const error = new Error('El estado del acuerdo no es válido.');
      error.statusCode = 400;
      throw error;
    }

    const reunion = await this.findReunion(empresaId, reunionId);
    const seguimiento = seguimientoId ? reunion.seguimientos.id(seguimientoId) : null;
    if (seguimientoId && !seguimiento) {
      const error = new Error('No se encontró el seguimiento.');
      error.statusCode = 404;
      throw error;
    }
    if (assignedAreas !== null) {
      const allowedAreas = new Set(assignedAreas.map(normalizeArea).filter(Boolean));
      const scope = this.getAgreementMeetingScope(reunion, seguimiento);
      if (scope.isCompanyWide
        || !scope.areas.some(area => allowedAreas.has(normalizeArea(area)))) {
        const error = new Error('No se encontró el acuerdo en tus áreas asignadas.');
        error.statusCode = 404;
        throw error;
      }
    }

    const agreement = (seguimiento || reunion).acuerdos.id(agreementId);
    if (!agreement || agreement.activo === false) {
      const error = new Error('No se encontró el acuerdo activo.');
      error.statusCode = 404;
      throw error;
    }
    if (agreement.estado !== estado) {
      agreement.estado = estado;
      agreement.historial.push(agreementHistoryEntry('estado', estado, actor));
      await reunion.save();
    }
    return agreement;
  }

  static async stopWeeklyReunion(empresaId, reunionId) {
    const reunion = await this.findReunion(empresaId, reunionId);
    if (!reunion.serieReunionId || !reunion.recurrenciaActiva) {
      const error = new Error('Esta reunión no tiene una repetición semanal activa.');
      error.statusCode = 409;
      throw error;
    }
    await Reunion.updateMany(
      { empresaId, serieReunionId: reunion.serieReunionId, recurrenciaActiva: true },
      { $set: { recurrenciaActiva: false } }
    );
    return { serieReunionId: reunion.serieReunionId, recurrenciaActiva: false };
  }

  static async rescheduleWeeklyReunion(empresaId, reunionId, newDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(newDate || ''))) {
      const error = new Error('La fecha no es válida.');
      error.statusCode = 400;
      throw error;
    }
    const parsedDate = new Date(`${newDate}T00:00:00.000Z`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== newDate) {
      const error = new Error('La fecha no es válida.');
      error.statusCode = 400;
      throw error;
    }
    const today = new Date().toISOString().slice(0, 10);
    if (newDate < today) {
      const error = new Error('La nueva fecha debe ser hoy o posterior.');
      error.statusCode = 400;
      throw error;
    }

    const reunion = await this.findReunion(empresaId, reunionId);
    if (!reunion.recurrenciaSemanal || !reunion.recurrenciaActiva || !reunion.serieReunionId) {
      const error = new Error('Esta reunión no tiene una repetición semanal activa.');
      error.statusCode = 409;
      throw error;
    }
    if (normalizeMeetingStatus(reunion.status || reunion.estado) !== 'pendiente') {
      const error = new Error('Solo se puede cambiar la fecha de una reunión pendiente.');
      error.statusCode = 409;
      throw error;
    }

    const seriesMeetings = await Reunion.find({
      empresaId,
      serieReunionId: reunion.serieReunionId,
      recurrenciaActiva: true
    }).sort({ fecha: -1 }).select('_id fecha').lean();
    const latest = seriesMeetings[0];
    if (!latest || String(latest._id) !== String(reunion._id)) {
      const error = new Error('Abre la próxima reunión pendiente de la serie para cambiar el día de repetición.');
      error.statusCode = 409;
      throw error;
    }
    if (seriesMeetings[1] && newDate <= seriesMeetings[1].fecha) {
      const error = new Error('La nueva fecha debe ser posterior a la reunión anterior de esta serie.');
      error.statusCode = 400;
      throw error;
    }
    if (newDate === reunion.fecha) {
      const error = new Error('La reunión ya está programada para esa fecha.');
      error.statusCode = 400;
      throw error;
    }

    const now = new Date();
    const lockedMeeting = await Reunion.findOneAndUpdate(
      {
        _id: reunion._id,
        empresaId,
        recurrenciaActiva: true,
        $or: [
          { recurrenceLockUntil: { $exists: false } },
          { recurrenceLockUntil: null },
          { recurrenceLockUntil: { $lte: now } }
        ]
      },
      { $set: { recurrenceLockUntil: new Date(now.getTime() + 30 * 1000) } },
      { new: true }
    );
    if (!lockedMeeting) {
      const error = new Error('La reunión se está procesando. Inténtalo de nuevo en unos segundos.');
      error.statusCode = 409;
      throw error;
    }

    try {
      lockedMeeting.fecha = newDate;
      lockedMeeting.recurrenceOccurrenceKey = `${reunion.serieReunionId}-${newDate}`;
      lockedMeeting.convocatoriaEnviada = false;
      lockedMeeting.fechaConvocatoria = undefined;
      lockedMeeting.recurrenceLockUntil = null;
      return await lockedMeeting.save();
    } catch (error) {
      if (error.code === 11000) {
        const conflict = new Error('Ya existe una reunión de esta serie en la fecha seleccionada.');
        conflict.statusCode = 409;
        throw conflict;
      }
      throw error;
    } finally {
      await Reunion.updateOne(
        { _id: reunion._id },
        { $set: { recurrenceLockUntil: null } }
      );
    }
  }

  static async addReunionDocumento(empresaId, reunionId, documento) {
    const [savedDocument] = await this.addReunionDocumentos(empresaId, reunionId, [documento]);
    return savedDocument;
  }

  static async addReunionDocumentos(empresaId, reunionId, documentos) {
    if (!Array.isArray(documentos) || !documentos.length || documentos.length > 20) {
      const error = new Error('Selecciona de 1 a 20 documentos.');
      error.statusCode = 400;
      throw error;
    }
    const reunion = await this.findReunion(empresaId, reunionId);
    if (normalizeMeetingStatus(reunion.status || reunion.estado) === 'finalizada') { const e = new Error('No se puede cargar documentación a una reunión finalizada.'); e.statusCode = 409; throw e; }
    const principalDocuments = documentos.filter(documento => documento.esPresentacionPrincipal);
    if (principalDocuments.length > 1
      || (principalDocuments.length && reunion.documentos.some(item => item.esPresentacionPrincipal))) {
      const error = new Error('Esta reunión ya tiene una presentación inicial. Elimínala antes de cargar otra.');
      error.statusCode = 409;
      throw error;
    }
    for (const documento of documentos) {
      if (documento.esPresentacionPrincipal) {
        if (String(documento.tipo || '').toUpperCase() !== 'PDF') {
          const error = new Error('La presentación inicial debe ser un archivo PDF.');
          error.statusCode = 400;
          throw error;
        }
        documento.area = 'Presentación';
      } else {
        const areaParticipates = (reunion.departamentos || [])
          .some(area => normalizeArea(area) === normalizeArea(documento.area));
        if (!areaParticipates && !reunion.esParaTodos) {
          const error = new Error(`El área "${documento.area}" no participa en esta reunión. Selecciona una de las áreas asignadas en el cronograma.`);
          error.statusCode = 400;
          throw error;
        }
      }
    }
    const addedDocuments = documentos.map(documento => reunion.documentos.create(documento));
    reunion.documentos.push(...addedDocuments);
    for (const documento of addedDocuments) {
      if (!documento.esPresentacionPrincipal) {
        let cronogramaArea = (reunion.cronograma || [])
          .find(item => normalizeArea(item.area) === normalizeArea(documento.area));
        if (!cronogramaArea && reunion.esParaTodos) {
          reunion.cronograma.push({ area: documento.area });
          cronogramaArea = reunion.cronograma[reunion.cronograma.length - 1];
        }
        if (cronogramaArea && !cronogramaArea.documentos.includes(documento.nombreArchivo)) {
          cronogramaArea.documentos.push(documento.nombreArchivo);
        }
      }
    }
    await reunion.save();
    return addedDocuments.map(document => reunion.documentos.id(document._id));
  }

  static async updatePresentationAreaRanges(empresaId, reunionId, documentoId, ranges) {
    const reunion = await this.findReunion(empresaId, reunionId);
    if (normalizeMeetingStatus(reunion.status || reunion.estado) === 'finalizada') {
      const error = new Error('No se pueden cambiar los rangos de una reunión finalizada.');
      error.statusCode = 409;
      throw error;
    }
    const documento = reunion.documentos.id(documentoId);
    if (!documento || !documento.esPresentacionPrincipal || String(documento.tipo || '').toUpperCase() !== 'PDF') {
      const error = new Error('No se encontró el PDF de presentación inicial.');
      error.statusCode = 404;
      throw error;
    }
    if (!Array.isArray(ranges) || ranges.length > 100) {
      const error = new Error('La asignación de páginas no es válida.');
      error.statusCode = 400;
      throw error;
    }
    const allowedAreas = new Map((reunion.departamentos || [])
      .map(area => [normalizeArea(area), String(area).trim()]));
    const seenAreas = new Set();
    const validatedRanges = ranges.map(range => {
      const normalizedArea = normalizeArea(range?.area);
      const area = allowedAreas.get(normalizedArea);
      const paginaInicio = Number(range?.paginaInicio);
      const paginaFin = Number(range?.paginaFin);
      if (!area || seenAreas.has(normalizedArea)
        || !Number.isInteger(paginaInicio) || !Number.isInteger(paginaFin)
        || paginaInicio < 1 || paginaFin < paginaInicio || paginaFin > 10000) {
        const error = new Error('Cada área debe tener un rango único de páginas válido, entre 1 y 10,000.');
        error.statusCode = 400;
        throw error;
      }
      seenAreas.add(normalizedArea);
      return { area, paginaInicio, paginaFin };
    });
    documento.rangosAreas = validatedRanges;
    await reunion.save();
    return documento;
  }

  static async deleteReunionDocumento(empresaId, reunionId, documentoId) {
    const reunion = await this.findReunion(empresaId, reunionId); const documento = reunion.documentos.id(documentoId);
    if (!documento) { const e = new Error('El documento ya no existe o fue eliminado.'); e.statusCode = 404; throw e; }
    if (normalizeMeetingStatus(reunion.status || reunion.estado) === 'finalizada') {
      const e = new Error('No se pueden eliminar documentos de una reunión finalizada.');
      e.statusCode = 409;
      throw e;
    }
    const deleted = documento.toObject(); reunion.documentos.pull(documentoId);
    const sameNamedDocumentRemains = reunion.documentos.some(item =>
      normalizeArea(item.area) === normalizeArea(deleted.area)
        && item.nombreArchivo === deleted.nombreArchivo
    );
    const area = reunion.cronograma.find(item => normalizeArea(item.area) === normalizeArea(deleted.area));
    if (area && !sameNamedDocumentRemains) {
      area.documentos = area.documentos.filter(name => name !== deleted.nombreArchivo);
    }
    await reunion.save(); return deleted;
  }

  static async getReunionDocumento(empresaId, reunionId, documentoId) {
    const reunion = await this.findReunion(empresaId, reunionId); const documento = reunion.documentos.id(documentoId);
    if (!documento) { const e = new Error('El documento no existe o fue eliminado.'); e.statusCode = 404; throw e; }
    return documento;
  }

  static async replaceReunionDocumento(empresaId, reunionId, documentoId, documentoNuevo) {
    const reunion = await this.findReunion(empresaId, reunionId); const documento = reunion.documentos.id(documentoId);
    if (!documento) { const e = new Error('El documento que deseas editar ya no existe.'); e.statusCode = 404; throw e; }
    if (normalizeMeetingStatus(reunion.status || reunion.estado) === 'finalizada') { const e = new Error('No se puede editar el documento porque la reunión está finalizada.'); e.statusCode = 409; throw e; }
    const oldUrl = documento.url, oldName = documento.nombreArchivo, oldArea = documento.area;
    documento.area = documentoNuevo.area || oldArea; documento.nombreArchivo = documentoNuevo.nombreArchivo; documento.tipo = documentoNuevo.tipo; documento.url = documentoNuevo.url; documento.fechaSubida = documentoNuevo.fechaSubida || new Date();
    const oldCronograma = reunion.cronograma.find(item => normalizeArea(item.area) === normalizeArea(oldArea)); if (oldCronograma) oldCronograma.documentos = oldCronograma.documentos.filter(name => name !== oldName);
    const newCronograma = reunion.cronograma.find(item => normalizeArea(item.area) === normalizeArea(documento.area)); if (newCronograma && !newCronograma.documentos.includes(documento.nombreArchivo)) newCronograma.documentos.push(documento.nombreArchivo);
    await reunion.save(); return { documento, oldUrl };
  }

  static async marcarConvocatoriaEnviada(empresaId, reunionId) { return this.updateReunion(empresaId, reunionId, { convocatoriaEnviada: true, fechaConvocatoria: new Date() }); }

  static async deleteReunion(empresaId, reunionId) {
    const reunion = await Reunion.findOne({ _id: reunionId, empresaId })
      .select('documentos seguimientos.documentos convocatoriaImagenes imagenesParticipantes');
    if (!reunion) {
      const error = new Error('Reunión no encontrada.');
      error.statusCode = 404;
      throw error;
    }
    const result = await Reunion.deleteOne({ _id: reunionId, empresaId });
    if (!result.deletedCount) throw new Error('Reunion no encontrada');
    return {
      id: reunionId,
      documentos: [...new Set([
        ...(reunion.documentos || []),
        ...(reunion.seguimientos || []).flatMap(item => item.documentos || []),
        ...(reunion.convocatoriaImagenes || []),
        ...(reunion.imagenesParticipantes || [])
      ].map(documento => documento.url).filter(Boolean))]
    };
  }

  static resolveFollowupDocuments(reunion, documents) {
    if (!Array.isArray(documents)) { const error = new Error('Documentos invalidos'); error.statusCode = 400; throw error; }
    return documents.map(document => {
      const stored = document && mongoose.isValidObjectId(document._id) ? reunion.documentos.id(document._id) : null;
      if (!stored || (document.url && stored.url !== document.url)) {
        const error = new Error('El documento no pertenece a esta reunion.'); error.statusCode = 400; throw error;
      }
      return stored.toObject();
    });
  }

  static async createSeguimiento(empresaId, reunionId, data) {
    const reunion = await this.findReunion(empresaId, reunionId); const status = normalizeMeetingStatus(data.estado ?? data.status ?? 'pendiente');
    reunion.seguimientos.push({ titulo: data.titulo, fecha: data.fecha, hora: data.hora, lugar: data.lugar || '', duracion: data.duracion || '', objetivo: data.objetivo || '', coordinador: data.coordinador || '', participantes: data.participantes || [], departamentos: data.departamentos || [], agenda: data.agenda || [], tipoReunion: data.tipoReunion || 'check-in', status, estado: status, resultadoExitoso: Boolean(data.resultadoExitoso), cronograma: normalizeCronograma(data.cronograma || []), documentos: this.resolveFollowupDocuments(reunion, data.documentos || []), indicadoresVinculados: Array.isArray(data.indicadoresVinculados) ? data.indicadoresVinculados : [] });
    await reunion.save(); return reunion.seguimientos[reunion.seguimientos.length - 1];
  }

  static async updateSeguimiento(empresaId, reunionId, seguimientoId, data, actor) {
    const reunion = await this.findReunion(empresaId, reunionId);
    const seguimiento = reunion.seguimientos.id(seguimientoId);
    if (!seguimiento) {
      const error = new Error('No se encontró el seguimiento que intentas actualizar.');
      error.statusCode = 404;
      throw error;
    }
    if (data.documentos !== undefined) data = { ...data, documentos: this.resolveFollowupDocuments(reunion, data.documentos) };
    const campos = ['status', 'estado', 'conclusion', 'minuta', 'acuerdos', 'resultadoExitoso', 'tipoReunion', 'cronograma', 'documentos', 'indicadoresVinculados'];
    campos.forEach(campo => {
      if (data[campo] !== undefined) seguimiento[campo] = campo === 'status' || campo === 'estado'
        ? normalizeMeetingStatus(data[campo], seguimiento[campo] || 'pendiente')
        : campo === 'cronograma'
          ? normalizeCronograma(data[campo])
          : campo === 'acuerdos'
            ? mergeAgreementRecords(seguimiento.acuerdos, data[campo], actor)
            : data[campo];
    });
    if (data.status !== undefined || data.estado !== undefined) { const status = normalizeMeetingStatus(data.estado ?? data.status ?? seguimiento.status, 'pendiente'); seguimiento.status = status; seguimiento.estado = status; }
    await reunion.save(); return seguimiento;
  }

  static async deleteSeguimiento(empresaId, reunionId, seguimientoId) {
    const reunion = await this.findReunion(empresaId, reunionId);
    if (!reunion.seguimientos.id(seguimientoId)) {
      const error = new Error('No se encontró el seguimiento que intentas eliminar.');
      error.statusCode = 404;
      throw error;
    }
    reunion.seguimientos.pull(seguimientoId);
    await reunion.save();
    return { id: seguimientoId };
  }

  // ---------- OBJETIVOS DE EMPRESA ----------
  static async createObjetivo(empresaId, data) {
    const empresa = await Empresa.findById(empresaId);
    if (!empresa) throw new Error('Empresa no encontrada');
    empresa.objetivos.push({ nombre: data.nombre, prioridad: data.prioridad || 'media', progreso: data.progreso || 0, status: data.status || 'pendiente', descripcion: data.descripcion || '', tasks: data.tasks || [], tipoArea: data.tipoArea || 'general', areasInvolucradas: data.areasInvolucradas || [] });
    await empresa.save();
    return empresa.objetivos[empresa.objetivos.length - 1];
  }

  static async updateObjetivo(empresaId, objetivoId, data) {
    const empresa = await Empresa.findById(empresaId);
    if (!empresa) throw new Error('Empresa no encontrada');
    const objetivo = empresa.objetivos.id(objetivoId);
    if (!objetivo) throw new Error('Objetivo no encontrado');
    ['nombre', 'prioridad', 'progreso', 'status', 'descripcion', 'tasks', 'tipoArea', 'areasInvolucradas'].forEach(campo => { if (data[campo] !== undefined) objetivo[campo] = data[campo]; });
    await empresa.save();
    return objetivo;
  }

  static async deleteObjetivo(empresaId, objetivoId) {
    const empresa = await Empresa.findById(empresaId);
    if (!empresa) throw new Error('Empresa no encontrada');
    if (!empresa.objetivos.id(objetivoId)) {
      const error = new Error('No se encontró el objetivo que intentas eliminar.');
      error.statusCode = 404;
      throw error;
    }
    empresa.objetivos.pull(objetivoId);
    await empresa.save();
    return { id: objetivoId };
  }
  // ---------- VERIFICAR USUARIO ----------
  static async verifyUser(email) {
    try {
      const usuario = await Usuario.findOne({ email: String(email).trim().toLowerCase() }).populate('empresaId');
      if (!usuario) return null;
      return {
        id: usuario._id,
        empresa_id: usuario.empresaId._id,
        email: usuario.email,
        password_hash: usuario.passwordHash
      };
    } catch (error) {
      console.error('Error en verifyUser:', error.message);
      throw error;
    }
  }

  static async claimFirstAdministrator(usuarioId) {
    try {
      const config = await AdministradorConfig.findOneAndUpdate(
        { _id: 'principal' },
        { $setOnInsert: { usuarioId } },
        { upsert: true, new: true }
      );
      return String(config.usuarioId) === String(usuarioId);
    } catch (error) {
      if (error.code !== 11000) throw error;
      const config = await AdministradorConfig.findById('principal');
      if (!config) throw error;
      return String(config.usuarioId) === String(usuarioId);
    }
  }

  static async isAdministratorAccount(usuarioId) {
    if (!mongoose.isValidObjectId(usuarioId)) return false;
    const config = await AdministradorConfig.findOne({ _id: 'principal', usuarioId }).select('_id').lean();
    return Boolean(config);
  }

  static async getEmpresasParaRevision() {
      return Empresa.find({})
        .select('nombre tipoPersona razonSocial rfc domicilioFiscal regimenFiscal representanteLegal telefonoContacto verificacion email createdAt')
        .sort({ 'verificacion.estado': 1, createdAt: -1 })
        .lean();
    }

  static async actualizarVerificacion(empresaId, estado, notas, revisadoPor) {
      const empresa = await Empresa.findByIdAndUpdate(
        empresaId,
        {
          $set: {
            'verificacion.estado': estado,
            'verificacion.notas': notas || '',
            'verificacion.revisadoEn': new Date(),
            'verificacion.revisadoPor': revisadoPor
          }
        },
        { new: true, runValidators: true }
      ).select('nombre razonSocial rfc verificacion');
      if (!empresa) throw new Error('Empresa no encontrada');
      return empresa;
  }
}

module.exports = EmpresaModel;
