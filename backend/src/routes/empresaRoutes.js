const express = require('express');
const router = express.Router();
const EmpresaController = require('../controllers/empresaController');
const authMiddleware = require('../middleware/auth');
const reviewerAuth = require('../middleware/reviewerAuth');
const meetingUpload = require('../middleware/meetingUpload');
const convocationImageUpload = require('../middleware/convocationImageUpload');
const employeeAuth = require('../middleware/employeeAuth');
const employeeAssignmentAuth = require('../middleware/employeeAssignmentAuth');
const employeeSpreadsheetUpload = require('../middleware/employeeSpreadsheetUpload');
const presentationUpload = require('../middleware/presentationUpload');
const strategicPlanUpload = require('../middleware/strategicPlanUpload');
const authRateLimit = require('../middleware/authRateLimit');
const resourceLimits = require('../middleware/resourceLimits');
const uploadBudget = require('../middleware/uploadBudget');
const { withUploadedFileCleanup } = require('../utils/uploadFiles');
const {
  registerValidation,
  companyUpdateValidation,
  loginValidation,
  accountSelectionValidation,
  accountUnificationValidation,
  reunionValidation,
  updateReunionValidation,
  rescheduleWeeklyMeetingValidation,
  updateTextValidation,
  handleValidation
} = require('../middleware/validation');

// ===== RUTAS PUBLICAS =====
router.post('/register', registerValidation, authRateLimit, EmpresaController.register);
router.post('/login', loginValidation, authRateLimit, EmpresaController.login);
router.post('/login/select', accountSelectionValidation, authRateLimit, EmpresaController.selectLoginAccount);
router.post('/account/unify', accountUnificationValidation, authRateLimit, EmpresaController.unifyAccounts);
router.post('/reviewer/login', loginValidation, authRateLimit, EmpresaController.reviewerLogin);
router.post('/admin/login', loginValidation, authRateLimit, EmpresaController.reviewerLogin);
router.post('/auth/logout', EmpresaController.logout);
router.get('/reviewer/empresas', reviewerAuth, EmpresaController.listForReview);
router.put('/reviewer/empresas/:id', reviewerAuth, EmpresaController.reviewEmpresa);
router.get('/admin/empresas', reviewerAuth, EmpresaController.listForReview);
router.put('/admin/empresas/:id', reviewerAuth, EmpresaController.reviewEmpresa);
router.get('/health', EmpresaController.healthCheck);
router.post('/employee/company-lookup', EmpresaController.getEmployeeCompanyByCode);
router.post('/employee/account/register', authRateLimit, EmpresaController.registerEmployeeAccount);
router.post('/employee/account/login', loginValidation, authRateLimit, EmpresaController.employeeAccountLogin);

// ===== RUTAS PROTEGIDAS =====

// Empresa
router.get('/empresa', authMiddleware, EmpresaController.getEmpresa);
router.get('/empresa/exportar-texto', authMiddleware, EmpresaController.exportCompanyText);
router.post('/empresa/codigo-invitacion', authMiddleware, EmpresaController.generateCompanyInviteCode);
router.put('/empresa/convocatorias/smtp', authMiddleware, EmpresaController.saveCompanySmtp);
router.delete('/empresa/convocatorias/smtp', authMiddleware, EmpresaController.deleteCompanySmtp);
router.put('/empresa', authMiddleware, companyUpdateValidation, EmpresaController.updateEmpresa);
router.put('/foda', authMiddleware, EmpresaController.updateFODA);
router.post('/empresa/plan-estrategico', authMiddleware, resourceLimits('upload', 20), uploadBudget, strategicPlanUpload.single('archivo'), withUploadedFileCleanup(EmpresaController.uploadStrategicPlan));
router.post('/empresa/empleados', authMiddleware, EmpresaController.createEmployee);
router.put('/empresa/empleados/:employeeId', authMiddleware, EmpresaController.updateEmployeeProfile);
router.delete('/empresa/empleados/:employeeId', authMiddleware, EmpresaController.deleteEmployee);
router.get('/empresa/empleados/:employeeId/indicadores-personales', authMiddleware, EmpresaController.getManagedEmployeeObjectives);
router.post('/empresa/empleados/:employeeId/indicadores-personales', authMiddleware, EmpresaController.createManagedEmployeeObjective);
router.put('/empresa/empleados/:employeeId/indicadores-personales/:objectiveId', authMiddleware, EmpresaController.updateManagedEmployeeObjective);
router.delete('/empresa/empleados/:employeeId/indicadores-personales/:objectiveId', authMiddleware, EmpresaController.deleteManagedEmployeeObjective);

// Portal independiente de empleados
router.get('/employee/portal', employeeAuth, EmpresaController.getEmployeePortal);
router.get('/employee/session', employeeAuth, EmpresaController.employeeSession);
router.post('/employee/session/company', employeeAuth, EmpresaController.switchEmployeeCompany);
router.post('/employee/team/employees', employeeAuth, employeeAssignmentAuth, EmpresaController.addEmployeeFromEmployeePortal);
router.post('/employee/managed-subareas', employeeAuth, employeeAssignmentAuth, EmpresaController.addEmployeeManagedSubarea);
router.post('/employee/area-objectives', employeeAuth, employeeAssignmentAuth, EmpresaController.createEmployeeAreaObjective);
router.put('/employee/area-objectives/:objectiveId', employeeAuth, employeeAssignmentAuth, EmpresaController.updateEmployeeAreaObjective);
router.delete('/employee/area-objectives/:objectiveId', employeeAuth, employeeAssignmentAuth, EmpresaController.deleteEmployeeAreaObjective);
router.post('/employee/meetings/:id/spreadsheets', employeeAuth, employeeAssignmentAuth, resourceLimits('upload', 20), uploadBudget, employeeSpreadsheetUpload.single('archivo'), withUploadedFileCleanup(EmpresaController.uploadEmployeeMeetingSpreadsheet));
router.delete('/employee/meetings/:id/spreadsheets/:documentId', employeeAuth, employeeAssignmentAuth, EmpresaController.deleteEmployeeMeetingSpreadsheet);
router.get('/employee/meetings/:id/spreadsheets/:documentId/indicators', employeeAuth, employeeAssignmentAuth, resourceLimits('preview', 20), EmpresaController.getEmployeeMeetingSpreadsheetInsights);
router.put('/employee/profile', employeeAuth, employeeAssignmentAuth, EmpresaController.completeEmployeeProfile);
router.put('/employee/personal-strategy', employeeAuth, employeeAssignmentAuth, EmpresaController.updateEmployeePersonalStrategy);
router.post('/employee/personal-meetings', employeeAuth, employeeAssignmentAuth, EmpresaController.createEmployeePersonalMeeting);
router.put('/employee/personal-meetings/:meetingId', employeeAuth, employeeAssignmentAuth, EmpresaController.updateEmployeePersonalMeeting);
router.delete('/employee/personal-meetings/:meetingId', employeeAuth, employeeAssignmentAuth, EmpresaController.deleteEmployeePersonalMeeting);
router.get('/employee/personal-objectives', employeeAuth, employeeAssignmentAuth, EmpresaController.getEmployeePersonalObjectives);
router.post('/employee/personal-objectives', employeeAuth, employeeAssignmentAuth, EmpresaController.createEmployeePersonalObjective);
router.put('/employee/personal-objectives/:objectiveId', employeeAuth, employeeAssignmentAuth, EmpresaController.updateEmployeePersonalObjective);
router.delete('/employee/personal-objectives/:objectiveId', employeeAuth, employeeAssignmentAuth, EmpresaController.deleteEmployeePersonalObjective);

// Reuniones
router.post('/reuniones', authMiddleware, reunionValidation, EmpresaController.createReunion);
router.post('/reuniones/con-imagenes', authMiddleware, resourceLimits('upload', 20), uploadBudget, convocationImageUpload, withUploadedFileCleanup(async (req, res, next) => {
  try {
    const { meetingData } = req.body || {};
    const parsedMeetingData = JSON.parse(meetingData);
    if (!parsedMeetingData || typeof parsedMeetingData !== 'object' || Array.isArray(parsedMeetingData)) {
      return res.status(400).json({ success: false, message: 'Los datos de la reunión no son válidos.' });
    }
    req.body = parsedMeetingData;
    await Promise.all(reunionValidation.slice(0, -1).map(validation => validation.run(req)));
    let isValid = false;
    handleValidation(req, res, () => { isValid = true; });
    if (isValid) return EmpresaController.createReunion(req, res, next);
    return undefined;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return res.status(400).json({ success: false, message: 'Los datos de la reunión no son válidos.' });
    }
    return next(error);
  }
}));
router.put('/reuniones/:id/repeticion/fecha', authMiddleware, rescheduleWeeklyMeetingValidation, EmpresaController.rescheduleWeeklyReunion);
router.put('/reuniones/:id/repeticion/detener', authMiddleware, EmpresaController.stopWeeklyReunion);
router.put('/reuniones/:id', authMiddleware, updateReunionValidation, EmpresaController.updateReunion);
router.put('/reuniones/:id/completar', authMiddleware, EmpresaController.completeReunion);
router.put('/reuniones/:id/minuta', authMiddleware, updateTextValidation, EmpresaController.updateMinuta);
router.post('/reuniones/:id/documentos', authMiddleware, resourceLimits('upload', 20), uploadBudget, presentationUpload.array('archivo', 20), withUploadedFileCleanup(EmpresaController.uploadReunionDocumento));
router.get('/reuniones/:id/documentos/:documentoId/vista-previa', authMiddleware, resourceLimits('preview', 20), EmpresaController.previewReunionDocumento);
router.put('/reuniones/:id/presentacion/:documentoId/rangos', authMiddleware, EmpresaController.updatePresentationAreaRanges);
router.put('/reuniones/:id/documentos/:documentoId', authMiddleware, resourceLimits('upload', 20), uploadBudget, meetingUpload.single('archivo'), withUploadedFileCleanup(EmpresaController.replaceReunionDocumento));
router.delete('/reuniones/:id/documentos/:documentoId', authMiddleware, EmpresaController.deleteReunionDocumento);
router.delete('/reuniones/:id', authMiddleware, EmpresaController.deleteReunion);
router.post('/reuniones/:id/reenviar', authMiddleware, EmpresaController.reenviarConvocatoria);

// Seguimientos
router.post('/reuniones/:reunionId/seguimientos', authMiddleware, EmpresaController.createSeguimiento);
router.put('/reuniones/:reunionId/seguimientos/:id', authMiddleware, updateTextValidation, EmpresaController.updateSeguimiento);
router.delete('/reuniones/:reunionId/seguimientos/:id', authMiddleware, EmpresaController.deleteSeguimiento);

// Objetivos
router.post('/objetivos', authMiddleware, EmpresaController.createObjetivo);
router.put('/objetivos/:id', authMiddleware, EmpresaController.updateObjetivo);
router.delete('/objetivos/:id', authMiddleware, EmpresaController.deleteObjetivo);

module.exports = router;