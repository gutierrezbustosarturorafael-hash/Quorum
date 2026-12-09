const { body, validationResult } = require('express-validator');

const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const details = errors.array({ onlyFirstError: true }).map(error => ({
      field: error.path,
      message: error.msg
    }));
    return res.status(400).json({
      success: false,
      message: `Revisa los siguientes campos: ${details.map(error => `${error.field} (${error.message})`).join(', ')}`,
      errors: details
    });
  }
  next();
};

const text = (field, label, max = 5000) => body(field)
  .optional({ nullable: true })
  .isString().withMessage(`${label} debe ser texto`)
  .trim()
  .isLength({ max }).withMessage(`${label} excede el límite permitido`);

const registerValidation = [
  body('nombre').isString().trim().isLength({ min: 2, max: 160 }).withMessage('El nombre no es válido'),
  body('tipoPersona').isIn(['fisica', 'moral']).withMessage('El tipo de persona no es válido'),
  body('razonSocial').isString().trim().isLength({ min: 2, max: 200 }).withMessage('La razón social no es válida'),
  body('rfc').isString().trim().matches(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i).withMessage('El RFC no tiene un formato válido'),
  body('domicilioFiscal').isString().trim().isLength({ min: 5, max: 500 }).withMessage('El domicilio fiscal no es válido'),
  body('regimenFiscal').isString().trim().isLength({ min: 2, max: 160 }).withMessage('El régimen fiscal no es válido'),
  body('representanteLegal').isString().trim().isLength({ min: 2, max: 160 }).withMessage('El representante legal no es válido'),
  body('telefonoContacto').isString().trim().matches(/^[0-9+() -]{8,20}$/).withMessage('El teléfono no es válido'),
  body('mision').isString().trim().isLength({ min: 2, max: 5000 }).withMessage('La misión no es válida'),
  body('vision').isString().trim().isLength({ min: 2, max: 5000 }).withMessage('La visión no es válida'),
  body('email').isEmail().normalizeEmail().withMessage('El correo no es válido'),
  body('password').isString().isLength({ min: 8, max: 128 }).withMessage('La contraseña debe tener entre 8 y 128 caracteres'),
  body('termsAccepted').custom(value => value === true).withMessage('Debes aceptar los términos y condiciones'),
  body('termsVersion').isString().trim().isLength({ min: 1, max: 40 }).withMessage('La versión de términos no es válida'),
  handleValidation
];

const companyUpdateValidation = [
  body('tipoPersona').optional().isIn(['fisica', 'moral']).withMessage('El tipo de persona no es válido'),
  body('razonSocial').optional().isString().trim().isLength({ min: 2, max: 200 }).withMessage('La razón social no es válida'),
  body('rfc').optional().isString().trim().matches(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i).withMessage('El RFC no tiene un formato válido'),
  body('domicilioFiscal').optional().isString().trim().isLength({ min: 5, max: 500 }).withMessage('El domicilio fiscal no es válido'),
  body('regimenFiscal').optional().isString().trim().isLength({ min: 2, max: 160 }).withMessage('El régimen fiscal no es válido'),
  body('representanteLegal').optional().isString().trim().isLength({ min: 2, max: 160 }).withMessage('El representante legal no es válido'),
  body('telefonoContacto').optional().isString().trim().matches(/^[0-9+() -]{8,20}$/).withMessage('El teléfono no es válido'),
  handleValidation
];

const loginValidation = [
  body('email').isEmail().normalizeEmail().withMessage('El correo no es válido'),
  body('password').isString().isLength({ min: 1, max: 128 }).withMessage('La contraseña no es válida'),
  body('empresaId').optional().isMongoId().withMessage('La empresa seleccionada no es válida'),
  handleValidation
];

const accountSelectionValidation = [
  body('email').isEmail().normalizeEmail().withMessage('El correo no es válido'),
  body('selectionToken').isString().isLength({ min: 1, max: 2048 }).withMessage('La selección no es válida'),
  body('role').isIn(['company', 'employee']).withMessage('El perfil seleccionado no es válido'),
  body('membershipId').isMongoId().withMessage('El perfil seleccionado no es válido'),
  handleValidation
];

const accountUnificationValidation = [
  body('email').isEmail().normalizeEmail().withMessage('El correo no es válido'),
  body('organizerPassword').isString().isLength({ min: 1, max: 128 }).withMessage('La contraseña organizadora no es válida'),
  body('employeePassword').isString().isLength({ min: 1, max: 128 }).withMessage('La contraseña de colaborador no es válida'),
  body('newPassword').isString().isLength({ min: 8, max: 128 }).withMessage('La nueva contraseña debe tener entre 8 y 128 caracteres'),
  body('confirmPassword').custom((value, { req }) => value === req.body.newPassword)
    .withMessage('La confirmación no coincide con la nueva contraseña'),
  handleValidation
];

const reunionValidation = [
  body('titulo').isString().trim().isLength({ min: 2, max: 200 }).withMessage('El título no es válido'),
  body('fecha').isISO8601().withMessage('La fecha no es válida'),
  body('hora').matches(/^([01]\d|2[0-3]):[0-5]\d$/).withMessage('La hora no es válida'),
  text('lugar', 'El lugar', 200),
  text('duracion', 'La duración', 80),
  text('objetivo', 'El objetivo', 5000),
  text('coordinador', 'El coordinador', 160),
  body('recurrenciaSemanal').optional().isBoolean().withMessage('La repetición semanal no es válida'),
  body('agenda').optional().isArray({ max: 50 }).withMessage('La agenda no es válida'),
  body('departamentos').optional().isArray({ max: 50 }).withMessage('Los departamentos no son válidos'),
  handleValidation
];

const updateTextValidation = [
  text('minuta', 'La minuta', 30000),
  text('conclusion', 'La conclusión', 5000),
  body('acuerdos').optional().isArray({ max: 100 }).withMessage('Los acuerdos no son válidos'),
  handleValidation
];

const attendanceValidation = [
  body('asistencia').isArray({ max: 500 }).withMessage('La lista de asistencia no es válida'),
  body('asistencia.*.personaId').isString().trim().isLength({ min: 1, max: 160 }).withMessage('El identificador del asistente no es válido'),
  body('asistencia.*.nombre').isString().trim().isLength({ min: 1, max: 160 }).withMessage('El nombre del asistente no es válido'),
  body('asistencia.*.area').optional().isString().trim().isLength({ max: 160 }).withMessage('El área del asistente no es válida'),
  body('asistencia.*.tipo').isIn(['directivo', 'colaborador', 'participante', 'invitado']).withMessage('El tipo de asistente no es válido'),
  body('asistencia.*.estatus').isIn(['presente', 'ausente', 'retardo']).withMessage('El estatus de asistencia no es válido'),
  body('asistencia.*.horaLlegada').optional().isString().matches(/^$|^([01]\d|2[0-3]):[0-5]\d$/).withMessage('La hora de llegada debe tener formato HH:MM'),
  handleValidation
];

const agreementStatusValidation = [
  body('estado').isIn(['pendiente', 'en-proceso', 'completado']).withMessage('El estado del acuerdo no es válido'),
  body('seguimientoId').optional({ checkFalsy: true }).isMongoId().withMessage('El seguimiento no es válido'),
  handleValidation
];

const updateReunionValidation = [
  body('titulo').optional().isString().trim().isLength({ min: 2, max: 200 }).withMessage('El título no es válido'),
  body('fecha').optional().isISO8601({ strict: true, strictSeparator: true }).withMessage('La fecha no es válida'),
  body('hora').optional().matches(/^([01]\d|2[0-3]):[0-5]\d$/).withMessage('La hora no es válida'),
  text('lugar', 'El lugar', 200),
  text('duracion', 'La duración', 80),
  text('objetivo', 'El objetivo', 5000),
  text('coordinador', 'El coordinador', 160),
  text('minuta', 'La minuta', 30000),
  text('conclusion', 'La conclusión', 5000),
  body('agenda').optional().isArray({ max: 50 }).withMessage('La agenda no es válida'),
  body('departamentos').optional().isArray({ max: 50 }).withMessage('Los departamentos no son válidos'),
  body('departamentos.*').isString().trim().isLength({ min: 1, max: 160 }).withMessage('El área no es válida'),
  body('empleadosInvitados').optional().isArray({ max: 500 }).withMessage('Los colaboradores invitados no son válidos'),
  body('empleadosInvitados.*').isMongoId().withMessage('El colaborador invitado no es válido'),
  body('acuerdos').optional().isArray({ max: 100 }).withMessage('Los acuerdos no son válidos'),
  body('status').optional().isString().isLength({ max: 40 }).withMessage('El estado no es válido'),
  body('estado').optional().isString().isLength({ max: 40 }).withMessage('El estado no es válido'),
  body('resultadoExitoso').optional().isBoolean().withMessage('El resultado no es válido'),
  body('tipoReunion').optional().isString().isLength({ max: 80 }).withMessage('El tipo de reunión no es válido'),
  body('cronograma').optional().isArray({ max: 50 }).withMessage('El cronograma no es válido'),
  body('indicadoresVinculados').optional().isArray({ max: 100 }).withMessage('Los indicadores vinculados no son válidos'),
  body('objetivosDefinidos').optional().isArray({ max: 100 }).withMessage('Los objetivos definidos no son válidos'),
  handleValidation
];

const rescheduleWeeklyMeetingValidation = [
  body('fecha').isISO8601({ strict: true, strictSeparator: true }).withMessage('La fecha no es válida'),
  handleValidation
];

module.exports = {
  registerValidation,
  companyUpdateValidation,
  loginValidation,
  accountSelectionValidation,
  accountUnificationValidation,
  reunionValidation,
  updateTextValidation,
  attendanceValidation,
  agreementStatusValidation,
  updateReunionValidation,
  rescheduleWeeklyMeetingValidation,
  handleValidation
};
