import { afterEach, describe, expect, it, vi } from 'vitest';
import ApiService from './apiService';
afterEach(() => vi.unstubAllGlobals());
describe('cookie session API', () => {
  it('uses cookies and the CSRF header for all role workflows', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    await ApiService.getEmpresa();
    await ApiService.getReviewerCompanies();
    await ApiService.reviewCompany('company-id', 'aprobada', 'ok');
    await ApiService.getEmployeePortal();
    await ApiService.completeEmployeeProfile({ nombre: 'Persona' });
    await ApiService.createEmployeePersonalMeeting({ titulo: 'Revision' });
    await ApiService.logout('employee');
    for (const [, options] of fetch.mock.calls) {
      expect(options.credentials).toBe('include');
      expect(options.headers['X-Quorum-Request']).toBe('1');
      expect(Object.keys(options.headers).map(key => key.toLowerCase())).not.toContain('authorization');
    }
    expect(JSON.parse(fetch.mock.calls[4][1].body)).toEqual({ nombre: 'Persona' });
    expect(JSON.parse(fetch.mock.calls[6][1].body)).toEqual({ type: 'employee' });
  });
  it('uploads employee spreadsheets with cookie session and correct resource ids', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    const file = new File(['dummy'], 'indicadores.xlsx');
    await ApiService.uploadEmployeeMeetingSpreadsheet('meeting-id', file);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toContain('/employee/meetings/meeting-id/spreadsheets');
    expect(options.credentials).toBe('include');
    expect(options.body.get('archivo')).toBe(file);
  });
  it('uploads multiple employee spreadsheets in one request', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    const files = [new File(['one'], 'enero.xlsx'), new File(['two'], 'febrero.xlsx')];
    await ApiService.uploadEmployeeMeetingSpreadsheet('meeting-id', files);
    expect(fetch.mock.calls[0][1].body.getAll('archivo')).toEqual(files);
  });
  it('uploads invitee meeting images as multipart with the employee session', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    const images = [new File(['one'], 'evidence.png', { type: 'image/png' })];
    await ApiService.uploadEmployeeMeetingImages('meeting-id', images);
    expect(fetch.mock.calls[0][0]).toContain('/employee/meetings/meeting-id/images');
    expect(fetch.mock.calls[0][1].credentials).toBe('include');
    expect(fetch.mock.calls[0][1].body.getAll('imagenes')).toEqual(images);
  });
  it('sends meeting images as multipart without overriding the browser boundary', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    const image = new File(['image'], 'agenda.png', { type: 'image/png' });
    await ApiService.createReunion({ titulo: 'Revisión' }, [image]);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toContain('/reuniones/con-imagenes');
    expect(options.body.get('meetingData')).toBe(JSON.stringify({ titulo: 'Revisión' }));
    expect(options.body.getAll('imagenes')).toEqual([image]);
    expect(Object.keys(options.headers).map(key => key.toLowerCase())).not.toContain('content-type');
  });
  it('updates a meeting with added invitation images as multipart', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    const image = new File(['image'], 'additional.png', { type: 'image/png' });
    const data = { titulo: 'Revisión', departamentos: ['Ventas'], empleadosInvitados: ['employee-id'] };
    await ApiService.updateReunion('meeting-id', data, [image]);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toContain('/reuniones/meeting-id/con-imagenes');
    expect(options.method).toBe('PUT');
    expect(options.body.get('meetingData')).toBe(JSON.stringify(data));
    expect(options.body.getAll('imagenes')).toEqual([image]);
  });
  it('updates the date anchoring an active weekly meeting series', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    await ApiService.rescheduleWeeklyReunion('meeting-id', '2027-01-03');
    expect(fetch.mock.calls[0][0]).toContain('/reuniones/meeting-id/repeticion/fecha');
    expect(fetch.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ fecha: '2027-01-03' });
  });
  it('saves meeting attendance through the authenticated meeting API', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    const asistencia = [{
      personaId: 'colaborador:employee-id',
      nombre: 'Persona',
      area: 'Ventas',
      tipo: 'colaborador',
      estatus: 'presente',
      horaLlegada: '09:05'
    }];
    await ApiService.updateMeetingAttendance('meeting-id', asistencia);
    expect(fetch.mock.calls[0][0]).toContain('/reuniones/meeting-id/asistencia');
    expect(fetch.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ asistencia });
    expect(fetch.mock.calls[0][1].credentials).toBe('include');
  });
  it('uses the role-scoped agreement ledger endpoints for organizer and director actions', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    const agreement = {
      reunionId: 'meeting-id',
      acuerdoId: 'agreement-id',
      seguimientoId: 'follow-up-id'
    };
    await ApiService.getCompanyAgreementLedger();
    await ApiService.updateCompanyAgreementStatus(agreement, 'en-proceso');
    await ApiService.getEmployeeAgreementLedger();
    await ApiService.updateEmployeeAgreementStatus(agreement, 'completado');
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      expect.stringContaining('/reuniones/acuerdos'),
      expect.stringContaining('/reuniones/meeting-id/seguimientos/follow-up-id/acuerdos/agreement-id'),
      expect.stringContaining('/employee/agreements'),
      expect.stringContaining('/employee/agreements/meeting-id/agreement-id')
    ]);
    expect(JSON.parse(fetch.mock.calls[3][1].body)).toEqual({
      estado: 'completado',
      seguimientoId: 'follow-up-id'
    });
  });
  it('resends a meeting invitation through the authenticated API', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    await ApiService.resendMeetingInvitation('meeting-id');
    expect(fetch.mock.calls[0][0]).toContain('/reuniones/meeting-id/reenviar');
    expect(fetch.mock.calls[0][1].method).toBe('POST');
    expect(fetch.mock.calls[0][1].credentials).toBe('include');
  });
  it('preserves the server reference when collaborator registration fails', async () => {
    const fetch = vi.fn(async () => ({
      ok: false,
      status: 500,
      headers: { get: name => name === 'content-type' ? 'application/json' : null },
      json: async () => ({ message: 'No se pudo crear la cuenta de colaborador.', requestId: 'request-123' })
    }));
    vi.stubGlobal('fetch', fetch);
    await expect(ApiService.registerEmployeeAccount({ email: 'person@example.com' }))
      .rejects.toMatchObject({
        requestId: 'request-123',
        message: expect.stringContaining('Referencia: request-123.')
      });
  });
  it('does not describe explicit credential errors as expired sessions', async () => {
    const fetch = vi.fn(async () => ({
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      json: async () => ({ message: 'La contraseña no coincide con la cuenta de colaborador existente.' })
    }));
    vi.stubGlobal('fetch', fetch);
    await expect(ApiService.registerEmployeeAccount({ email: 'person@example.com' }))
      .rejects.toMatchObject({
        message: 'La contraseña no coincide con la cuenta de colaborador existente.'
      });
  });
  it('sends the selected company when logging in with a shared employee identity', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    await ApiService.employeeAccountLogin('person@example.com', 'password123', 'company-id');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      email: 'person@example.com',
      password: 'password123',
      empresaId: 'company-id'
    });
  });
  it('selects a signed-in role and submits verified account-link credentials', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    await ApiService.selectLoginAccount('person@example.com', 'signed-token', 'company', 'membership-id');
    await ApiService.unifyAccounts({
      action: 'unify',
      email: 'person@example.com',
      organizerPassword: 'organizer-old',
      employeePassword: 'employee-old',
      newPassword: 'new-password',
      confirmPassword: 'new-password'
    });
    expect(fetch.mock.calls[0][0]).toContain('/login/select');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      email: 'person@example.com',
      selectionToken: 'signed-token',
      role: 'company',
      membershipId: 'membership-id'
    });
    expect(fetch.mock.calls[1][0]).toContain('/account/unify');
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
      email: 'person@example.com',
      organizerPassword: 'organizer-old',
      employeePassword: 'employee-old',
      newPassword: 'new-password',
      confirmPassword: 'new-password'
    });
  });
  it('switches an authenticated employee session to an authorized company', async () => {
    const fetch = vi.fn(async () => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => ({ success: true }) }));
    vi.stubGlobal('fetch', fetch);
    await ApiService.switchEmployeeCompany('company-id');
    expect(fetch.mock.calls[0][0]).toContain('/employee/session/company');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ empresaId: 'company-id' });
    expect(fetch.mock.calls[0][1].credentials).toBe('include');
  });
});
