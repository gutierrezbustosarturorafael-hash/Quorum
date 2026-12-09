const EmpresaModel = require('../models/empresaModel');

module.exports = async (req, res, next) => {
  try {
    const profile = await EmpresaModel.getEmpleadoProfile(req.user.empresaId, req.user.employeeId);
    if (!profile || String(profile.empresaId) !== String(req.user.empresaId)) {
      return res.status(403).json({ success: false, message: 'La cuenta no pertenece a esta empresa.' });
    }
    if (profile.rol !== 'directivo'
      || profile.asignacionConfirmada === false
      || !profile.liderazgoConfirmado
      || !profile.jefaturaConfirmada) {
      return res.status(403).json({
        success: false,
        message: 'La bitácora de acuerdos está disponible solo para directivos con asignación confirmada.'
      });
    }

    const areas = new Set([
      profile.area,
      profile.subarea,
      ...(profile.areasACargo || []),
      ...(profile.dirigeSubareas ? profile.subareas || [] : [])
    ].map(area => String(area || '').trim()).filter(Boolean));
    if (profile.esJefeEmpresa) {
      const companyData = await EmpresaModel.getEmployeePortalData(req.user.empresaId);
      (companyData?.empresa?.departamentos || []).forEach(area => areas.add(area));
      Object.values(companyData?.empresa?.subareasPorDepartamento || {})
        .flat()
        .forEach(area => areas.add(area));
    }
    if (!areas.size) {
      return res.status(403).json({
        success: false,
        message: 'No tienes áreas asignadas para consultar la bitácora de acuerdos.'
      });
    }

    req.employeeProfile = profile;
    req.agreementAreas = [...areas];
    return next();
  } catch (error) {
    console.error('Directivo agreement authorization error:', error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'No se pudo verificar el acceso a la bitácora de acuerdos.'
    });
  }
};
