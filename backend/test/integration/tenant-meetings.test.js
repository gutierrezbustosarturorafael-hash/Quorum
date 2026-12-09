const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const mongoose = require('mongoose');

// No dotenv and no fallback to MONGODB_URI. Only a local disposable database is accepted.
test('two-company meeting lifecycle, invitations, uploads, personal resources and atomic admin claim', { skip: !process.env.TEST_MONGODB_URI, timeout: 60000 }, async t => {
  const uri = new URL(process.env.TEST_MONGODB_URI);
  assert.equal(uri.protocol, 'mongodb:');
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(uri.hostname), 'Only isolated local MongoDB allowed');
  const databaseName = 'quorum_test_' + crypto.randomBytes(12).toString('hex');
  process.env.JWT_SECRET = 'dummy-integration-secret-at-least-32-characters';
  process.env.UPLOADS_DIR = await fs.mkdtemp(path.join(os.tmpdir(), 'quorum-files-test-'));
  process.env.NODE_ENV = 'test';
  const Model = require('../../src/models/empresaModel');
  const Controller = require('../../src/controllers/empresaController');
  const email = require('../../src/services/emailService');
  const security = require('../../src/services/authSecurity');
  const files = require('../../src/services/fileMaintenance');
  await mongoose.connect(process.env.TEST_MONGODB_URI, { dbName: databaseName, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    t.mock.restoreAll();
    if (mongoose.connection.name === databaseName && databaseName.startsWith('quorum_test_')) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await fs.rm(process.env.UPLOADS_DIR, { recursive: true, force: true });
  });
  await security.initializeAuthSecurity();
  assert.ok((await mongoose.model('AuthRateLimit').collection.indexes()).some(index => index.expireAfterSeconds === 0 && index.key.expiresAt === 1));
  const Company = mongoose.model('Empresa');
  const Employee = mongoose.model('Empleado');
  const Meeting = mongoose.model('Reunion');
  const createCompany = suffix => Company.create({ nombre: 'Empresa ' + suffix, razonSocial: 'Fixture ' + suffix, rfc: 'TEST' + suffix, representanteLegal: 'Persona', telefonoContacto: '5555555555', mision: 'Fixture', vision: 'Fixture', departamentos: ['Ventas'], verificacion: { estado: 'aprobada' }, directivos: [{ nombre: 'Directivo ' + suffix, email: 'director' + suffix + '@example.test', area: 'Ventas' }] });
  const a = await createCompany('A'), b = await createCompany('B');
  const ea = await Employee.create({ empresaId: a._id, email: 'a@example.test', nombre: 'A', area: 'Ventas', rol: 'trabajador' });
  const eaOther = await Employee.create({ empresaId: a._id, email: 'a-other@example.test', nombre: 'A Otro', area: 'Ventas', rol: 'trabajador' });
  const eaMarketing = await Employee.create({ empresaId: a._id, email: 'a-marketing@example.test', nombre: 'A Marketing', area: 'Marketing', rol: 'trabajador' });
  const eb = await Employee.create({ empresaId: b._id, email: 'b@example.test', nombre: 'B', area: 'Ventas', rol: 'trabajador' });
  const marketingDirector = { nombre: 'Directiva Marketing', email: 'marketing@example.test', area: 'Marketing' };
  await Company.updateOne({ _id: a._id }, {
    $set: { departamentos: ['Ventas', 'Marketing'] },
    $push: { directivos: marketingDirector }
  });
  const savedMarketingDirector = await Company.findById(a._id).select('directivos');
  const marketingDirectorId = savedMarketingDirector.directivos.find(item => item.email === marketingDirector.email)._id;
  const sessions = require('../../src/services/sessions');
  const jwt = require('jsonwebtoken');
  const { COOKIE_NAMES } = require('../../src/utils/authCookies');
  await sessions.initializeSessions();
  assert.ok((await mongoose.model('AuthSession').collection.indexes()).some(index => index.expireAfterSeconds === 0));
  const account = await mongoose.model('Usuario').create({ empresaId: a._id, email: 'organizer@example.test', passwordHash: 'dummy-hash' });
  const sessionClaims = { empresaId: String(a._id), email: account.email };
  const firstToken = await sessions.issueSession('company', sessionClaims, 600, account.passwordHash);
  const firstPayload = jwt.verify(firstToken, process.env.JWT_SECRET);
  assert.ok(await sessions.validateSession(firstPayload, 'company'));
  await sessions.revokeSession({ headers: { cookie: COOKIE_NAMES.company + '=' + firstToken } }, 'company');
  await assert.rejects(sessions.validateSession(firstPayload, 'company'), { statusCode: 401 });
  const secondToken = await sessions.issueSession('company', sessionClaims, 600, account.passwordHash);
  const secondPayload = jwt.verify(secondToken, process.env.JWT_SECRET);
  await mongoose.model('Usuario').updateOne({ _id: account._id }, { $set: { passwordHash: 'changed-hash' } });
  await assert.rejects(sessions.validateSession(secondPayload, 'company'), { statusCode: 401 });
  const thirdPayload = jwt.verify(await sessions.issueSession('company', sessionClaims, 600, 'changed-hash'), process.env.JWT_SECRET);
  await Company.updateOne({ _id: a._id }, { $set: { 'verificacion.estado': 'suspendida' } });
  await assert.rejects(sessions.validateSession(thirdPayload, 'company'), { statusCode: 403 });
  await assert.rejects(sessions.issueSession('company', sessionClaims, 600, 'changed-hash'), { statusCode: 403 });
  await Company.updateOne({ _id: a._id }, { $set: { 'verificacion.estado': 'aprobada' } });
  await mongoose.model('AuthSession').updateOne({ _id: thirdPayload.sid }, { $set: { expiresAt: new Date(0) } });
  await assert.rejects(sessions.validateSession(thirdPayload, 'company'), { statusCode: 401 });
  assert.equal(await Model.getEmpleadoProfile(a._id, eb._id), null);
  await assert.rejects(Model.completeEmpleadoProfile(a._id, eb._id, {}), { statusCode: 404 });
  const draft = { titulo: 'Revision mensual', fecha: '2030-01-01', hora: '10:00', agenda: ['Avances', 'Acuerdos'], departamentos: ['Ventas'], empleadosInvitados: [ea._id], directivosSeleccionados: [a.directivos[0]._id], cronograma: [{ area: 'Ventas', tiempo: '00:15' }] };
  await assert.rejects(Model.createReunion(a._id, { ...draft, empleadosInvitados: [eb._id] }));
  await assert.rejects(Model.createReunion(a._id, { ...draft, directivosSeleccionados: [b.directivos[0]._id] }), { statusCode: 400 });
  t.mock.method(Model, 'getSmtpCredentials', async () => ({ email: 'dummy@example.test', password: 'dummy' }));
  const sentInvitations = [];
  const sentRecipientEmails = [];
  const mail = t.mock.method(email, 'sendConvocatoria', async (meeting, name, recipients) => {
    sentInvitations.push(meeting);
    sentRecipientEmails.push(recipients.map(person => person.email));
    assert.ok(recipients.some(person => person.email === ea.email));
    assert.ok(recipients.every(person => person.email !== eb.email));
    return { success: true };
  });
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await Controller.createReunion({ user: { empresaId: a._id }, body: draft }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.convocatoriaEnviada, true);
  assert.equal(mail.mock.callCount(), 1);
  const id = res.body.data._id;
  assert.deepEqual(res.body.data.agenda.toObject(), draft.agenda);
  assert.equal((await Meeting.findById(id)).convocatoriaEnviada, true);
  for (const action of [
    () => Model.updateReunion(b._id, id, { minuta: 'foreign' }),
    () => Model.createSeguimiento(b._id, id, { titulo: 'foreign', fecha: '2030-02-01', hora: '12:00' }),
    () => Model.addReunionDocumento(b._id, id, { area: 'Ventas', nombreArchivo: 'foreign.pdf' }),
    () => Model.deleteReunion(b._id, id)
  ]) await assert.rejects(action(), { statusCode: 404 });
  const filePath = path.join(process.env.UPLOADS_DIR, 'reuniones', String(id), 'fixture.pdf');
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, 'dummy fixture');
  const url = '/uploads/reuniones/' + id + '/fixture.pdf';
  const doc = await Model.addReunionDocumento(a._id, id, { area: 'Ventas', nombreArchivo: 'fixture.pdf', tipo: 'PDF', url });
  assert.ok(doc._id);
  const duplicateDoc = await Model.addReunionDocumento(a._id, id, {
    area: 'Ventas',
    nombreArchivo: 'fixture.pdf',
    tipo: 'PDF',
    url: `/uploads/reuniones/${id}/fixture-copy.pdf`
  });
  await Model.deleteReunionDocumento(a._id, id, duplicateDoc._id);
  assert.ok((await Model.findReunion(a._id, id)).cronograma[0].documentos.includes('fixture.pdf'));
  const uploadedSpreadsheets = await Model.addReunionDocumentos(a._id, id, [
    { area: 'Ventas', nombreArchivo: 'enero.xlsx', tipo: 'XLSX', url: `/uploads/reuniones/${id}/enero.xlsx`, origen: 'empleado', empleadoId: ea._id },
    { area: 'Ventas', nombreArchivo: 'febrero.xlsx', tipo: 'XLSX', url: `/uploads/reuniones/${id}/febrero.xlsx`, origen: 'empleado', empleadoId: ea._id }
  ]);
  assert.equal(uploadedSpreadsheets.length, 2);
  const imageProfile = await Model.getEmpleadoProfile(a._id, ea._id);
  const participantImages = Array.from({ length: 4 }, (_, index) => ({
    nombreArchivo: `evidencia-${index + 1}.png`,
    nombreCargador: ea.nombre,
    contentType: 'image/png',
    url: `/uploads/reuniones/${id}/evidencia-${index + 1}.png`
  }));
  const savedParticipantImages = await Model.addEmployeeMeetingImages(a._id, imageProfile, id, participantImages);
  assert.equal(savedParticipantImages.length, 4);
  await assert.rejects(
    Model.addEmployeeMeetingImages(a._id, imageProfile, id, [participantImages[0]]),
    { statusCode: 409 }
  );
  const otherEmployeeMeetings = await Model.getEmployeeMeetings(
    a._id,
    await Model.getEmpleadoProfile(a._id, eaOther._id)
  );
  assert.equal(otherEmployeeMeetings.find(meeting => String(meeting._id) === String(id)).imagenesParticipantes.length, 0);
  await assert.rejects(
    Model.addEmployeeMeetingImages(
      a._id,
      await Model.getEmpleadoProfile(a._id, eaMarketing._id),
      id,
      [participantImages[0]]
    ),
    { statusCode: 403 }
  );
  const activePastMeeting = await Model.createReunion(a._id, {
    ...draft,
    titulo: 'Reunión en curso',
    fecha: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    status: 'en_curso',
    estado: 'en_curso'
  });
  assert.ok((await Model.getEmployeeMeetings(a._id, imageProfile))
    .some(meeting => String(meeting._id) === String(activePastMeeting._id)));
  await files.removeStoredFile(filePath);
  assert.ok(await fs.stat(filePath)); // Still referenced: must not move.
  await assert.rejects(Model.getReunionDocumento(b._id, id, doc._id), { statusCode: 404 });
  await assert.rejects(Model.createSeguimiento(a._id, id, { titulo: 'Bad', fecha: '2030-02-01', hora: '12:00', documentos: [{ _id: new mongoose.Types.ObjectId(), url: '/uploads/planes/foreign.pdf' }] }), { statusCode: 400 });
  const follow = await Model.createSeguimiento(a._id, id, { titulo: 'Seguimiento', fecha: '2030-02-01', hora: '12:00', documentos: [doc.toObject()] });
  await Model.updateSeguimiento(a._id, id, follow._id, { status: 'en-progreso', minuta: 'Revision de seguimiento' });
  await assert.rejects(Model.updateSeguimiento(b._id, id, follow._id, { minuta: 'foreign' }), { statusCode: 404 });
  const recurrenceStart = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const recurrenceStartDate = recurrenceStart.toISOString().slice(0, 10);
  const recurringMeeting = await Model.createReunion(a._id, {
    ...draft,
    titulo: 'Revisión semanal',
    fecha: recurrenceStartDate,
    recurrenciaSemanal: true
  });
  recurrenceStart.setUTCDate(recurrenceStart.getUTCDate() + 2);
  const rescheduledDate = recurrenceStart.toISOString().slice(0, 10);
  const rescheduleResponse = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await Controller.rescheduleWeeklyReunion({
    user: { empresaId: a._id },
    params: { id: String(recurringMeeting._id) },
    body: { fecha: rescheduledDate }
  }, rescheduleResponse);
  const rescheduledMeeting = rescheduleResponse.body.data;
  assert.equal(rescheduleResponse.body.convocatoriaEnviada, true);
  assert.equal(sentInvitations[1].fecha, rescheduledDate);
  assert.equal(rescheduledMeeting.fecha, rescheduledDate);
  assert.equal(rescheduledMeeting.recurrenceOccurrenceKey, `${recurringMeeting.serieReunionId}-${rescheduledDate}`);
  assert.equal(rescheduledMeeting.convocatoriaEnviada, true);
  assert.equal((await Meeting.findById(recurringMeeting._id)).convocatoriaEnviada, true);
  const nextWeeklyMeetings = await Model.createNextWeeklyReunions(new Date(`${rescheduledDate}T00:00:00.000Z`));
  assert.equal(nextWeeklyMeetings.length, 1);
  const expectedNextDate = new Date(`${rescheduledDate}T00:00:00.000Z`);
  expectedNextDate.setUTCDate(expectedNextDate.getUTCDate() + 7);
  assert.equal(nextWeeklyMeetings[0].fecha, expectedNextDate.toISOString().slice(0, 10));
  await assert.rejects(
    Model.rescheduleWeeklyReunion(a._id, recurringMeeting._id, rescheduledDate),
    { statusCode: 409 }
  );
  const editResponse = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await Controller.updateReunion({
    user: { empresaId: a._id },
    params: { id: String(id) },
    body: { titulo: 'Revisión mensual actualizada', fecha: '2030-01-02' }
  }, editResponse);
  assert.equal(editResponse.body.convocatoriaEnviada, true);
  assert.equal(editResponse.body.data.titulo, 'Revisión mensual actualizada');
  assert.equal(editResponse.body.data.fecha, '2030-01-02');
  assert.equal(sentInvitations.length, 3);
  const inviteeEditResponse = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await Controller.updateReunion({
    user: { empresaId: a._id },
    params: { id: String(id) },
    body: {
      departamentos: ['Ventas', 'Marketing'],
      empleadosInvitados: [ea._id, eaMarketing._id]
    }
  }, inviteeEditResponse);
  assert.equal(inviteeEditResponse.body.convocatoriaEnviada, true);
  assert.ok(inviteeEditResponse.body.data.directivosSeleccionados
    .some(directorId => String(directorId) === String(marketingDirectorId)));
  assert.ok(sentRecipientEmails[3].includes(eaMarketing.email));
  assert.ok(sentRecipientEmails[3].includes(marketingDirector.email));
  assert.equal(sentInvitations.length, 4);
  await Model.updateReunion(a._id, id, { status: 'completada', minuta: 'Minuta final', acuerdos: [{ descripcion: 'Entregar informe', responsable: 'Persona A', fechaCompromiso: '2030-01-05' }] });
  const saved = await Meeting.findById(id);
  assert.equal(saved.status, 'finalizada'); assert.equal(saved.estado, 'finalizada');
  assert.equal(saved.minuta, 'Minuta final'); assert.equal(saved.acuerdos[0].responsable, 'Persona A');
  assert.equal(saved.acuerdos[0].fechaCompromiso, '2030-01-05');
  const attendance = [{
    personaId: `colaborador:${ea._id}`,
    nombre: ea.nombre,
    area: ea.area,
    tipo: 'colaborador',
    estatus: 'presente',
    horaLlegada: '10:05'
  }];
  await Model.updateMeetingAttendance(a._id, id, attendance);
  assert.equal((await Model.findReunion(a._id, id)).asistencia[0].horaLlegada, '10:05');
  await assert.rejects(Model.updateMeetingAttendance(b._id, id, attendance), { statusCode: 404 });
  assert.equal(saved.seguimientos[0].status, 'en_curso');
  await assert.rejects(Model.addReunionDocumento(a._id, id, { area: 'Ventas', nombreArchivo: 'late.pdf' }), { statusCode: 409 });
  const personal = await Model.createEmployeePersonalMeeting(a._id, ea._id, { titulo: 'Personal', fecha: '2030-01-01', hora: '09:00' });
  await assert.rejects(Model.updateEmployeePersonalMeeting(b._id, eb._id, personal._id, { titulo: 'foreign' }), { statusCode: 404 });
  await assert.rejects(Model.deleteEmployeePersonalMeeting(a._id, eb._id, personal._id), { statusCode: 404 });
  const objective = await Model.createEmployeePersonalObjective(a._id, ea._id, 'Ventas', { nombre: 'Meta' }, 'organizador');
  await assert.rejects(Model.updateEmployeePersonalObjective(b._id, eb._id, objective._id, { progreso: 100 }), { statusCode: 404 });
  await assert.rejects(Model.deleteEmployeePersonalObjective(a._id, eb._id, objective._id), { statusCode: 404 });
  const users = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
  const claims = await Promise.all(users.map(user => Model.claimFirstAdministrator(user)));
  assert.equal(claims.filter(Boolean).length, 1);
  assert.equal(await mongoose.model('AdministradorConfig').countDocuments(), 1);
  for (let i = 0; i < 5; i++) await security.enforceAuthLimits({ ip: '192.0.2.1', path: '/login' }, 'limit@example.test');
  await assert.rejects(security.enforceAuthLimits({ ip: '192.0.2.1', path: '/login' }, ' LIMIT@example.test '), { statusCode: 429 });
  await Model.deleteReunion(a._id, id);
  await files.removeStoredFile(filePath);
  await assert.rejects(fs.stat(filePath), { code: 'ENOENT' });
  assert.ok((await fs.readdir(path.join(process.env.UPLOADS_DIR, '.trash'))).length);
});
