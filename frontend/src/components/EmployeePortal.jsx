import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Container, Form, Modal, Spinner } from 'react-bootstrap';
import { ArrowUpRight, BriefcaseBusiness, Building2, CalendarDays, ClipboardList, Clock3, FileSpreadsheet, FileText, MapPin, Moon, Pencil, Plus, Settings2, Sun, Target, Trash2, UserRound, Users, X } from 'lucide-react';
import ApiService from '../services/apiService';
import AgreementLedger from './AgreementLedger';
import RisingLines from './RisingLines';
import PrivacyNotice from './PrivacyNotice';
import ProductivityGraph from './ProductivityGraph';
import CompanyOrganizationChart from './CompanyOrganizationChart';
import { sortMeetingsByProximity } from '../utils/meetingDate';

const API_URL = import.meta.env.VITE_API_URL || import.meta.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const SERVER_URL = API_URL.replace(/\/api\/?$/, '').replace(/\/+$/, '');
const MAX_EMPLOYEE_MEETING_IMAGES = 4;
const getTodayLocalDate = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};
const formatProgressTimestamp = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Fecha no disponible'
    : date.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
};
const getInitials = value => String(value || 'Q')
  .trim()
  .split(/\s+/)
  .slice(0, 2)
  .map(part => part[0]?.toLocaleUpperCase('es') || '')
  .join('');
const normalize = value => String(value || '')
  .trim()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('es');

const parseCompanyTextExport = text => {
  const lines = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  if (normalize(lines[0]) !== 'informacion institucional y analisis foda') {
    throw new Error('El archivo no parece ser una exportación institucional de Quorum.');
  }

  const sections = {
    mision: [],
    vision: [],
    valores: [],
    estrategias: [],
    metas: [],
    fortalezas: [],
    oportunidades: [],
    debilidades: [],
    amenazas: []
  };
  const headings = new Map([
    ['mision', 'mision'],
    ['vision', 'vision'],
    ['valores', 'valores'],
    ['estrategias', 'estrategias'],
    ['metas', 'metas'],
    ['fortalezas', 'fortalezas'],
    ['oportunidades', 'oportunidades'],
    ['debilidades', 'debilidades'],
    ['amenazas', 'amenazas'],
    ['indicadores institucionales', null],
    ['departamentos', null],
    ['directivos', null]
  ]);
  let activeSection = null;

  lines.slice(1).forEach(line => {
    const value = line.trim();
    const heading = headings.get(normalize(value.replace(/:$/, '')));
    if (heading !== undefined) {
      activeSection = heading;
      return;
    }
    if (!value) {
      activeSection = null;
      return;
    }
    if (!activeSection) return;

    if (activeSection === 'mision' || activeSection === 'vision') {
      if (normalize(value) !== 'sin datos registrados') sections[activeSection].push(value);
      return;
    }
    if (!value.startsWith('-')) return;
    const item = value.replace(/^-\s*/, '').trim();
    if (item && normalize(item) !== 'sin datos registrados') sections[activeSection].push(item);
  });

  return {
    misionPersonal: sections.mision.join('\n').trim(),
    visionPersonal: sections.vision.join('\n').trim(),
    valoresPersonales: sections.valores,
    estrategiasPersonales: sections.estrategias,
    metasPersonales: sections.metas,
    fodaPersonal: {
      fortalezas: sections.fortalezas,
      oportunidades: sections.oportunidades,
      debilidades: sections.debilidades,
      amenazas: sections.amenazas
    }
  };
};

const documentUrl = document => {
  if (!document?.url) return '#';
  return document.url.startsWith('http')
    ? document.url
    : encodeURI(`${SERVER_URL}${document.url.startsWith('/') ? document.url : `/${document.url}`}`);
};

const EmployeeSpreadsheetInsights = ({ meetingId, document }) => {
  const [insights, setInsights] = useState(null);
  const [error, setError] = useState('');
  const [loadingInsights, setLoadingInsights] = useState(true);

  useEffect(() => {
    let cancelled = false;
    ApiService.getEmployeeMeetingSpreadsheetInsights(meetingId, document._id)
      .then(response => {
        if (!cancelled) setInsights(response.data);
      })
      .catch(requestError => {
        if (!cancelled) setError(requestError.message || 'No se pudieron cargar los indicadores.');
      })
      .finally(() => {
        if (!cancelled) setLoadingInsights(false);
      });
    return () => { cancelled = true; };
  }, [meetingId, document._id]);

  return (
    <div className="employee-spreadsheet-insights">
      <div className="employee-spreadsheet-insights-heading">
        <div>
          <span className="employee-profile-caption">INDICADORES DEL DOCUMENTO</span>
          <h4>{insights?.summary?.unitName || document.area || 'Indicadores del área'}</h4>
        </div>
        <FileSpreadsheet size={18} aria-hidden="true" />
      </div>
      {loadingInsights ? (
        <div className="small text-muted"><Spinner size="sm" className="me-2" />Leyendo indicadores del Excel...</div>
      ) : error ? (
        <div className="small text-muted">{error}</div>
      ) : insights && (
        insights.metrics?.length
        || [insights.summary?.progress, insights.summary?.target, insights.summary?.achieved, insights.summary?.clients]
          .some(value => value !== null && value !== undefined)
      ) ? (
        <>
          {insights.period && <div className="small text-muted mb-2">Periodo: {insights.period}</div>}
          {insights.summary && (
            <div className="employee-spreadsheet-summary">
              {insights.summary.progress !== null && (
                <div className="employee-spreadsheet-summary-result">
                  <span>Resultado general</span>
                  <strong>{insights.summary.progress}%</strong>
                  <div className="progress" role="progressbar" aria-label={`Resultado general ${insights.summary.progress}%`} aria-valuenow={insights.summary.progress} aria-valuemin="0" aria-valuemax="100">
                    <div className="progress-bar" style={{ width: `${Math.min(100, Math.max(0, insights.summary.progress))}%` }} />
                  </div>
                  {insights.summary.status && <Badge bg={insights.summary.status === 'Eficiente' ? 'success' : insights.summary.status === 'Deficiente' ? 'danger' : 'warning'}>{insights.summary.status}</Badge>}
                </div>
              )}
              {insights.summary.clients !== null && (
                <div><span>Clientes del área</span><strong>{insights.summary.clients}</strong></div>
              )}
              {insights.summary.target !== null && (
                <div><span>Meta del periodo</span><strong>{insights.summary.target}</strong></div>
              )}
              {insights.summary.achieved !== null && (
                <div><span>Logrado</span><strong>{insights.summary.achieved}</strong></div>
              )}
            </div>
          )}
          <div className="employee-spreadsheet-metrics">
            {insights.metrics.map(item => (
              <div className="employee-spreadsheet-metric" key={item.name}>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <strong>{item.name}</strong>
                  <span>{item.progress === null ? 'S/D' : `${item.progress}%`}</span>
                </div>
                {item.progress !== null && (
                  <div className="progress mt-2" role="progressbar" aria-label={`${item.name}: ${item.progress}%`} aria-valuenow={item.progress} aria-valuemin="0" aria-valuemax="100">
                    <div className="progress-bar" style={{ width: `${Math.min(100, Math.max(0, item.progress))}%` }} />
                  </div>
                )}
                {(item.target !== null || item.achieved !== null) && (
                  <div className="small text-muted mt-1">
                    {item.achieved !== null && `Logrado: ${item.achieved}`}
                    {item.achieved !== null && item.target !== null && ' · '}
                    {item.target !== null && `Meta: ${item.target}`}
                  </div>
                )}
              </div>
            ))}
          </div>
          {insights.note && <p className="employee-spreadsheet-insights-note">{insights.note}</p>}
        </>
      ) : (
        <div className="small text-muted">No se encontró una hoja de resumen reconocida en este archivo.</div>
      )}
    </div>
  );
};

const EmployeePortal = ({ companyId }) => {
  const [employeeTheme, setEmployeeTheme] = useState(() => (
    localStorage.getItem('quorumEmployeeTheme') === 'dark' ? 'dark' : 'light'
  ));
  const [largeText, setLargeText] = useState(() => localStorage.getItem('quorumEmployeeLargeText') === 'true');
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('quorumEmployeeReduceMotion') === 'true');
  const [activeEmployeeSection, setActiveEmployeeSection] = useState('plan');
  const [employeeAgreementLedger, setEmployeeAgreementLedger] = useState([]);
  const [employeeAgreementLedgerLoading, setEmployeeAgreementLedgerLoading] = useState(false);
  const [employeeAgreementLedgerError, setEmployeeAgreementLedgerError] = useState('');
  const [companyMeetingDate, setCompanyMeetingDate] = useState('');
  const [expandedCompanyMeetingIds, setExpandedCompanyMeetingIds] = useState(() => new Set());
  const [showEmployeeSettings, setShowEmployeeSettings] = useState(false);
  const [showPersonalStrategyForm, setShowPersonalStrategyForm] = useState(false);
  const [savingPersonalStrategy, setSavingPersonalStrategy] = useState(false);
  const [personalStrategyError, setPersonalStrategyError] = useState('');
  const [importingCompanyText, setImportingCompanyText] = useState(false);
  const [companyImportMessage, setCompanyImportMessage] = useState('');
  const companyImportInputRef = useRef(null);
  const [personalStrategyDraft, setPersonalStrategyDraft] = useState({
    misionPersonal: '',
    visionPersonal: '',
    valoresPersonales: '',
    estrategiasPersonales: '',
    metasPersonales: '',
    fortalezas: '',
    debilidades: '',
    oportunidades: '',
    amenazas: '',
    trabajadoresACargo: 0
  });
  const [accessMode, setAccessMode] = useState(companyId ? 'login' : 'register');
  const [account, setAccount] = useState({ companyCode: '', nombre: '', email: '', password: '' });
  const [loginCompanies, setLoginCompanies] = useState([]);
  const [selectedLoginCompanyId, setSelectedLoginCompanyId] = useState('');
  const [selectionToken, setSelectionToken] = useState('');
  const [linkingAccounts, setLinkingAccounts] = useState(false);
  const [accountLinkForm, setAccountLinkForm] = useState({
    organizerPassword: '', employeePassword: '', newPassword: '', confirmPassword: ''
  });
  const [loginNotice, setLoginNotice] = useState('');
  const [registrationArea, setRegistrationArea] = useState('');
  const [registrationSubarea, setRegistrationSubarea] = useState('');
  const [profileForm, setProfileForm] = useState({
    nombre: '', rol: '', area: '', subarea: '', dirigeSubareas: false, subareas: '',
    esJefeDepartamento: false, esJefeEmpresa: false, jefatura: '',
    telefono: '', trabajadoresACargo: 0
  });
  const [registrationDepartments, setRegistrationDepartments] = useState([]);
  const [registrationCompany, setRegistrationCompany] = useState(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [companyLookupError, setCompanyLookupError] = useState('');
  const [teamEmployeeDraft, setTeamEmployeeDraft] = useState({ nombre: '', email: '', area: '', subarea: '' });
  const [teamEmployeeError, setTeamEmployeeError] = useState('');
  const [teamEmployeeMessage, setTeamEmployeeMessage] = useState('');
  const [savingTeamEmployee, setSavingTeamEmployee] = useState(false);
  const [teamAreaFilter, setTeamAreaFilter] = useState('');
  const [managedSubareaDraft, setManagedSubareaDraft] = useState({ area: '', subarea: '' });
  const [managedSubareaError, setManagedSubareaError] = useState('');
  const [managedSubareaMessage, setManagedSubareaMessage] = useState('');
  const [savingManagedSubarea, setSavingManagedSubarea] = useState(false);
  const [areaObjectiveDraft, setAreaObjectiveDraft] = useState({
    id: '', nombre: '', descripcion: '', prioridad: 'media', progreso: 0, tasks: '', areasInvolucradas: []
  });
  const [areaObjectiveError, setAreaObjectiveError] = useState('');
  const [areaObjectiveMessage, setAreaObjectiveMessage] = useState('');
  const [savingAreaObjective, setSavingAreaObjective] = useState(false);
  const [showAreaObjectiveForm, setShowAreaObjectiveForm] = useState(false);
  const [lookingUpCompany, setLookingUpCompany] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [portal, setPortal] = useState(null);
  const [uploadingSpreadsheetMeetingId, setUploadingSpreadsheetMeetingId] = useState('');
  const [pendingSpreadsheetFiles, setPendingSpreadsheetFiles] = useState({});
  const [uploadingMeetingImagesId, setUploadingMeetingImagesId] = useState('');
  const [pendingMeetingImages, setPendingMeetingImages] = useState({});
  const [deletingSpreadsheetDocumentId, setDeletingSpreadsheetDocumentId] = useState('');
  const [spreadsheetUploadErrors, setSpreadsheetUploadErrors] = useState({});
  const [meetingImageErrors, setMeetingImageErrors] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPersonalMeetingForm, setShowPersonalMeetingForm] = useState(false);
  const [savingPersonalMeeting, setSavingPersonalMeeting] = useState(false);
  const [personalMeetingError, setPersonalMeetingError] = useState('');
  const [personalMeetingDraft, setPersonalMeetingDraft] = useState({
    id: '',
    titulo: '',
    fecha: getTodayLocalDate(),
    hora: '09:00',
    lugar: '',
    notas: ''
  });
  const [showPersonalObjectiveForm, setShowPersonalObjectiveForm] = useState(false);
  const [savingPersonalObjective, setSavingPersonalObjective] = useState(false);
  const [personalObjectiveError, setPersonalObjectiveError] = useState('');
  const [personalObjectiveDraft, setPersonalObjectiveDraft] = useState({
    id: '',
    nombre: '',
    descripcion: '',
    prioridad: 'media',
    progreso: 0,
    notaAvance: '',
    tasks: ''
  });

  useEffect(() => {
    document.body.classList.toggle('dark-theme', employeeTheme === 'dark');
    document.body.classList.toggle('light-theme', employeeTheme === 'light');
    document.body.classList.toggle('employee-portal-theme-light', employeeTheme === 'light');
    document.body.classList.toggle('employee-portal-theme-dark', employeeTheme === 'dark');
    localStorage.setItem('quorumEmployeeTheme', employeeTheme);
    return () => document.body.classList.remove(
      'dark-theme',
      'light-theme',
      'employee-portal-theme-light',
      'employee-portal-theme-dark'
    );
  }, [employeeTheme]);

  useEffect(() => {
    localStorage.setItem('quorumEmployeeLargeText', String(largeText));
    localStorage.setItem('quorumEmployeeReduceMotion', String(reduceMotion));
  }, [largeText, reduceMotion]);

  const loadPortal = useCallback(async () => {
    const response = await ApiService.getEmployeePortal();
    setPortal(response.data);
  }, []);

  const uploadMeetingSpreadsheet = async (meeting, files) => {
    if (!authenticated || !files?.length) return;
    const allowedExtensions = ['pdf', 'doc', 'docx', 'xlsx', 'xls', 'xlsb'];
    const invalidFile = files.find(file => !allowedExtensions.includes(file.name.toLowerCase().split('.').pop()));
    if (invalidFile) {
      setSpreadsheetUploadErrors(current => ({
        ...current,
        [meeting.id || meeting._id]: `"${invalidFile.name}" no tiene un formato permitido. Usa PDF, Word o Excel.`
      }));
      return;
    }
    const oversizedFile = files.find(file => file.size > 15 * 1024 * 1024);
    if (oversizedFile) {
      setSpreadsheetUploadErrors(current => ({
        ...current,
        [meeting.id || meeting._id]: `"${oversizedFile.name}" supera el límite de 15 MB.`
      }));
      return;
    }

    const meetingId = String(meeting.id || meeting._id);
    setUploadingSpreadsheetMeetingId(meetingId);
    setSpreadsheetUploadErrors(current => ({ ...current, [meetingId]: '' }));
    try {
      await ApiService.uploadEmployeeMeetingSpreadsheet(meetingId, files);
      setPendingSpreadsheetFiles(current => {
        const next = { ...current };
        delete next[meetingId];
        return next;
      });
      await loadPortal();
    } catch (uploadError) {
      setSpreadsheetUploadErrors(current => ({
        ...current,
        [meetingId]: uploadError.message || 'No se pudo subir el documento. Inténtalo de nuevo.'
      }));
    } finally {
      setUploadingSpreadsheetMeetingId('');
    }
  };

  const uploadMeetingImages = async (meeting, images) => {
    if (!authenticated || !images?.length) return;
    const meetingId = String(meeting.id || meeting._id);
    const existingCount = (meeting.imagenesParticipantes || []).length;
    if (existingCount + images.length > MAX_EMPLOYEE_MEETING_IMAGES) {
      setMeetingImageErrors(current => ({
        ...current,
        [meetingId]: `Puedes subir hasta ${MAX_EMPLOYEE_MEETING_IMAGES} imágenes a esta reunión.`
      }));
      return;
    }
    const invalidFile = images.find(file => {
      const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
      return !['.jpg', '.jpeg', '.png', '.webp'].includes(extension)
        || file.size > 2 * 1024 * 1024
        || (file.type && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type));
    });
    if (invalidFile) {
      setMeetingImageErrors(current => ({
        ...current,
        [meetingId]: `"${invalidFile.name}" no es válida. Usa JPG, PNG o WebP de hasta 2 MB.`
      }));
      return;
    }

    setUploadingMeetingImagesId(meetingId);
    setMeetingImageErrors(current => ({ ...current, [meetingId]: '' }));
    try {
      await ApiService.uploadEmployeeMeetingImages(meetingId, images);
      setPendingMeetingImages(current => {
        const next = { ...current };
        delete next[meetingId];
        return next;
      });
      await loadPortal();
    } catch (uploadError) {
      setMeetingImageErrors(current => ({
        ...current,
        [meetingId]: uploadError.message || 'No se pudieron subir las imágenes. Inténtalo de nuevo.'
      }));
    } finally {
      setUploadingMeetingImagesId('');
    }
  };

  const deleteMeetingSpreadsheet = async (meeting, document) => {
    const meetingId = String(meeting._id || meeting.id);
    const documentId = String(document._id || '');
    if (!authenticated || !documentId
      || !window.confirm(`¿Eliminar "${document.nombreArchivo || 'este documento'}" de la reunión?`)) return;
    setDeletingSpreadsheetDocumentId(documentId);
    setSpreadsheetUploadErrors(current => ({ ...current, [meetingId]: '' }));
    try {
      await ApiService.deleteEmployeeMeetingSpreadsheet(meetingId, documentId);
      await loadPortal();
    } catch (deleteError) {
      setSpreadsheetUploadErrors(current => ({
        ...current,
        [meetingId]: deleteError.message || 'No se pudo eliminar el documento.'
      }));
    } finally {
      setDeletingSpreadsheetDocumentId('');
    }
  };

  useEffect(() => {
    setLoading(true);
    setPortal(null);
    setAuthenticated(false);
    ApiService.getEmployeeSession()
      .then(async response => {
        const selectedCompany = companyId && String(response.empresaId) !== String(companyId)
          ? await ApiService.switchEmployeeCompany(companyId)
          : response;
        const rememberedCompanyId = String(selectedCompany.empresaId);
        sessionStorage.setItem('quorumEmployeeCompanyId', rememberedCompanyId);
        setAuthenticated(true);
        setError('');
        return loadPortal();
      })
      .catch(loadError => {
        if (loadError.status !== 401) {
          setError(loadError.message || 'No se pudo cargar tu espacio. Inténtalo de nuevo.');
        }
      })
      .finally(() => setLoading(false));
  }, [companyId, loadPortal]);

  useEffect(() => {
    if (!portal?.profile) return;
    setProfileForm({
      nombre: portal.profile.nombre || '',
      rol: portal.profile.rol || '',
      area: portal.profile.area || '',
      subarea: portal.profile.subarea || '',
      dirigeSubareas: Boolean(portal.profile.dirigeSubareas),
      subareas: (portal.profile.subareas || []).join('\n'),
      esJefeDepartamento: Boolean(portal.profile.esJefeDepartamento),
      esJefeEmpresa: Boolean(portal.profile.esJefeEmpresa),
      jefatura: portal.profile.jefaturaConfirmada
        ? (portal.profile.esJefeEmpresa
          ? 'empresa'
          : portal.profile.esJefeDepartamento ? 'departamento' : 'ninguna')
        : '',
      telefono: portal.profile.telefono || '',
      trabajadoresACargo: portal.profile.trabajadoresACargo || 0
    });
  }, [portal?.profile]);

  const employeeDepartments = portal?.empresa?.departamentos || registrationDepartments;
  const employeeSubareas = portal?.empresa?.subareasPorDepartamento
    || registrationCompany?.subareasPorDepartamento
    || {};
  const subareasForArea = area => {
    const matchingArea = Object.keys(employeeSubareas).find(
      name => name.trim().toLowerCase() === String(area || '').trim().toLowerCase()
    );
    const choices = matchingArea ? employeeSubareas[matchingArea] : [];
    const currentSubarea = portal?.profile?.subarea;
    const currentArea = portal?.profile?.area;
    if (!choices.length && currentSubarea
      && String(currentArea || '').trim().toLowerCase() === String(area || '').trim().toLowerCase()
      && !choices.some(subarea => String(subarea).trim().toLowerCase() === currentSubarea.trim().toLowerCase())) {
      return [...choices, currentSubarea];
    }
    return choices;
  };
  const subareasForRegistrationArea = (() => {
    const matchingArea = Object.keys(registrationCompany?.subareasPorDepartamento || {}).find(
      name => normalize(name) === normalize(registrationArea)
    );
    return matchingArea ? registrationCompany.subareasPorDepartamento[matchingArea] || [] : [];
  })();
  const employeeProfilePayload = form => ({
    ...form,
    esJefeDepartamento: form.jefatura === 'departamento',
    esJefeEmpresa: form.jefatura === 'empresa',
    subareas: form.subareas.split('\n').map(item => item.trim()).filter(Boolean)
  });

  const lookupCompany = async () => {
    setCompanyLookupError('');
    setRegistrationCompany(null);
    setRegistrationDepartments([]);
    setRegistrationArea('');
    setRegistrationSubarea('');
    setLookingUpCompany(true);
    try {
      const response = await ApiService.getEmployeeCompanyByCode(account.companyCode);
      setRegistrationCompany(response.data);
      setRegistrationDepartments(response.data.departamentos || []);
    } catch (lookupError) {
      setCompanyLookupError(lookupError.message || 'No se pudo encontrar la empresa.');
    } finally {
      setLookingUpCompany(false);
    }
  };

  const submitAccount = async event => {
    event.preventDefault();
    setError('');
    if (accessMode === 'register' && (!registrationCompany || !registrationArea)) {
      setError('Busca la empresa y selecciona el departamento en el que trabajas.');
      return;
    }
    if (accessMode === 'register'
      && subareasForRegistrationArea.length
      && !registrationSubarea) {
      setError('Selecciona el área derivada en la que estás asignado.');
      return;
    }
    if (accessMode === 'login' && loginCompanies.length && !selectedLoginCompanyId) {
      setError('Selecciona el perfil y la empresa a los que quieres ingresar.');
      return;
    }
    setLoading(true);
    try {
      let response;
      if (accessMode === 'register') {
        response = await ApiService.registerEmployeeAccount({
          ...account,
          area: registrationArea,
          subarea: registrationSubarea
        });
      } else if (linkingAccounts) {
        await ApiService.unifyAccounts({
          email: account.email,
          ...accountLinkForm
        });
        const password = accountLinkForm.newPassword;
        setAccount(current => ({ ...current, password }));
        setLinkingAccounts(false);
        setAccountLinkForm({ organizerPassword: '', employeePassword: '', newPassword: '', confirmPassword: '' });
        response = await ApiService.employeeAccountLogin(account.email, password, companyId);
      } else if (loginCompanies.length) {
        const selected = loginCompanies.find(option =>
          `${option.role}:${option.id}` === selectedLoginCompanyId
        );
        if (!selected || !selectionToken) {
          setError('La selección venció. Inicia sesión nuevamente.');
          return;
        }
        response = await ApiService.selectLoginAccount(
          account.email,
          selectionToken,
          selected.role,
          selected.id
        );
      } else {
        response = await ApiService.employeeAccountLogin(
          account.email,
          account.password,
          companyId
        );
      }
      if (response.requiresAccountLinking) {
        setLinkingAccounts(true);
        setLoginNotice('Verifica ambos accesos anteriores para establecer una contraseña única.');
        return;
      }
      if (response.requiresSelection) {
        const options = response.options || [];
        const preferred = options.find(option =>
          option.role === 'employee' && String(option.empresaId) === String(companyId || '')
        );
        setLoginCompanies(options);
        setSelectionToken(response.selectionToken || '');
        setSelectedLoginCompanyId(preferred ? `${preferred.role}:${preferred.id}` : '');
        setLoginNotice('Elige el perfil y la empresa a los que quieres ingresar.');
        return;
      }
      setLoginCompanies([]);
      setSelectionToken('');
      setSelectedLoginCompanyId('');
      setAccount(current => ({ ...current, password: '' }));
      setLoginNotice('');
      if (response.role === 'company') {
        window.location.assign('/');
        return;
      }
      sessionStorage.setItem('quorumEmployeeCompanyId', response.empresaId);
      setAuthenticated(true);
      if (accessMode === 'register') {
        setRegistrationDepartments(response.departamentos || []);
      }
      if (String(response.empresaId) !== String(companyId || '')) {
        window.location.assign(`/colaboradores/${response.empresaId}`);
        return;
      }
      await loadPortal();
    } catch (requestError) {
      const requestReference = requestError.requestId && !requestError.message.includes(`Referencia: ${requestError.requestId}`)
        ? ` Referencia: ${requestError.requestId}.`
        : '';
      setError(`${requestError.message || 'No se pudo procesar la cuenta de colaborador.'}${requestReference}`);
      if (requestError.code === 'EMPLOYEE_ACCOUNT_EXISTS') setAccessMode('login');
    } finally {
      setLoading(false);
    }
  };

  const saveEmployeeProfile = async event => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await ApiService.completeEmployeeProfile({
        ...employeeProfilePayload(profileForm)
      });
      await loadPortal();
      setEditingProfile(false);
    } catch (requestError) {
      setError(requestError.message || 'No se pudieron guardar los datos faltantes.');
    } finally {
      setLoading(false);
    }
  };

  const addEmployeeToTeam = async event => {
    event.preventDefault();
    setTeamEmployeeError('');
    setTeamEmployeeMessage('');
    setSavingTeamEmployee(true);
    try {
      const response = await ApiService.addEmployeeFromEmployeePortal(teamEmployeeDraft);
      setTeamEmployeeDraft({ nombre: '', email: '', area: '', subarea: '' });
      await loadPortal();
      setTeamEmployeeMessage(response.data.tieneCuenta
        ? 'La cuenta existente quedó vinculada al área y empresa seleccionadas.'
        : 'La persona quedó en el directorio. Comparte el código de invitación de la empresa para que cree su acceso.');
    } catch (requestError) {
      setTeamEmployeeError(requestError.message || 'No se pudo agregar al colaborador.');
    } finally {
      setSavingTeamEmployee(false);
    }
  };

  const addManagedSubarea = async event => {
    event.preventDefault();
    setManagedSubareaError('');
    setManagedSubareaMessage('');
    setSavingManagedSubarea(true);
    try {
      await ApiService.addEmployeeManagedSubarea(
        managedSubareaDraft.area,
        managedSubareaDraft.subarea
      );
      setManagedSubareaDraft(current => ({ ...current, subarea: '' }));
      await loadPortal();
      setManagedSubareaMessage('La subárea quedó registrada para tu área.');
    } catch (requestError) {
      setManagedSubareaError(requestError.message || 'No se pudo crear la subárea.');
    } finally {
      setSavingManagedSubarea(false);
    }
  };

  const openAreaObjectiveForm = objective => {
    setAreaObjectiveError('');
    setAreaObjectiveMessage('');
    setShowAreaObjectiveForm(true);
    setAreaObjectiveDraft(objective
      ? {
        id: objective._id || objective.id,
        nombre: objective.nombre || '',
        descripcion: objective.descripcion || '',
        prioridad: objective.prioridad || 'media',
        progreso: Number(objective.progreso) || 0,
        tasks: (objective.tasks || []).join('\n'),
        areasInvolucradas: [...(objective.areasInvolucradas || [])]
      }
      : {
        id: '', nombre: '', descripcion: '', prioridad: 'media', progreso: 0, tasks: '', areasInvolucradas: []
      });
  };

  const saveAreaObjective = async event => {
    event.preventDefault();
    setAreaObjectiveError('');
    setAreaObjectiveMessage('');
    setSavingAreaObjective(true);
    const progreso = Number(areaObjectiveDraft.progreso) || 0;
    const objective = {
      nombre: areaObjectiveDraft.nombre.trim(),
      descripcion: areaObjectiveDraft.descripcion.trim(),
      prioridad: areaObjectiveDraft.prioridad,
      progreso,
      status: progreso >= 100 ? 'completado' : progreso > 0 ? 'en-progreso' : 'pendiente',
      tasks: areaObjectiveDraft.tasks.split('\n').map(task => task.trim()).filter(Boolean),
      tipoArea: 'especifico',
      areasInvolucradas: areaObjectiveDraft.areasInvolucradas
    };
    try {
      if (areaObjectiveDraft.id) {
        await ApiService.updateEmployeeAreaObjective(areaObjectiveDraft.id, objective);
      } else {
        await ApiService.createEmployeeAreaObjective(objective);
      }
      await loadPortal();
      setAreaObjectiveDraft({
        id: '', nombre: '', descripcion: '', prioridad: 'media', progreso: 0, tasks: '', areasInvolucradas: []
      });
      setShowAreaObjectiveForm(false);
      setAreaObjectiveMessage(areaObjectiveDraft.id
        ? 'El indicador compartido se actualizó.'
        : 'El indicador compartido se creó.');
    } catch (requestError) {
      setAreaObjectiveError(requestError.message || 'No se pudo guardar el indicador del área.');
    } finally {
      setSavingAreaObjective(false);
    }
  };

  const deleteAreaObjective = async objective => {
    const objectiveId = String(objective._id || objective.id);
    if (!window.confirm(`¿Eliminar el indicador "${objective.nombre}" de tus áreas?`)) return;
    setAreaObjectiveError('');
    setAreaObjectiveMessage('');
    setSavingAreaObjective(true);
    try {
      await ApiService.deleteEmployeeAreaObjective(objectiveId);
      await loadPortal();
      setAreaObjectiveMessage('El indicador compartido se eliminó.');
    } catch (requestError) {
      setAreaObjectiveError(requestError.message || 'No se pudo eliminar el indicador del área.');
    } finally {
      setSavingAreaObjective(false);
    }
  };

  const leavePortal = async () => {
    try {
      await ApiService.logout('employee');
    } catch (logoutError) {
      setError(logoutError.message || 'No se pudo cerrar la sesión.');
      return;
    }
    sessionStorage.removeItem('quorumEmployeeCompanyId');
    setPortal(null);
    setAuthenticated(false);
  };

  const missingProfileFields = portal?.missingProfileFields || [];
  const assignmentPending = Boolean(portal?.profile && portal.profile.asignacionConfirmada === false);
  const profileNeedsCompletion = Boolean(portal?.profile && (!portal.profileComplete || missingProfileFields.length));
  const showProfileForm = !assignmentPending && (profileNeedsCompletion || editingProfile);
  const meetings = portal?.reuniones || [];
  const personalRecords = portal?.reunionesPersonales || [];
  const personalObjectives = portal?.indicadoresPersonales || [];
  const personalMeetings = meetings.filter(meeting => meeting.categoriaEmpleado === 'personal');
  const companyMeetings = meetings.filter(meeting => meeting.categoriaEmpleado !== 'personal');
  const filteredCompanyMeetings = companyMeetingDate
    ? companyMeetings.filter(meeting => String(meeting.fecha || '').slice(0, 10) === companyMeetingDate)
    : companyMeetings;
  const sortedFilteredCompanyMeetings = sortMeetingsByProximity(filteredCompanyMeetings);
  const sortedPersonalAgenda = sortMeetingsByProximity([
    ...personalRecords.map(meeting => ({ ...meeting, employeeAgendaType: 'record' })),
    ...personalMeetings.map(meeting => ({ ...meeting, employeeAgendaType: 'meeting' }))
  ]);
  const managedTeamAreas = [...new Set(portal?.profile?.esJefeEmpresa
    ? portal?.empresa?.departamentos || []
    : [portal?.profile?.area, ...(portal?.profile?.areasACargo || [])]
      .filter(Boolean))];
  const managedAreaObjectiveTargets = [...new Map(
    managedTeamAreas.flatMap(area => [area, ...subareasForArea(area)])
      .map(area => [normalize(area), area])
  ).values()];
  const teamMembers = portal?.indicadoresEquipo || [];
  const filteredTeamMembers = teamAreaFilter
    ? teamMembers.filter(employee => String(employee.area || '').toLowerCase() === teamAreaFilter.toLowerCase())
    : teamMembers;
  const canManageTeam = portal?.profile?.rol === 'directivo'
    && portal.profile.asignacionConfirmada !== false;

  useEffect(() => {
    if (!canManageTeam || !portal?.profileComplete) {
      setEmployeeAgreementLedger([]);
      setEmployeeAgreementLedgerLoading(false);
      setEmployeeAgreementLedgerError('');
      return undefined;
    }

    let cancelled = false;
    setEmployeeAgreementLedgerLoading(true);
    setEmployeeAgreementLedgerError('');
    ApiService.getEmployeeAgreementLedger()
      .then(response => {
        if (cancelled) return;
        if (!response.success) {
          throw new Error(response.message || 'No se pudo cargar la bitácora de acuerdos.');
        }
        setEmployeeAgreementLedger(response.data?.acuerdos || []);
      })
      .catch(error => {
        if (!cancelled) {
          setEmployeeAgreementLedgerError(error.message || 'No se pudo cargar la bitácora de acuerdos.');
        }
      })
      .finally(() => {
        if (!cancelled) setEmployeeAgreementLedgerLoading(false);
      });

    return () => { cancelled = true; };
  }, [canManageTeam, portal?.profileComplete, portal?.profile?._id, portal?.empresa?._id]);

  const updateEmployeeAgreementStatus = async (agreement, estado) => {
    setEmployeeAgreementLedgerError('');
    try {
      const response = await ApiService.updateEmployeeAgreementStatus(agreement, estado);
      if (!response.success || !response.data?.acuerdo) {
        throw new Error(response.message || 'No se pudo actualizar el acuerdo.');
      }
      const updatedAgreement = response.data.acuerdo;
      setEmployeeAgreementLedger(current => current.map(item =>
        item.reunionId === agreement.reunionId
          && item.seguimientoId === agreement.seguimientoId
          && item.acuerdoId === agreement.acuerdoId
          ? {
              ...item,
              estado: updatedAgreement.estado,
              historial: updatedAgreement.historial || [],
              actualizadoEn: updatedAgreement.updatedAt || item.actualizadoEn
            }
          : item
      ));
    } catch (error) {
      setEmployeeAgreementLedgerError(error.message || 'No se pudo actualizar el acuerdo.');
    }
  };

  const toggleCompanyMeeting = meetingId => {
    setExpandedCompanyMeetingIds(current => {
      const next = new Set(current);
      if (next.has(meetingId)) next.delete(meetingId);
      else next.add(meetingId);
      return next;
    });
  };

  const openPersonalMeetingForm = meeting => {
    setPersonalMeetingError('');
    setPersonalMeetingDraft(meeting
      ? {
        id: meeting._id || meeting.id,
        titulo: meeting.titulo || '',
        fecha: meeting.fecha || getTodayLocalDate(),
        hora: meeting.hora || '09:00',
        lugar: meeting.lugar || '',
        notas: meeting.notas || ''
      }
      : {
        id: '',
        titulo: '',
        fecha: getTodayLocalDate(),
        hora: '09:00',
        lugar: '',
        notas: ''
      });
    setShowPersonalMeetingForm(true);
  };

  const savePersonalMeeting = async event => {
    event.preventDefault();
    if (!authenticated) return;
    setSavingPersonalMeeting(true);
    setPersonalMeetingError('');
    const { id, ...meetingData } = personalMeetingDraft;
    try {
      if (id) {
        await ApiService.updateEmployeePersonalMeeting(id, meetingData);
      } else {
        await ApiService.createEmployeePersonalMeeting(meetingData);
      }
      await loadPortal();
      setShowPersonalMeetingForm(false);
    } catch (requestError) {
      setPersonalMeetingError(requestError.message || 'No se pudo guardar la reunión personal. Inténtalo de nuevo.');
    } finally {
      setSavingPersonalMeeting(false);
    }
  };

  const deletePersonalMeeting = async meeting => {
    const id = meeting._id || meeting.id;
    if (!authenticated || !id || !window.confirm(`¿Eliminar "${meeting.titulo}" de tu registro personal?`)) return;
    setSavingPersonalMeeting(true);
    setPersonalMeetingError('');
    try {
      await ApiService.deleteEmployeePersonalMeeting(id);
      await loadPortal();
    } catch (requestError) {
      setPersonalMeetingError(requestError.message || 'No se pudo eliminar la reunión personal. Inténtalo de nuevo.');
    } finally {
      setSavingPersonalMeeting(false);
    }
  };

  const openPersonalStrategyForm = () => {
    const profile = portal?.profile || {};
    const foda = profile.fodaPersonal || {};
    setPersonalStrategyError('');
    setPersonalStrategyDraft({
      misionPersonal: profile.misionPersonal || '',
      visionPersonal: profile.visionPersonal || '',
      valoresPersonales: (profile.valoresPersonales || []).join('\n'),
      estrategiasPersonales: (profile.estrategiasPersonales || []).join('\n'),
      metasPersonales: (profile.metasPersonales || []).join('\n'),
      fortalezas: (foda.fortalezas || []).join('\n'),
      debilidades: (foda.debilidades || []).join('\n'),
      oportunidades: (foda.oportunidades || []).join('\n'),
      amenazas: (foda.amenazas || []).join('\n'),
      trabajadoresACargo: Number(profile.trabajadoresACargo) || 0
    });
    setShowPersonalStrategyForm(true);
  };

  const savePersonalStrategy = async event => {
    event.preventDefault();
    if (!authenticated) return;
    setSavingPersonalStrategy(true);
    setPersonalStrategyError('');
    const listFromLines = value => value.split('\n').map(item => item.trim()).filter(Boolean);
    const strategy = {
      misionPersonal: personalStrategyDraft.misionPersonal.trim(),
      visionPersonal: personalStrategyDraft.visionPersonal.trim(),
      valoresPersonales: listFromLines(personalStrategyDraft.valoresPersonales),
      estrategiasPersonales: listFromLines(personalStrategyDraft.estrategiasPersonales),
      metasPersonales: listFromLines(personalStrategyDraft.metasPersonales),
      fodaPersonal: {
        fortalezas: listFromLines(personalStrategyDraft.fortalezas),
        debilidades: listFromLines(personalStrategyDraft.debilidades),
        oportunidades: listFromLines(personalStrategyDraft.oportunidades),
        amenazas: listFromLines(personalStrategyDraft.amenazas)
      }
    };

    if (portal.profile.esJefeDepartamento) {
      strategy.trabajadoresACargo = Number(personalStrategyDraft.trabajadoresACargo) || 0;
    }
    try {
      await ApiService.updateEmployeePersonalStrategy(strategy);
      await loadPortal();
      setShowPersonalStrategyForm(false);
    } catch (requestError) {
      setPersonalStrategyError(requestError.message || 'No se pudo guardar tu información personal. Inténtalo de nuevo.');
    } finally {
      setSavingPersonalStrategy(false);
    }
  };

  const importCompanyText = async event => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !authenticated) return;
    setCompanyImportMessage('');
    if (!file.name.toLocaleLowerCase('es').endsWith('.txt')) {
      setCompanyImportMessage('Selecciona el archivo de texto .txt exportado desde Quorum.');
      return;
    }

    setImportingCompanyText(true);
    try {
      const imported = parseCompanyTextExport(await file.text());
      const profile = portal?.profile || {};
      const strategy = {};
      const importedMission = imported.misionPersonal;
      const importedVision = imported.visionPersonal;

      if (!String(profile.misionPersonal || '').trim() && importedMission) {
        strategy.misionPersonal = importedMission;
      }
      if (!String(profile.visionPersonal || '').trim() && importedVision) {
        strategy.visionPersonal = importedVision;
      }

      const mergeLists = (current, additions) => {
        const merged = [...(Array.isArray(current) ? current : [])];
        const known = new Set(merged.map(normalize));
        additions.forEach(item => {
          if (!known.has(normalize(item))) {
            merged.push(item);
            known.add(normalize(item));
          }
        });
        return merged;
      };
      const listFields = [
        ['valoresPersonales', imported.valoresPersonales],
        ['estrategiasPersonales', imported.estrategiasPersonales],
        ['metasPersonales', imported.metasPersonales]
      ];
      listFields.forEach(([field, additions]) => {
        if (!additions.length) return;
        const existing = Array.isArray(profile[field]) ? profile[field] : [];
        const merged = mergeLists(existing, additions);
        if (merged.length > existing.length) strategy[field] = merged;
      });

      const currentFoda = profile.fodaPersonal || {};
      const fodaPersonal = {};
      let hasFodaChanges = false;
      ['fortalezas', 'oportunidades', 'debilidades', 'amenazas'].forEach(section => {
        const additions = imported.fodaPersonal[section];
        const existing = Array.isArray(currentFoda[section]) ? currentFoda[section] : [];
        fodaPersonal[section] = mergeLists(existing, additions);
        if (fodaPersonal[section].length > existing.length) hasFodaChanges = true;
      });
      if (hasFodaChanges) strategy.fodaPersonal = fodaPersonal;

      const personalLists = [
        ...listFields.map(([field]) => strategy[field]),
        ...(strategy.fodaPersonal ? Object.values(strategy.fodaPersonal) : [])
      ].filter(Boolean);
      if (personalLists.some(items => items.length > 30 || items.some(item => item.length > 200))) {
        throw new Error('El archivo tiene listas que superan los límites del plan personal (30 elementos de hasta 200 caracteres).');
      }
      if (strategy.misionPersonal?.length > 3000 || strategy.visionPersonal?.length > 3000) {
        throw new Error('La misión o visión del archivo supera el límite de 3000 caracteres.');
      }
      if (!Object.keys(strategy).length) {
        setCompanyImportMessage('No se encontraron datos nuevos para agregar. La información personal existente se conservó.');
        return;
      }

      await ApiService.updateEmployeePersonalStrategy(strategy);
      await loadPortal();
      setCompanyImportMessage('La información del archivo se agregó a tu plan personal sin reemplazar los datos que ya tenías.');
    } catch (importError) {
      setCompanyImportMessage(importError.message || 'No se pudo importar la información del archivo.');
    } finally {
      setImportingCompanyText(false);
    }
  };

  const openPersonalObjectiveForm = objective => {
    setPersonalObjectiveError('');
    setPersonalObjectiveDraft(objective
      ? {
        id: objective._id || objective.id,
        nombre: objective.nombre || '',
        descripcion: objective.descripcion || '',
        prioridad: objective.prioridad || 'media',
        progreso: Number(objective.progreso) || 0,
        notaAvance: '',
        tasks: (objective.tasks || []).join('\n')
      }
      : { id: '', nombre: '', descripcion: '', prioridad: 'media', progreso: 0, notaAvance: '', tasks: '' });
    setShowPersonalObjectiveForm(true);
  };

  const savePersonalObjective = async event => {
    event.preventDefault();
    if (!authenticated) return;
    setSavingPersonalObjective(true);
    setPersonalObjectiveError('');
    const { id, ...draft } = personalObjectiveDraft;
    const progreso = Math.min(100, Math.max(0, Number(draft.progreso) || 0));
    const objectiveData = {
      ...draft,
      progreso,
      notaAvance: draft.notaAvance.trim(),
      status: progreso >= 100 ? 'completado' : progreso > 0 ? 'en-progreso' : 'pendiente',
      tasks: draft.tasks.split('\n').map(task => task.trim()).filter(Boolean)
    };
    try {
      if (id) {
        await ApiService.updateEmployeePersonalObjective(id, objectiveData);
      } else {
        await ApiService.createEmployeePersonalObjective(objectiveData);
      }
      await loadPortal();
      setShowPersonalObjectiveForm(false);
    } catch (requestError) {
      setPersonalObjectiveError(requestError.message || 'No se pudo guardar el indicador. Inténtalo de nuevo.');
    } finally {
      setSavingPersonalObjective(false);
    }
  };

  const deletePersonalObjective = async objective => {
    const id = objective._id || objective.id;
    if (!authenticated || !id || !window.confirm(`¿Eliminar "${objective.nombre}" de tu plan personal?`)) return;
    setSavingPersonalObjective(true);
    setPersonalObjectiveError('');
    try {
      await ApiService.deleteEmployeePersonalObjective(id);
      await loadPortal();
    } catch (requestError) {
      setPersonalObjectiveError(requestError.message || 'No se pudo eliminar el indicador. Inténtalo de nuevo.');
    } finally {
      setSavingPersonalObjective(false);
    }
  };

  const renderPersonalRecord = meeting => (
    <Card key={meeting._id || meeting.id} className="employee-meeting-card employee-personal-record h-100">
      <Card.Body>
        <div className="employee-meeting-topline">
          <div className="employee-meeting-icon"><CalendarDays size={19} /></div>
          <div className="d-flex align-items-center gap-2">
            <Badge bg="secondary">Agregada por ti</Badge>
            <div className="d-flex gap-2">
              <Button
                variant="outline-secondary"
                size="sm"
                aria-label={`Editar ${meeting.titulo}`}
                title="Editar"
                onClick={() => openPersonalMeetingForm(meeting)}
                disabled={savingPersonalMeeting}
              >
                <Pencil size={15} />
              </Button>
              <Button
                variant="outline-danger"
                size="sm"
                aria-label={`Eliminar ${meeting.titulo}`}
                title="Eliminar"
                onClick={() => deletePersonalMeeting(meeting)}
                disabled={savingPersonalMeeting}
              >
                <Trash2 size={15} />
              </Button>
            </div>
          </div>
        </div>
        <h3 className="employee-meeting-title">{meeting.titulo}</h3>
        <div className="employee-meeting-details">
          <span><CalendarDays size={15} />{new Date(`${meeting.fecha}T00:00:00`).toLocaleDateString('es-MX', {
            weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'
          })}</span>
          <span><Clock3 size={15} />{meeting.hora}</span>
          {meeting.lugar && <span><MapPin size={15} />{meeting.lugar}</span>}
        </div>
        {meeting.notas && <p className="employee-meeting-objective">{meeting.notas}</p>}
      </Card.Body>
    </Card>
  );

  const renderMeeting = (meeting, collapsible = false) => {
    const meetingId = String(meeting._id || meeting.id);
    const isExpanded = !collapsible || expandedCompanyMeetingIds.has(meetingId);
    const employeeArea = String(portal?.profile?.area || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const meetingAreas = (meeting.departamentos || []).map(area =>
      String(area).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
    );
    const companyWide = Boolean(meeting.esParaTodos)
      || (!meetingAreas.length && !meeting.empleadosInvitados?.length && meeting.tipoReunion !== 'one-to-one');
    const canUploadSpreadsheet = Boolean(employeeArea)
      && meeting.categoriaEmpleado !== 'personal'
      && (companyWide || meetingAreas.includes(employeeArea));
    const canUploadMeetingImages = meeting.categoriaEmpleado === 'personal'
      || companyWide
      || meetingAreas.includes(employeeArea);
    return (
    <Card key={meetingId} className="employee-meeting-card h-100">
      <Card.Body>
        <div className="employee-meeting-topline">
          {!collapsible && <div className="employee-meeting-icon"><CalendarDays size={19} /></div>}
          <div className="d-flex align-items-center flex-wrap justify-content-end gap-2 ms-auto">
            {!collapsible && meeting.categoriaEmpleado === 'personal' && <Badge bg="info">Invitación personal</Badge>}
            {!collapsible && (
              <Badge bg={meeting.status === 'en_curso' ? 'warning' : 'primary'} className="employee-meeting-status">
                {meeting.status === 'en_curso' ? 'En curso' : 'Próxima'}
              </Badge>
            )}
            {collapsible && (
              <Button
                type="button"
                variant="outline-primary"
                size="sm"
                aria-expanded={isExpanded}
                aria-controls={`company-meeting-details-${meetingId}`}
                onClick={() => toggleCompanyMeeting(meetingId)}
              >
                {isExpanded ? 'Ocultar información' : 'Ver información'}
              </Button>
            )}
          </div>
        </div>
        <h3 className="employee-meeting-title">{meeting.titulo}</h3>
        {collapsible && (
          <div className="employee-meeting-details employee-meeting-summary">
            <span>
              <CalendarDays size={15} />
              {new Date(`${meeting.fecha}T00:00:00`).toLocaleDateString('es-MX', {
                weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'
              })}
            </span>
          </div>
        )}
        {isExpanded && (
        <div id={collapsible ? `company-meeting-details-${meetingId}` : undefined}>
        <div className="employee-meeting-details">
          <span><CalendarDays size={15} />{new Date(`${meeting.fecha}T${meeting.hora || '00:00'}`).toLocaleDateString('es-MX', {
            weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'
          })}</span>
          <span><Clock3 size={15} />{meeting.hora}</span>
          {meeting.lugar && <span><MapPin size={15} />{meeting.lugar}</span>}
        </div>
        {meeting.departamentos?.length > 0 && (
          <div className="employee-meeting-area"><BriefcaseBusiness size={15} />{meeting.departamentos.join(', ')}</div>
        )}
        {meeting.objetivo && <p className="employee-meeting-objective">{meeting.objetivo}</p>}
        {(meeting.imagenesParticipantes || []).length > 0 && (
          <div className="employee-meeting-documents mt-3">
            <div className="small fw-semibold w-100">Mis imágenes de esta reunión</div>
            <div className="d-flex flex-wrap gap-2">
              {meeting.imagenesParticipantes.map(image => (
                <a
                  key={image._id || image.url}
                  href={documentUrl(image)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Abrir ${image.nombreArchivo || 'imagen'}`}
                >
                  <img
                    src={documentUrl(image)}
                    alt={image.nombreArchivo || 'Imagen que subiste a la reunión'}
                    loading="lazy"
                    style={{ width: '96px', height: '72px', objectFit: 'cover', borderRadius: '6px' }}
                  />
                </a>
              ))}
            </div>
          </div>
        )}
        {(meeting.documentos || []).length > 0 && (
          <div className="employee-meeting-documents">
            {meeting.documentos.map(document => {
              const documentOwnerId = document.empleadoId?._id || document.empleadoId;
              const canDeleteDocument = document.origen === 'empleado'
                && String(documentOwnerId || '') === String(portal?.profile?._id || '');
              return (
                <div className="employee-meeting-document-action" key={document._id || document.url}>
                  <Button
                    as="a"
                    href={documentUrl(document)}
                    target="_blank"
                    rel="noreferrer"
                    size="sm"
                    variant="outline-primary"
                  >
                    {String(document.tipo || '').toUpperCase() === 'PDF'
                      ? <>Abrir presentación <ArrowUpRight size={15} /></>
                      : <><FileText size={15} /> {document.nombreArchivo || 'Documento del área'}{document.nombreCargador ? ` · ${document.nombreCargador}` : ''}</>}
                  </Button>
                  {canDeleteDocument && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline-danger"
                      aria-label={`Eliminar ${document.nombreArchivo || 'documento'}`}
                      title="Eliminar mi documento"
                      onClick={() => deleteMeetingSpreadsheet(meeting, document)}
                      disabled={deletingSpreadsheetDocumentId === String(document._id)}
                    >
                      {deletingSpreadsheetDocumentId === String(document._id)
                        ? <Spinner size="sm" />
                        : <Trash2 size={15} />}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {canUploadSpreadsheet && (
          <div className="employee-meeting-documents mt-3">
            <Form.Group className="w-100">
              <Form.Label className="small fw-semibold mb-1">
                <FileText size={15} className="me-1" />
                Subir documentos de {portal.profile.area} (máximo 15 MB cada uno)
              </Form.Label>
              <Form.Control
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xlsx,.xls,.xlsb,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.ms-excel.sheet.binary.macroEnabled.12"
                disabled={uploadingSpreadsheetMeetingId === meetingId}
                onChange={event => {
                  const files = Array.from(event.target.files || []);
                  if (files.length) {
                    setPendingSpreadsheetFiles(current => ({ ...current, [meetingId]: files }));
                    setSpreadsheetUploadErrors(current => ({ ...current, [meetingId]: '' }));
                  }
                  event.target.value = '';
                }}
              />
              <Form.Text className="text-muted">
                Selecciona uno o varios archivos PDF, Word o Excel y pulsa «Subir documentos». Para imágenes, usa el control de imágenes de la reunión.
              </Form.Text>
            </Form.Group>
            {pendingSpreadsheetFiles[meetingId]?.length > 0 && (
              <div className="d-flex flex-wrap align-items-center gap-2">
                <span className="small text-muted">
                  {pendingSpreadsheetFiles[meetingId].map(file => file.name).join(', ')}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => uploadMeetingSpreadsheet(meeting, pendingSpreadsheetFiles[meetingId])}
                  disabled={uploadingSpreadsheetMeetingId === meetingId}
                >
                  <FileText size={15} className="me-1" />Subir documentos
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  onClick={() => setPendingSpreadsheetFiles(current => {
                    const next = { ...current };
                    delete next[meetingId];
                    return next;
                  })}
                  disabled={uploadingSpreadsheetMeetingId === meetingId}
                >
                  Cancelar
                </Button>
              </div>
            )}
            {canUploadMeetingImages && (
              <div className="employee-meeting-documents mt-3">
                <Form.Group className="w-100">
                  <Form.Label className="small fw-semibold mb-1">
                    Subir imágenes a esta reunión (máximo 4 por persona, 2 MB cada una)
                  </Form.Label>
                  <Form.Control
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    multiple
                    disabled={uploadingMeetingImagesId === meetingId
                      || (meeting.imagenesParticipantes || []).length >= MAX_EMPLOYEE_MEETING_IMAGES}
                    onChange={event => {
                      const images = Array.from(event.target.files || []);
                      if (images.length) {
                        setPendingMeetingImages(current => ({ ...current, [meetingId]: images }));
                        setMeetingImageErrors(current => ({ ...current, [meetingId]: '' }));
                      }
                      event.target.value = '';
                    }}
                  />
                  <Form.Text className="text-muted">
                    Solo tú y la persona organizadora podrán ver las imágenes que subas.
                  </Form.Text>
                </Form.Group>
                {pendingMeetingImages[meetingId]?.length > 0 && (
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <span className="small text-muted">
                      {pendingMeetingImages[meetingId].map(file => file.name).join(', ')}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={() => uploadMeetingImages(meeting, pendingMeetingImages[meetingId])}
                      disabled={uploadingMeetingImagesId === meetingId}
                    >
                      {uploadingMeetingImagesId === meetingId
                        ? <><Spinner size="sm" className="me-1" />Subiendo...</>
                        : 'Subir imágenes'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline-secondary"
                      onClick={() => setPendingMeetingImages(current => {
                        const next = { ...current };
                        delete next[meetingId];
                        return next;
                      })}
                      disabled={uploadingMeetingImagesId === meetingId}
                    >
                      Cancelar
                    </Button>
                  </div>
                )}
                {meetingImageErrors[meetingId] && (
                  <Alert variant="danger" className="w-100 mb-0 py-2">{meetingImageErrors[meetingId]}</Alert>
                )}
              </div>
            )}
            {spreadsheetUploadErrors[meetingId] && (
              <Alert variant="danger" className="w-100 mb-0 py-2">{spreadsheetUploadErrors[meetingId]}</Alert>
            )}
            {uploadingSpreadsheetMeetingId === meetingId && (
              <span className="small text-muted" role="status">
                <Spinner size="sm" className="me-2" />Subiendo documento...
              </span>
            )}
          </div>
        )}
        {(meeting.documentos || [])
          .filter(document => ['XLS', 'XLSX', 'XLSB'].includes(String(document.tipo || '').toUpperCase()) && document._id)
          .map(document => (
            <EmployeeSpreadsheetInsights
              key={`insights-${document._id}`}
              meetingId={meetingId}
              document={document}
            />
          ))}
        </div>
        )}
      </Card.Body>
    </Card>
    );
  };

  return (
    <div className={`employee-portal-page ${employeeTheme}-theme ${largeText ? 'employee-large-text' : ''} ${reduceMotion ? 'employee-reduced-motion' : ''}`}>
      <header className="employee-portal-header app-navbar">
        <Container fluid className="employee-portal-header-inner">
          <div className="employee-portal-brand">
            <img className="brand-logo" src="/quorum-logo.png" alt="Quorum · Minutas, convocatorias, acuerdos y asambleas" />
            <span className="employee-portal-product">Portal de colaboradores</span>
          </div>
          {portal && !loading && (
            <nav className="employee-portal-nav" aria-label="Secciones de tu portal">
              {portal.profileComplete && (
                <>
                  <button type="button" aria-pressed={activeEmployeeSection === 'plan'} className={activeEmployeeSection === 'plan' ? 'active' : ''} onClick={() => setActiveEmployeeSection('plan')}>
                    Mi plan
                  </button>
                  <button type="button" aria-pressed={activeEmployeeSection === 'agenda'} className={activeEmployeeSection === 'agenda' ? 'active' : ''} onClick={() => setActiveEmployeeSection('agenda')}>
                    Mi agenda
                  </button>
                  <button type="button" aria-pressed={activeEmployeeSection === 'company'} className={activeEmployeeSection === 'company' ? 'active' : ''} onClick={() => setActiveEmployeeSection('company')}>
                    Reuniones de empresa
                  </button>
                </>
              )}
              <button type="button" aria-pressed={activeEmployeeSection === 'organization'} className={activeEmployeeSection === 'organization' ? 'active' : ''} onClick={() => setActiveEmployeeSection('organization')}>
                Organigrama
              </button>
              {canManageTeam && portal.profileComplete && (
                <>
                  <button type="button" aria-pressed={activeEmployeeSection === 'team'} className={activeEmployeeSection === 'team' ? 'active' : ''} onClick={() => setActiveEmployeeSection('team')}>
                    Equipo
                  </button>
                  <button type="button" aria-pressed={activeEmployeeSection === 'agreements'} className={activeEmployeeSection === 'agreements' ? 'active' : ''} onClick={() => setActiveEmployeeSection('agreements')}>
                    Bitácora de acuerdos
                  </button>
                </>
              )}
            </nav>
          )}
          <div className="employee-header-actions">
            <Button
              variant="outline-secondary"
              className={`employee-settings-toggle ${showEmployeeSettings ? 'is-active' : ''}`}
              onClick={() => setShowEmployeeSettings(true)}
              aria-expanded={showEmployeeSettings}
              aria-controls="employee-settings"
            >
              <span>Configuración</span>
            </Button>
            {portal && (
              <>
                {!profileNeedsCompletion && (
                  <Button variant="outline-primary" onClick={() => setEditingProfile(true)}>
                    <span>Mi perfil</span>
                  </Button>
                )}
                <Button variant="outline-secondary" onClick={leavePortal}>
                  <span>Cerrar sesión</span>
                </Button>
              </>
            )}
            <Button as="a" href="/" variant="link" className="employee-home-link">Inicio</Button>
          </div>
        </Container>
      </header>
      <Container fluid className="employee-portal-shell">
        {portal && !loading && (
          <>
            <section className="employee-dashboard-hero dashboard-hero mb-4">
              <RisingLines className="dashboard-rising-lines" />
              <div>
                <span className="dashboard-eyebrow">{assignmentPending ? 'Acceso pendiente de asignación' : 'Panel de colaborador'}</span>
                <h1 className="dashboard-title">
                  Hola, {portal.profile.nombre?.trim().split(/\s+/)[0] || 'bienvenido'}
                </h1>
                <p className="dashboard-subtitle mb-0">
                  {assignmentPending
                    ? `Tu cuenta de ${portal.empresa?.nombre || 'la empresa'} fue creada. Un directivo debe asignarte un área antes de habilitar tu espacio.`
                    : `Consulta tu plan, organiza tus reuniones y mantente al día con ${portal.empresa?.nombre || 'tu empresa'}.`}
                </p>
              </div>
              <div className="dashboard-hero-mark" aria-hidden="true"><span>Q</span></div>
            </section>
          </>
        )}

        <Modal
          id="employee-settings"
          show={showEmployeeSettings}
          onHide={() => setShowEmployeeSettings(false)}
          centered
          className="employee-settings-modal"
        >
          <Modal.Header closeButton>
            <div className="employee-settings-copy">
              <div className="employee-settings-icon"><Settings2 size={18} /></div>
              <div>
                <span className="employee-profile-caption">TU ESPACIO</span>
                <Modal.Title>Configuración</Modal.Title>
                <p>Personaliza la lectura y el movimiento. Estos ajustes solo se guardan en este dispositivo.</p>
              </div>
            </div>
          </Modal.Header>
          <Modal.Body>
            <div className="employee-settings-controls">
              <div className="employee-setting-control">
                <span className="employee-setting-label">Tema</span>
                <div className="employee-theme-options" role="group" aria-label="Tema de la página">
                  <button
                    type="button"
                    className={`employee-theme-option ${employeeTheme === 'light' ? 'is-selected' : ''}`}
                    onClick={() => setEmployeeTheme('light')}
                    aria-pressed={employeeTheme === 'light'}
                  >
                    <Sun size={18} /><span>Claro</span>
                  </button>
                  <button
                    type="button"
                    className={`employee-theme-option ${employeeTheme === 'dark' ? 'is-selected' : ''}`}
                    onClick={() => setEmployeeTheme('dark')}
                    aria-pressed={employeeTheme === 'dark'}
                  >
                    <Moon size={18} /><span>Oscuro</span>
                  </button>
                </div>
              </div>
              <div className="employee-setting-control">
                <span className="employee-setting-label">Tamaño del texto</span>
                <div className="employee-theme-options" role="group" aria-label="Tamaño del texto">
                  <button type="button" className={`employee-theme-option ${!largeText ? 'is-selected' : ''}`} onClick={() => setLargeText(false)} aria-pressed={!largeText}>Normal</button>
                  <button type="button" className={`employee-theme-option ${largeText ? 'is-selected' : ''}`} onClick={() => setLargeText(true)} aria-pressed={largeText}>Grande</button>
                </div>
              </div>
              <Form.Check
                className="employee-motion-setting"
                type="switch"
                id="employee-reduced-motion"
                label="Reducir animaciones"
                checked={reduceMotion}
                onChange={event => setReduceMotion(event.target.checked)}
              />
            </div>
          </Modal.Body>
        </Modal>

        {portal?.profileComplete && (
          <Card className="employee-profile-card mb-4">
            <Card.Body className="d-flex flex-wrap align-items-center gap-3">
              <div className="employee-avatar">{getInitials(portal.profile.nombre)}</div>
              <div className="employee-profile-main">
                <span className="employee-profile-caption">Tu cuenta</span>
                <h2>{portal.profile.nombre}</h2>
                <div className="employee-profile-tags">
                  <span><BriefcaseBusiness size={14} />{portal.profile.area || 'Dirección de empresa'}</span>
                  {portal.profile.subarea && <span>{portal.profile.subarea}</span>}
                  <span><UserRound size={14} />{portal.profile.rol === 'directivo'
                    ? (portal.profile.esJefeDepartamento ? 'Jefe de área' : 'Directivo')
                    : 'Colaborador'}</span>
                </div>
              </div>
              <div className="employee-profile-email">{portal.profile.email}</div>
            </Card.Body>
          </Card>
        )}

        {portal?.profileComplete && activeEmployeeSection === 'plan' && (
          <Card className="employee-objectives-card mb-4">
            <Card.Body>
              <div className="employee-section-heading mb-3">
                <div className="employee-section-icon"><Target size={19} /></div>
                <div className="flex-grow-1">
                  <span className="employee-profile-caption">TU PROPÓSITO</span>
                  <h2>Mi propósito y análisis personal</h2>
                  <p>Tu misión, visión y FODA personales; no modifican la información de la empresa. Puedes migrar aquí datos de una exportación anterior.</p>
                </div>
                <div className="d-flex flex-wrap gap-2">
                  <Form.Control
                    ref={companyImportInputRef}
                    type="file"
                    accept=".txt,text/plain"
                    className="d-none"
                    onChange={importCompanyText}
                    aria-label="Seleccionar exportación de empresa en formato de texto"
                  />
                  <Button
                    type="button"
                    variant="outline-primary"
                    onClick={() => companyImportInputRef.current?.click()}
                    disabled={assignmentPending || importingCompanyText || savingPersonalStrategy}
                    title={assignmentPending ? 'Un directivo debe asignarte un área antes de importar tus datos.' : undefined}
                  >
                    {importingCompanyText
                      ? <><Spinner size="sm" className="me-1" />Importando...</>
                      : <><FileText size={15} /><span>Importar datos (.txt)</span></>}
                  </Button>
                  <Button variant="outline-primary" onClick={openPersonalStrategyForm}>
                    <Pencil size={15} /><span>Editar mi plan</span>
                  </Button>
                </div>
              </div>
              {companyImportMessage && (
                <Alert
                  variant={companyImportMessage.startsWith('La información del archivo')
                    ? 'success'
                    : companyImportMessage.startsWith('No se encontraron datos nuevos')
                      ? 'info'
                      : 'danger'}
                  className="py-2"
                  role="status"
                >
                  {companyImportMessage}
                </Alert>
              )}
              <div className="row g-3">
                <div className="col-md-6">
                  <div className="employee-personal-strategy-block h-100">
                    <h3>Misión personal</h3>
                    <p>{portal.profile.misionPersonal || 'Aún no has escrito tu misión personal.'}</p>
                  </div>
                </div>
                <div className="col-md-6">
                  <div className="employee-personal-strategy-block h-100">
                    <h3>Visión personal</h3>
                    <p>{portal.profile.visionPersonal || 'Aún no has escrito tu visión personal.'}</p>
                  </div>
                </div>
                {[
                  ['Valores', portal.profile.valoresPersonales],
                  ['Estrategias', portal.profile.estrategiasPersonales],
                  ['Metas personales', portal.profile.metasPersonales]
                ].map(([label, entries]) => (
                  <div className="col-md-4" key={label}>
                    <div className="employee-personal-strategy-block h-100">
                      <h3>{label}</h3>
                      {entries?.length
                        ? <ul>{entries.map((entry, index) => <li key={`${label}-${index}`}>{entry}</li>)}</ul>
                        : <p className="mb-0">Aún no agregas información.</p>}
                    </div>
                  </div>
                ))}
                <div className="col-12">
                  <div className="employee-personal-strategy-block">
                    <h3>Mi análisis FODA</h3>
                    <div className="row g-3">
                      {[
                        ['Fortalezas', portal.profile.fodaPersonal?.fortalezas],
                        ['Oportunidades', portal.profile.fodaPersonal?.oportunidades],
                        ['Debilidades', portal.profile.fodaPersonal?.debilidades],
                        ['Amenazas', portal.profile.fodaPersonal?.amenazas]
                      ].map(([label, entries]) => (
                        <div className="col-md-3" key={label}>
                          <h4>{label}</h4>
                          {entries?.length
                            ? <ul>{entries.map((entry, index) => <li key={`${label}-${index}`}>{entry}</li>)}</ul>
                            : <p className="small mb-0">Sin datos todavía.</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                {portal.profile.esJefeDepartamento && (
                  <div className="col-12">
                    <div className="employee-personal-strategy-block">
                      <h3>Personas a mi cargo</h3>
                      <p className="mb-0"><strong>{portal.profile.trabajadoresACargo || 0}</strong> personas</p>
                    </div>
                  </div>
                )}
              </div>
            </Card.Body>
          </Card>
        )}

        {error && !profileNeedsCompletion && <Alert variant="danger">{error}</Alert>}

        {!portal ? (
          <div className="employee-login-card">
            <RisingLines className="employee-login-rising" />
            <div className="row g-0 align-items-stretch employee-login-layout">
              <div className="col-lg-5 employee-login-intro">
                <div className="employee-login-intro-content">
                  <div className="employee-login-icon"><Building2 size={22} /></div>
                  <span className="employee-profile-caption">QUORUM · COLABORADORES</span>
                  <h2>Tu trabajo, tus reuniones, en un solo lugar.</h2>
                  <p>Accede a la información que tu empresa comparte contigo y mantente al día con tus reuniones.</p>
                  <div className="employee-login-benefit"><CalendarDays size={17} /><span>Consulta tus próximas reuniones</span></div>
                  <div className="employee-login-benefit"><BriefcaseBusiness size={17} /><span>Revisa información de tu área</span></div>
                  <div className="employee-login-benefit"><UserRound size={17} /><span>Acceso personal y seguro</span></div>
                </div>
              </div>
              <div className="col-lg-7">
                <Card className="employee-auth-card h-100">
              <Card.Body className="p-4 p-xl-5">
                <h2 className="h5">{accessMode === 'register' ? 'Crear cuenta de colaborador' : 'Iniciar sesión'}</h2>
                <p className="text-muted small">Cada colaborador ingresa con su propia cuenta para consultar sus reuniones.</p>
                {accessMode === 'login' && <Alert variant="info">Usa tu identidad de Quorum. Si tienes más de un perfil, después podrás elegir la empresa y el tipo de acceso.</Alert>}
                {accessMode === 'login' && loginCompanies.length > 0 && (
                  <Alert variant="info">Tu cuenta tiene varios perfiles autorizados. Selecciona el perfil y la empresa a la que quieres ingresar.</Alert>
                )}
                {accessMode === 'login' && loginNotice && <Alert variant="primary">{loginNotice}</Alert>}
                {accessMode === 'login' && (linkingAccounts || loginCompanies.length > 0) && (
                  <Button
                    variant="link"
                    className="p-0 mb-3"
                    type="button"
                    onClick={() => {
                      setLoginCompanies([]);
                      setSelectedLoginCompanyId('');
                      setSelectionToken('');
                      setLinkingAccounts(false);
                      setAccountLinkForm({ organizerPassword: '', employeePassword: '', newPassword: '', confirmPassword: '' });
                      setLoginNotice('');
                      setAccount(current => ({ ...current, password: '' }));
                      setError('');
                    }}
                  >
                    Volver al inicio de sesión
                  </Button>
                )}
                {accessMode === 'register' && (
                  <Alert variant="info">
                    Busca la empresa con el código, selecciona tu departamento y, si aparece, el área derivada donde trabajas. Un directivo confirmará tu asignación antes de habilitar la información interna. Si ya tienes una cuenta de Quorum, podrás usarla para vincular este perfil.
                  </Alert>
                )}
                <div className="employee-auth-tabs mb-4" role="group" aria-label="Acceso de colaboradores">
                  <button type="button" aria-pressed={accessMode === 'login'} className={accessMode === 'login' ? 'is-active' : ''} onClick={() => { setAccessMode('login'); setLoginCompanies([]); setSelectedLoginCompanyId(''); setSelectionToken(''); setLinkingAccounts(false); setAccountLinkForm({ organizerPassword: '', employeePassword: '', newPassword: '', confirmPassword: '' }); setLoginNotice(''); }}>Iniciar sesión</button>
                  <button type="button" aria-pressed={accessMode === 'register'} className={accessMode === 'register' ? 'is-active' : ''} onClick={() => { setAccessMode('register'); setLoginCompanies([]); setSelectedLoginCompanyId(''); setSelectionToken(''); setLinkingAccounts(false); setAccountLinkForm({ organizerPassword: '', employeePassword: '', newPassword: '', confirmPassword: '' }); setLoginNotice(''); }}>Crear cuenta</button>
                </div>
                <Form onSubmit={submitAccount}>
                  <div className="mb-3">
                    <PrivacyNotice audience="employee" />
                  </div>
                  {accessMode === 'register' && (
                    <>
                      <Form.Group className="mb-3">
                        <Form.Label>Código de invitación de la empresa</Form.Label>
                        <div className="d-flex gap-2">
                          <Form.Control
                            value={account.companyCode}
                            disabled={lookingUpCompany}
                            onChange={event => {
                              setAccount(current => ({ ...current, companyCode: event.target.value }));
                              setRegistrationCompany(null);
                              setRegistrationDepartments([]);
                              setRegistrationArea('');
                              setRegistrationSubarea('');
                              setProfileForm(current => ({ ...current, area: '' }));
                              setCompanyLookupError('');
                            }}
                            required
                          />
                          <Button type="button" variant="outline-primary" onClick={lookupCompany} disabled={!account.companyCode.trim() || lookingUpCompany}>
                            {lookingUpCompany ? <Spinner size="sm" /> : 'Buscar'}
                          </Button>
                        </div>
                        {registrationCompany && (
                          <Form.Text className="text-success d-block">
                            Empresa encontrada: {registrationCompany.nombre}
                          </Form.Text>
                        )}
                        {companyLookupError && <Form.Text className="text-danger d-block">{companyLookupError}</Form.Text>}
                      </Form.Group>
                      {registrationCompany && (
                        <>
                          <Form.Group className="mb-3">
                            <Form.Label>Departamento en el que trabajas</Form.Label>
                            <Form.Select
                              value={registrationArea}
                              onChange={event => {
                                setRegistrationArea(event.target.value);
                                setRegistrationSubarea('');
                              }}
                              required
                            >
                              <option value="">Selecciona tu departamento</option>
                              {registrationDepartments.map(area => (
                                <option key={area} value={area}>{area}</option>
                              ))}
                            </Form.Select>
                          </Form.Group>
                          {subareasForRegistrationArea.length > 0 && (
                            <Form.Group className="mb-3">
                              <Form.Label>Área derivada en la que estás asignado</Form.Label>
                              <Form.Select
                                value={registrationSubarea}
                                onChange={event => setRegistrationSubarea(event.target.value)}
                                required
                                disabled={!registrationArea}
                              >
                                <option value="">Selecciona tu área derivada</option>
                                {subareasForRegistrationArea.map(subarea => (
                                  <option key={subarea} value={subarea}>{subarea}</option>
                                ))}
                              </Form.Select>
                              <Form.Text>Selecciona el área derivada que corresponde a tu puesto.</Form.Text>
                            </Form.Group>
                          )}
                        </>
                      )}
                      <Form.Group className="mb-3">
                        <Form.Label>Nombre completo</Form.Label>
                        <Form.Control value={account.nombre} onChange={event => setAccount(current => ({ ...current, nombre: event.target.value }))} required />
                      </Form.Group>
                    </>
                  )}
                  <Form.Group className="mb-3">
                    <Form.Label>Correo electrónico</Form.Label>
                    <Form.Control type="email" autoComplete="email" value={account.email} onChange={event => { setAccount(current => ({ ...current, email: event.target.value })); setLoginCompanies([]); setSelectedLoginCompanyId(''); setSelectionToken(''); setLinkingAccounts(false); setAccountLinkForm({ organizerPassword: '', employeePassword: '', newPassword: '', confirmPassword: '' }); setLoginNotice(''); }} required readOnly={accessMode === 'login' && (linkingAccounts || loginCompanies.length > 0)} />
                  </Form.Group>
                  {accessMode === 'login' && linkingAccounts ? (
                    <Form.Group className="mb-3">
                      {[
                        ['organizerPassword', 'Contraseña actual de organizador'],
                        ['employeePassword', 'Contraseña actual de colaborador'],
                        ['newPassword', 'Nueva contraseña común'],
                        ['confirmPassword', 'Confirma la nueva contraseña']
                      ].map(([name, label]) => (
                        <div className="mb-3" key={name}>
                          <Form.Label>{label}</Form.Label>
                          <Form.Control
                            type="password"
                            autoComplete="new-password"
                            minLength={name === 'newPassword' ? 8 : undefined}
                            value={accountLinkForm[name]}
                            onChange={event => setAccountLinkForm(current => ({
                              ...current,
                              [name]: event.target.value
                            }))}
                            required
                          />
                        </div>
                      ))}
                    </Form.Group>
                  ) : accessMode === 'login' && loginCompanies.length > 0 ? (
                    <fieldset className="mb-3">
                      <legend className="form-label">Perfil y empresa</legend>
                      <div className="d-grid gap-2">
                        {loginCompanies.map(option => (
                          <Form.Check
                            key={`${option.role}:${option.id}`}
                            type="radio"
                            name="employee-login-option"
                            id={`employee-login-option-${option.role}-${option.id}`}
                            className="border rounded-2 p-3"
                            value={`${option.role}:${option.id}`}
                            checked={selectedLoginCompanyId === `${option.role}:${option.id}`}
                            onChange={event => setSelectedLoginCompanyId(event.target.value)}
                            required
                            label={(
                              <>
                                <strong>{option.companyName}</strong>
                                <span className="d-block small text-muted">
                                  {option.role === 'company' ? 'Organizador' : 'Colaborador'}
                                </span>
                              </>
                            )}
                          />
                        ))}
                      </div>
                    </fieldset>
                  ) : (
                    <Form.Group className="mb-3">
                      <Form.Label>Contraseña</Form.Label>
                      <Form.Control type="password" autoComplete={accessMode === 'register' ? 'new-password' : 'current-password'} minLength={accessMode === 'register' ? 8 : undefined} value={account.password} onChange={event => { setAccount(current => ({ ...current, password: event.target.value })); setLoginCompanies([]); setSelectedLoginCompanyId(''); setSelectionToken(''); setLoginNotice(''); }} required />
                    </Form.Group>
                  )}
                  <Button
                    type="submit"
                    disabled={loading || (accessMode === 'register'
                      && (!registrationCompany || !registrationArea
                        || (subareasForRegistrationArea.length > 0 && !registrationSubarea)))}
                    className="w-100"
                  >
                    {loading ? <><Spinner size="sm" className="me-2" />Procesando...</> : accessMode === 'register' ? 'Crear cuenta' : linkingAccounts ? 'Vincular accesos' : loginCompanies.length ? 'Continuar' : 'Entrar'}
                  </Button>
                </Form>
              </Card.Body>
            </Card>
              </div>
            </div>
          </div>
        ) : loading ? (
          <Card className="employee-loading-card">
            <Card.Body className="text-center py-5">
              <Spinner animation="border" role="status" />
              <div className="mt-3 fw-semibold">Preparando tu espacio</div>
              <div className="small text-muted mt-1">Estamos cargando tus reuniones e información.</div>
            </Card.Body>
          </Card>
        ) : (
          <>
            {assignmentPending && (
              <Card className="employee-objectives-card mb-4">
                <Card.Body>
                  <h2 className="h5">Tu cuenta está pendiente de asignación</h2>
                  <p className="mb-0">Un directivo debe agregarte a una de sus áreas. Cuando confirme tu asignación, se habilitarán tus reuniones y el plan de trabajo.</p>
                </Card.Body>
              </Card>
            )}
            {(assignmentPending || activeEmployeeSection === 'organization') && (
              <CompanyOrganizationChart
                areas={portal.organigrama || []}
                companyName={portal.empresa?.nombre || ''}
                legalRepresentative={portal.empresa?.representanteLegal || ''}
                departments={portal.empresa?.departamentos || []}
                subareasByDepartment={portal.empresa?.subareasPorDepartamento || {}}
              />
            )}
            {!assignmentPending && activeEmployeeSection === 'team' && (
            <>
            <Card className="employee-objectives-card mb-4">
              <Card.Body>
                <div className="employee-section-heading mb-3">
                  <div className="employee-section-icon"><Users size={19} /></div>
                  <div>
                    <span className="employee-profile-caption">GESTIÓN DE ÁREAS</span>
                    <h2>Colaboradores de tus áreas</h2>
                    <p className="mb-0">Agrega una persona existente o regístrala en una de las áreas principales que tienes asignadas.</p>
                  </div>
                </div>
                {teamEmployeeError && <Alert variant="danger">{teamEmployeeError}</Alert>}
                {teamEmployeeMessage && <Alert variant="success">{teamEmployeeMessage}</Alert>}
                <Form onSubmit={addEmployeeToTeam} className="row g-3 align-items-end mb-4">
                  <Form.Group className="col-md-3">
                    <Form.Label>Nombre</Form.Label>
                    <Form.Control value={teamEmployeeDraft.nombre} onChange={event => setTeamEmployeeDraft(current => ({ ...current, nombre: event.target.value }))} required />
                  </Form.Group>
                  <Form.Group className="col-md-3">
                    <Form.Label>Correo electrónico</Form.Label>
                    <Form.Control type="email" value={teamEmployeeDraft.email} onChange={event => setTeamEmployeeDraft(current => ({ ...current, email: event.target.value }))} required />
                  </Form.Group>
                  <Form.Group className="col-md-3">
                    <Form.Label>Área principal</Form.Label>
                    <Form.Select value={teamEmployeeDraft.area} onChange={event => setTeamEmployeeDraft(current => ({ ...current, area: event.target.value, subarea: '' }))} required>
                      <option value="">Selecciona un área</option>
                      {managedTeamAreas.map(area => <option key={area} value={area}>{area}</option>)}
                    </Form.Select>
                  </Form.Group>
                  <Form.Group className="col-md-2">
                    <Form.Label>Subárea (opcional)</Form.Label>
                    <Form.Select value={teamEmployeeDraft.subarea} onChange={event => setTeamEmployeeDraft(current => ({ ...current, subarea: event.target.value }))} disabled={!teamEmployeeDraft.area}>
                      <option value="">Sin subárea</option>
                      {subareasForArea(teamEmployeeDraft.area).map(subarea => <option key={subarea} value={subarea}>{subarea}</option>)}
                    </Form.Select>
                  </Form.Group>
                  <div className="col-md-1">
                    <Button type="submit" className="w-100" disabled={savingTeamEmployee} aria-label="Agregar colaborador">
                      {savingTeamEmployee ? <Spinner size="sm" /> : <Plus size={17} />}
                    </Button>
                  </div>
                </Form>
                <Form onSubmit={addManagedSubarea} className="row g-3 align-items-end mb-4">
                  <Form.Group className="col-md-5">
                    <Form.Label>Área para la nueva subárea</Form.Label>
                    <Form.Select
                      value={managedSubareaDraft.area}
                      onChange={event => setManagedSubareaDraft(current => ({ ...current, area: event.target.value }))}
                      required
                    >
                      <option value="">Selecciona un área asignada</option>
                      {managedTeamAreas.map(area => <option key={area} value={area}>{area}</option>)}
                    </Form.Select>
                  </Form.Group>
                  <Form.Group className="col-md-5">
                    <Form.Label>Nombre de subárea</Form.Label>
                    <Form.Control
                      value={managedSubareaDraft.subarea}
                      onChange={event => setManagedSubareaDraft(current => ({ ...current, subarea: event.target.value }))}
                      minLength={2}
                      maxLength={120}
                      required
                    />
                  </Form.Group>
                  <div className="col-md-2">
                    <Button type="submit" className="w-100" disabled={savingManagedSubarea}>
                      {savingManagedSubarea ? <Spinner size="sm" /> : 'Crear subárea'}
                    </Button>
                  </div>
                </Form>
                {managedSubareaError && <Alert variant="danger">{managedSubareaError}</Alert>}
                {managedSubareaMessage && <Alert variant="success">{managedSubareaMessage}</Alert>}
                {teamMembers.length > 0 && (
                  <Form.Group className="mb-3" style={{ maxWidth: 320 }}>
                    <Form.Label>Filtrar indicadores por área</Form.Label>
                    <Form.Select value={teamAreaFilter} onChange={event => setTeamAreaFilter(event.target.value)}>
                      <option value="">Todas tus áreas</option>
                      {managedTeamAreas.map(area => <option key={area} value={area}>{area}</option>)}
                    </Form.Select>
                  </Form.Group>
                )}
                {filteredTeamMembers.length ? (
                  <div className="d-flex flex-column gap-3">
                    {filteredTeamMembers.map(employee => (
                      <div key={employee.empleadoId} className="company-team-member">
                        <div className="d-flex flex-wrap justify-content-between gap-2 mb-2">
                          <strong>{employee.nombre || employee.email}</strong>
                          <span className="small text-muted">{employee.area || (employee.asignacionPendiente ? 'Pendiente de asignación' : 'Área pendiente')}</span>
                        </div>
                        {employee.asignacionPendiente && (
                          <Alert variant="warning" className="py-2 mb-2">Esta cuenta espera que le asignes una de tus áreas; completa el formulario de arriba con su mismo correo.</Alert>
                        )}
                        {employee.indicadores?.length ? (
                          <div className="row g-2">
                            {employee.indicadores.map(objective => {
                              const progress = Math.min(100, Math.max(0, Number(objective.progreso) || 0));
                              return (
                                <div className="col-lg-6" key={objective._id || objective.id}>
                                  <div className="border rounded p-3 h-100">
                                    <div className="d-flex justify-content-between gap-2">
                                      <strong>{objective.nombre}</strong><span className="fw-semibold">{progress}%</span>
                                    </div>
                                    <div className="progress mt-2" role="progressbar" aria-label={`Avance de ${objective.nombre}`} aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100">
                                      <div className="progress-bar" style={{ width: `${progress}%` }} />
                                    </div>
                                    {objective.descripcion && <p className="small text-muted mb-0 mt-2">{objective.descripcion}</p>}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="small text-muted mb-0">Aún no tiene indicadores personales.</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="small text-muted mb-0">No hay colaboradores en las áreas asignadas.</p>
                )}
              </Card.Body>
            </Card>
            {canManageTeam && (
              <Card className="employee-objectives-card mb-4">
                <Card.Body>
                  <div className="employee-section-heading mb-3">
                    <div className="employee-section-icon"><BriefcaseBusiness size={19} /></div>
                    <div className="flex-grow-1">
                      <span className="employee-profile-caption">SEGUIMIENTO</span>
                      <h2>Indicadores compartidos de tus áreas</h2>
                    </div>
                    <Button type="button" onClick={() => openAreaObjectiveForm(null)}>
                      <Plus size={16} /> Crear indicador
                    </Button>
                  </div>
                  {areaObjectiveError && <Alert variant="danger">{areaObjectiveError}</Alert>}
                  {areaObjectiveMessage && <Alert variant="success">{areaObjectiveMessage}</Alert>}
                  {showAreaObjectiveForm ? (
                    <Form onSubmit={saveAreaObjective} className="border rounded p-3 mb-3">
                      <div className="row g-3">
                        <Form.Group className="col-md-6">
                          <Form.Label>Nombre del indicador</Form.Label>
                          <Form.Control
                            value={areaObjectiveDraft.nombre}
                            onChange={event => setAreaObjectiveDraft(current => ({ ...current, nombre: event.target.value }))}
                            minLength={2}
                            maxLength={160}
                            required
                          />
                        </Form.Group>
                        <Form.Group className="col-md-6">
                          <Form.Label>Prioridad</Form.Label>
                          <Form.Select
                            value={areaObjectiveDraft.prioridad}
                            onChange={event => setAreaObjectiveDraft(current => ({ ...current, prioridad: event.target.value }))}
                          >
                            <option value="alta">Alta</option>
                            <option value="media">Media</option>
                            <option value="baja">Baja</option>
                          </Form.Select>
                        </Form.Group>
                        <Form.Group className="col-12">
                          <Form.Label>Área o subárea</Form.Label>
                          <Form.Select
                            multiple
                            value={areaObjectiveDraft.areasInvolucradas}
                            onChange={event => setAreaObjectiveDraft(current => ({
                              ...current,
                              areasInvolucradas: Array.from(event.target.selectedOptions, option => option.value)
                            }))}
                            required
                          >
                            {managedAreaObjectiveTargets.map(target => (
                              <option key={target} value={target}>{target}</option>
                            ))}
                          </Form.Select>
                          <Form.Text>El indicador solo será visible en las áreas seleccionadas.</Form.Text>
                        </Form.Group>
                        <Form.Group className="col-12">
                          <Form.Label>Descripción</Form.Label>
                          <Form.Control
                            as="textarea"
                            rows={2}
                            maxLength={1000}
                            value={areaObjectiveDraft.descripcion}
                            onChange={event => setAreaObjectiveDraft(current => ({ ...current, descripcion: event.target.value }))}
                          />
                        </Form.Group>
                        <Form.Group className="col-md-6">
                          <Form.Label>Avance: {areaObjectiveDraft.progreso}%</Form.Label>
                          <Form.Range
                            min="0"
                            max="100"
                            step="1"
                            value={areaObjectiveDraft.progreso}
                            onChange={event => setAreaObjectiveDraft(current => ({ ...current, progreso: Number(event.target.value) }))}
                          />
                        </Form.Group>
                        <Form.Group className="col-md-6">
                          <Form.Label>Pasos a seguir (uno por línea)</Form.Label>
                          <Form.Control
                            as="textarea"
                            rows={2}
                            value={areaObjectiveDraft.tasks}
                            onChange={event => setAreaObjectiveDraft(current => ({ ...current, tasks: event.target.value }))}
                          />
                        </Form.Group>
                      </div>
                      <div className="d-flex justify-content-end gap-2 mt-3">
                        <Button
                          type="button"
                          variant="outline-secondary"
                          onClick={() => {
                            setShowAreaObjectiveForm(false);
                            setAreaObjectiveDraft({
                              id: '', nombre: '', descripcion: '', prioridad: 'media', progreso: 0, tasks: '', areasInvolucradas: []
                            });
                          }}
                          disabled={savingAreaObjective}
                        >
                          Cancelar
                        </Button>
                        <Button type="submit" disabled={savingAreaObjective || !areaObjectiveDraft.areasInvolucradas.length}>
                          {savingAreaObjective ? 'Guardando...' : areaObjectiveDraft.id ? 'Guardar cambios' : 'Guardar indicador'}
                        </Button>
                      </div>
                    </Form>
                  ) : null}
                  <div className="row g-3">
                    {(portal.indicadoresArea || []).map(objective => (
                      <div className="col-lg-6" key={objective._id || objective.id}>
                        <div className="border rounded p-3 h-100">
                          <div className="d-flex justify-content-between gap-2">
                            <strong>{objective.nombre}</strong>
                            <span className="fw-semibold">{objective.progreso || 0}%</span>
                          </div>
                          <div className="small text-muted mt-1">
                            {(objective.tipoArea === 'general' ? ['Toda la empresa'] : objective.areasInvolucradas || []).join(', ')}
                          </div>
                          <div className="progress mt-2" role="progressbar" aria-valuenow={objective.progreso || 0} aria-valuemin="0" aria-valuemax="100">
                            <div className="progress-bar" style={{ width: `${Math.min(100, Math.max(0, Number(objective.progreso) || 0))}%` }} />
                          </div>
                          {objective.descripcion && <p className="small text-muted mb-0 mt-2">{objective.descripcion}</p>}
                          {objective.canAdministrar && (
                            <div className="d-flex gap-2 mt-3">
                              <Button type="button" size="sm" variant="outline-primary" onClick={() => openAreaObjectiveForm(objective)}>
                                Editar
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline-danger"
                                onClick={() => deleteAreaObjective(objective)}
                                disabled={savingAreaObjective}
                              >
                                Eliminar
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {!portal.indicadoresArea?.length && (
                    <p className="small text-muted mb-0">Todavía no hay indicadores compartidos en tus áreas.</p>
                  )}
                </Card.Body>
              </Card>
            )}

            </>
            )}

            {!assignmentPending && activeEmployeeSection === 'plan' && <section id="employee-personal-plan" className="employee-meetings-section mb-4">
              <div className="employee-section-heading mb-3">
                <div className="employee-section-icon employee-section-icon-personal"><Target size={19} /></div>
                <div className="flex-grow-1">
                  <span className="employee-profile-caption">OBJETIVOS Y AVANCE</span>
                  <h2>Mi plan estratégico</h2>
                  <p>Indicadores de tu plan vinculados a {portal.profile.area || 'tu departamento'}.</p>
                </div>
                <Button
                  variant="primary"
                  className="employee-add-meeting-button"
                  onClick={() => openPersonalObjectiveForm()}
                  disabled={savingPersonalObjective}
                >
                  <Plus size={17} /><span>Agregar indicador</span>
                </Button>
              </div>
              {personalObjectiveError && <Alert variant="danger">{personalObjectiveError}</Alert>}
              {portal.indicadoresArea?.length > 0 && (
                <div className="employee-objectives-card border rounded p-3 mb-4">
                  <h3 className="h5">Indicadores compartidos de {portal.profile.area || 'tu área'}</h3>
                  <div className="row g-3">
                    {portal.indicadoresArea.map(objective => {
                      const progress = Math.min(100, Math.max(0, Number(objective.progreso) || 0));
                      return (
                        <div className="col-lg-6" key={objective._id || objective.id}>
                          <div className="border rounded p-3 h-100">
                            <div className="d-flex justify-content-between gap-2">
                              <strong>{objective.nombre}</strong>
                              <span className="fw-semibold">{progress}%</span>
                            </div>
                            <div className="small text-muted mt-1">
                              {(objective.areasInvolucradas || []).join(', ')}
                            </div>
                            <div className="progress mt-2" role="progressbar" aria-label={`Avance de ${objective.nombre}`} aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100">
                              <div className="progress-bar" style={{ width: `${progress}%` }} />
                            </div>
                            {objective.descripcion && <p className="small text-muted mb-0 mt-2">{objective.descripcion}</p>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <ProductivityGraph
                objetivos={personalObjectives}
                scopeLabel={`Mi plan personal · ${portal.profile.area || 'Mi departamento'}`}
              />
              {personalObjectives.length ? (
                <>
                  <div className="employee-plan-stats mb-3" aria-label="Resumen de mi plan estratégico">
                    <div><strong>{personalObjectives.length}</strong><span>Indicadores</span></div>
                    <div><strong>{personalObjectives.filter(objective => Number(objective.progreso) >= 100).length}</strong><span>Completados</span></div>
                    <div>
                      <strong>{Math.round(personalObjectives.reduce((total, objective) => total + (Number(objective.progreso) || 0), 0) / personalObjectives.length)}%</strong>
                      <span>Avance promedio</span>
                    </div>
                  </div>
                  <div className="row g-3">
                    {personalObjectives.map(objective => {
                      const objectiveId = objective._id || objective.id;
                      const progress = Math.min(100, Math.max(0, Number(objective.progreso) || 0));
                      const history = [...(objective.historialProgreso || [])]
                        .sort((left, right) => new Date(right.registradoEn) - new Date(left.registradoEn));
                      return (
                        <div className="col-lg-6" key={objectiveId}>
                          <Card className="employee-objectives-card h-100">
                            <Card.Body>
                              <div className="d-flex align-items-start justify-content-between gap-3">
                                <div>
                                  <span className="employee-profile-caption">{objective.area || portal.profile.area}</span>
                                  <h3 className="h6 mt-1 mb-1">{objective.nombre}</h3>
                                  <div className="small text-muted">
                                    {`Indicador compartido · Prioridad ${objective.prioridad || 'media'}`}
                                  </div>
                                </div>
                                <div className="d-flex gap-2">
                                  <Button
                                    variant="outline-secondary"
                                    size="sm"
                                    aria-label={`Actualizar avance de ${objective.nombre}`}
                                    title="Editar indicador"
                                    onClick={() => openPersonalObjectiveForm(objective)}
                                    disabled={savingPersonalObjective}
                                  >
                                    <Pencil size={15} />
                                  </Button>
                                  <Button
                                    variant="outline-danger"
                                    size="sm"
                                    aria-label={`Eliminar ${objective.nombre}`}
                                    title="Eliminar"
                                    onClick={() => deletePersonalObjective(objective)}
                                    disabled={savingPersonalObjective}
                                  >
                                    <Trash2 size={15} />
                                  </Button>
                                </div>
                              </div>
                              <div className="d-flex justify-content-between small mt-3">
                                <span>Avance</span><strong>{progress}%</strong>
                              </div>
                              <div className="progress mt-2" role="progressbar" aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100">
                                <div className="progress-bar" style={{ width: `${progress}%` }} />
                              </div>
                              {objective.descripcion && <p className="small text-muted mb-0 mt-3">{objective.descripcion}</p>}
                              {objective.tasks?.length > 0 && (
                                <ul className="small text-muted mt-2 mb-0">
                                  {objective.tasks.map((task, index) => <li key={`${objectiveId}-task-${index}`}>{task}</li>)}
                                </ul>
                              )}
                              <details className="employee-objective-history mt-3">
                                <summary>Historial de avance ({history.length})</summary>
                                {history.length ? (
                                  <ol className="mb-0 mt-2 ps-3">
                                    {history.map((entry, index) => (
                                      <li key={`${objectiveId}-history-${entry._id || index}`}>
                                        <strong>{entry.progreso}%</strong>
                                        <span> · {formatProgressTimestamp(entry.registradoEn)}</span>
                                        {entry.registradoPor && <span> · {entry.registradoPor === 'organizador' ? 'Organizador' : 'Colaborador'}</span>}
                                        {entry.nota && <div>{entry.nota}</div>}
                                      </li>
                                    ))}
                                  </ol>
                                ) : (
                                  <p className="small text-muted mt-2 mb-0">El historial se registrará a partir del próximo avance.</p>
                                )}
                              </details>
                            </Card.Body>
                          </Card>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="employee-empty-state">
                  <div className="employee-empty-icon"><Target size={21} /></div>
                  <div><strong>Tu plan está listo para comenzar</strong><p>Agrega un indicador propio o consulta aquí los que te asigne la organización.</p></div>
                </div>
              )}
            </section>}

            {!assignmentPending && activeEmployeeSection === 'agenda' && <section id="employee-personal-meetings" className="employee-meetings-section mb-4">
              <div className="employee-section-heading mb-3">
                <div className="employee-section-icon employee-section-icon-personal"><CalendarDays size={19} /></div>
                <div className="flex-grow-1">
                  <span className="employee-profile-caption">MI AGENDA PERSONAL</span>
                  <h2>Reuniones personales</h2>
                  <p>Consulta tus registros y las invitaciones personales que recibes.</p>
                </div>
                <Button
                  variant="primary"
                  className="employee-add-meeting-button"
                  onClick={() => openPersonalMeetingForm()}
                  disabled={savingPersonalMeeting}
                >
                  <Plus size={17} /><span>Agregar reunión</span>
                </Button>
                <Badge bg="secondary" className="employee-count-badge">{personalRecords.length + personalMeetings.length}</Badge>
              </div>
              {personalMeetingError && <Alert variant="danger">{personalMeetingError}</Alert>}
              {personalRecords.length || personalMeetings.length ? (
                <div className="row g-3">
                  {sortedPersonalAgenda.map(meeting => (
                    meeting.employeeAgendaType === 'record'
                      ? renderPersonalRecord(meeting)
                      : renderMeeting(meeting)
                  ))}
                </div>
              ) : (
                <div className="employee-empty-state">
                  <div className="employee-empty-icon"><CalendarDays size={21} /></div>
                  <div><strong>Aún no tienes reuniones personales</strong><p>Agrega una a tu registro o aparecerá aquí cuando recibas una invitación personal.</p></div>
                </div>
              )}
            </section>}

            {!assignmentPending && activeEmployeeSection === 'company' && <section id="employee-company-meetings" className="employee-meetings-section mb-4">
              <div className="employee-section-heading mb-3">
                <div className="employee-section-icon"><Building2 size={19} /></div>
                <div className="flex-grow-1">
                  <span className="employee-profile-caption">AGENDA</span>
                  <h2>Reuniones de la empresa</h2>
                  <p>Próximas reuniones de tu área y de toda la empresa.</p>
                </div>
                <Badge bg="primary" className="employee-count-badge">{filteredCompanyMeetings.length}</Badge>
              </div>
              <div className="employee-meeting-date-filter mb-3">
                <Form.Group className="employee-meeting-date-control">
                  <Form.Label htmlFor="company-meeting-date">Buscar reuniones por fecha</Form.Label>
                  <Form.Control
                    id="company-meeting-date"
                    type="date"
                    value={companyMeetingDate}
                    onChange={event => setCompanyMeetingDate(event.target.value)}
                  />
                </Form.Group>
                {companyMeetingDate && (
                  <Button type="button" variant="outline-secondary" size="sm" onClick={() => setCompanyMeetingDate('')}>
                    Limpiar fecha
                  </Button>
                )}
              </div>
              {companyMeetings.length ? (
                filteredCompanyMeetings.length ? (
                  <div className="row g-3">{sortedFilteredCompanyMeetings.map(meeting => renderMeeting(meeting, true))}</div>
                ) : (
                  <div className="employee-empty-state">
                    <div className="employee-empty-icon"><CalendarDays size={21} /></div>
                    <div><strong>No hay reuniones en esa fecha</strong><p>Prueba otra fecha o limpia el filtro.</p></div>
                  </div>
                )
              ) : (
                <div className="employee-empty-state">
                  <div className="employee-empty-icon"><CalendarDays size={21} /></div>
                  <div><strong>Todo al día</strong><p>No tienes reuniones próximas de empresa.</p></div>
                </div>
              )}
            </section>}

            {!assignmentPending && canManageTeam && activeEmployeeSection === 'agreements' && (
              <section id="employee-agreement-ledger" className="employee-meetings-section mb-4">
                <div className="employee-section-heading mb-3">
                  <div className="employee-section-icon"><ClipboardList size={19} /></div>
                  <div className="flex-grow-1">
                    <span className="employee-profile-caption">SEGUIMIENTO</span>
                    <h2>Bitácora de acuerdos</h2>
                    <p>Acuerdos de tus áreas y subáreas asignadas, con historial de cambios.</p>
                  </div>
                </div>
                <AgreementLedger
                  agreements={employeeAgreementLedger}
                  loading={employeeAgreementLedgerLoading}
                  error={employeeAgreementLedgerError}
                  onUpdateStatus={updateEmployeeAgreementStatus}
                />
              </section>
            )}

          </>
        )}

        <Modal
          show={showPersonalMeetingForm}
          onHide={() => {
            if (!savingPersonalMeeting) setShowPersonalMeetingForm(false);
          }}
          centered
          scrollable
          className="employee-personal-meeting-modal"
        >
          <Form onSubmit={savePersonalMeeting}>
            <Modal.Header closeButton>
              <div>
                <span className="employee-profile-caption">MI REGISTRO PERSONAL</span>
                <Modal.Title className="mt-1">{personalMeetingDraft.id ? 'Editar reunión' : 'Agregar reunión'}</Modal.Title>
              </div>
            </Modal.Header>
            <Modal.Body>
              <Alert variant="info" className="small">
                Esta reunión solo aparecerá en tu registro personal. No se enviarán invitaciones ni se agregará al calendario de la empresa.
              </Alert>
              {personalMeetingError && <Alert variant="danger">{personalMeetingError}</Alert>}
              <Form.Group className="mb-3">
                <Form.Label>Nombre de la reunión</Form.Label>
                <Form.Control
                  autoFocus
                  maxLength={160}
                  value={personalMeetingDraft.titulo}
                  onChange={event => setPersonalMeetingDraft(current => ({ ...current, titulo: event.target.value }))}
                  placeholder="Ejemplo: Revisión de pendientes"
                  required
                  minLength={2}
                />
              </Form.Group>
              <div className="row g-3">
                <Form.Group className="col-md-7 mb-3">
                  <Form.Label>Fecha</Form.Label>
                  <Form.Control
                    type="date"
                    value={personalMeetingDraft.fecha}
                    onChange={event => setPersonalMeetingDraft(current => ({ ...current, fecha: event.target.value }))}
                    required
                  />
                </Form.Group>
                <Form.Group className="col-md-5 mb-3">
                  <Form.Label>Hora</Form.Label>
                  <Form.Control
                    type="time"
                    value={personalMeetingDraft.hora}
                    onChange={event => setPersonalMeetingDraft(current => ({ ...current, hora: event.target.value }))}
                    required
                  />
                </Form.Group>
              </div>
              <Form.Group className="mb-3">
                <Form.Label>Lugar <span className="text-muted">(opcional)</span></Form.Label>
                <Form.Control
                  maxLength={200}
                  value={personalMeetingDraft.lugar}
                  onChange={event => setPersonalMeetingDraft(current => ({ ...current, lugar: event.target.value }))}
                  placeholder="Sala, oficina o enlace"
                />
              </Form.Group>
              <Form.Group>
                <Form.Label>Notas <span className="text-muted">(opcional)</span></Form.Label>
                <Form.Control
                  as="textarea"
                  rows={3}
                  maxLength={3000}
                  value={personalMeetingDraft.notas}
                  onChange={event => setPersonalMeetingDraft(current => ({ ...current, notas: event.target.value }))}
                  placeholder="Anota el objetivo, temas o recordatorios"
                />
              </Form.Group>
            </Modal.Body>
            <Modal.Footer>
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => setShowPersonalMeetingForm(false)}
                disabled={savingPersonalMeeting}
              >
                <X size={16} /> Cancelar
              </Button>
              <Button type="submit" disabled={savingPersonalMeeting}>
                {savingPersonalMeeting
                  ? 'Guardando...'
                  : personalMeetingDraft.id ? 'Guardar cambios' : 'Guardar en mi registro'}
              </Button>
            </Modal.Footer>
          </Form>
        </Modal>

        <Modal
          show={showPersonalObjectiveForm}
          onHide={() => {
            if (!savingPersonalObjective) setShowPersonalObjectiveForm(false);
          }}
          centered
          scrollable
          className="employee-personal-meeting-modal"
        >
          <Form onSubmit={savePersonalObjective}>
            <Modal.Header closeButton>
              <div>
                <span className="employee-profile-caption">MI PLAN ESTRATÉGICO · {portal?.profile?.area || 'MI DEPARTAMENTO'}</span>
                <Modal.Title className="mt-1">
                  {personalObjectiveDraft.id ? 'Actualizar indicador' : 'Nuevo indicador personal'}
                </Modal.Title>
              </div>
            </Modal.Header>
            <Modal.Body>
              {personalObjectiveError && <Alert variant="danger">{personalObjectiveError}</Alert>}
              <Form.Group className="mb-3">
                <Form.Label>Nombre del indicador</Form.Label>
                <Form.Control
                  autoFocus
                  maxLength={160}
                  minLength={2}
                  required
                  value={personalObjectiveDraft.nombre}
                  onChange={event => setPersonalObjectiveDraft(current => ({ ...current, nombre: event.target.value }))}
                  placeholder="Ejemplo: Completar reportes mensuales"
                />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label>Descripción <span className="text-muted">(opcional)</span></Form.Label>
                <Form.Control
                  as="textarea"
                  rows={2}
                  maxLength={1000}
                  value={personalObjectiveDraft.descripcion}
                  onChange={event => setPersonalObjectiveDraft(current => ({ ...current, descripcion: event.target.value }))}
                />
              </Form.Group>
              <div className="row g-3">
                <Form.Group className="col-md-6 mb-3">
                  <Form.Label>Prioridad</Form.Label>
                  <Form.Select
                    value={personalObjectiveDraft.prioridad}
                    onChange={event => setPersonalObjectiveDraft(current => ({ ...current, prioridad: event.target.value }))}
                  >
                    <option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option>
                  </Form.Select>
                </Form.Group>
                <Form.Group className="col-md-6 mb-3">
                  <Form.Label>Avance: {personalObjectiveDraft.progreso}%</Form.Label>
                  <Form.Range
                    min="0"
                    max="100"
                    step="1"
                    value={personalObjectiveDraft.progreso}
                    onChange={event => setPersonalObjectiveDraft(current => ({ ...current, progreso: Number(event.target.value) }))}
                  />
                </Form.Group>
              </div>
              <Form.Group className="mb-3">
                <Form.Label>Nota del avance <span className="text-muted">(opcional)</span></Form.Label>
                <Form.Control
                  as="textarea"
                  rows={2}
                  maxLength={500}
                  value={personalObjectiveDraft.notaAvance}
                  onChange={event => setPersonalObjectiveDraft(current => ({ ...current, notaAvance: event.target.value }))}
                  placeholder="Describe qué cambió o qué se logró desde el último registro"
                />
              </Form.Group>
              <Form.Group>
                <Form.Label>Pasos a seguir <span className="text-muted">(uno por línea, opcional)</span></Form.Label>
                <Form.Control
                  as="textarea"
                  rows={3}
                  maxLength={6000}
                  value={personalObjectiveDraft.tasks}
                  onChange={event => setPersonalObjectiveDraft(current => ({ ...current, tasks: event.target.value }))}
                />
              </Form.Group>
            </Modal.Body>
            <Modal.Footer>
              <Button type="button" variant="outline-secondary" onClick={() => setShowPersonalObjectiveForm(false)} disabled={savingPersonalObjective}>
                <X size={16} /> Cancelar
              </Button>
              <Button type="submit" disabled={savingPersonalObjective}>
                {savingPersonalObjective ? 'Guardando...' : 'Guardar indicador'}
              </Button>
            </Modal.Footer>
          </Form>
        </Modal>

        <Modal
          show={showPersonalStrategyForm}
          onHide={() => {
            if (!savingPersonalStrategy) setShowPersonalStrategyForm(false);
          }}
          centered
          size="lg"
          scrollable
          className="employee-personal-meeting-modal"
        >
          <Form onSubmit={savePersonalStrategy}>
            <Modal.Header closeButton>
              <div>
                <span className="employee-profile-caption">MI PLAN PERSONAL</span>
                <Modal.Title className="mt-1">Misión, visión y FODA</Modal.Title>
              </div>
            </Modal.Header>
            <Modal.Body>
              <Alert variant="info">
                Este plan es tuyo. No cambia la información estratégica de la empresa.
              </Alert>
              {personalStrategyError && <Alert variant="danger">{personalStrategyError}</Alert>}
              <div className="row g-3">
                <Form.Group className="col-md-6">
                  <Form.Label>Mi misión</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={3}
                    maxLength={3000}
                    value={personalStrategyDraft.misionPersonal}
                    onChange={event => setPersonalStrategyDraft(current => ({ ...current, misionPersonal: event.target.value }))}
                    placeholder="¿Qué propósito guía tu trabajo?"
                  />
                </Form.Group>
                <Form.Group className="col-md-6">
                  <Form.Label>Mi visión</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={3}
                    maxLength={3000}
                    value={personalStrategyDraft.visionPersonal}
                    onChange={event => setPersonalStrategyDraft(current => ({ ...current, visionPersonal: event.target.value }))}
                    placeholder="¿Qué quieres lograr a futuro?"
                  />
                </Form.Group>
                {[
                  ['valoresPersonales', 'Mis valores'],
                  ['estrategiasPersonales', 'Mis estrategias'],
                  ['metasPersonales', 'Mis metas']
                ].map(([field, label]) => (
                  <Form.Group className="col-md-4" key={field}>
                    <Form.Label>{label} <span className="text-muted">(uno por línea)</span></Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={4}
                      maxLength={6000}
                      value={personalStrategyDraft[field]}
                      onChange={event => setPersonalStrategyDraft(current => ({ ...current, [field]: event.target.value }))}
                    />
                  </Form.Group>
                ))}
                <div className="col-12"><h3 className="h6 mb-0">Mi análisis FODA</h3></div>
                {[
                  ['fortalezas', 'Fortalezas'],
                  ['debilidades', 'Debilidades'],
                  ['oportunidades', 'Oportunidades'],
                  ['amenazas', 'Amenazas']
                ].map(([field, label]) => (
                  <Form.Group className="col-md-6" key={field}>
                    <Form.Label>{label} <span className="text-muted">(uno por línea)</span></Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={3}
                      maxLength={6000}
                      value={personalStrategyDraft[field]}
                      onChange={event => setPersonalStrategyDraft(current => ({ ...current, [field]: event.target.value }))}
                    />
                  </Form.Group>
                ))}
                {portal?.profile?.esJefeDepartamento && (
                  <Form.Group className="col-md-6">
                    <Form.Label>Personas a mi cargo</Form.Label>
                    <Form.Control
                      type="number"
                      min="0"
                      max="100000"
                      step="1"
                      value={personalStrategyDraft.trabajadoresACargo}
                      onChange={event => setPersonalStrategyDraft(current => ({
                        ...current,
                        trabajadoresACargo: Number(event.target.value) || 0
                      }))}
                    />
                  </Form.Group>
                )}
              </div>
            </Modal.Body>
            <Modal.Footer>
              <Button type="button" variant="outline-secondary" onClick={() => setShowPersonalStrategyForm(false)} disabled={savingPersonalStrategy}>
                Cancelar
              </Button>
              <Button type="submit" disabled={savingPersonalStrategy}>
                {savingPersonalStrategy ? 'Guardando...' : 'Guardar mi plan'}
              </Button>
            </Modal.Footer>
          </Form>
        </Modal>

        <Modal
          show={Boolean(portal && showProfileForm)}
          centered
          backdrop={profileNeedsCompletion ? 'static' : true}
          keyboard={!profileNeedsCompletion}
          onHide={() => setEditingProfile(false)}
          scrollable
        >
          <Modal.Header>
            <Modal.Title>{profileNeedsCompletion ? 'Completa tu perfil para continuar' : 'Editar mis datos'}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {profileNeedsCompletion ? (
              <Alert variant="warning">
                <strong>Falta completar información de tu cuenta.</strong>
                <div className="mt-1">
                  Para continuar, completa: {missingProfileFields.length
                    ? missingProfileFields.join(', ')
                    : 'los datos de tu puesto, área y responsabilidad de jefatura'}.
                </div>
              </Alert>
            ) : (
              <p className="text-muted">
                Tu cuenta está vinculada a {portal?.empresa?.nombre}. Actualiza los datos que necesites.
              </p>
            )}
            {profileNeedsCompletion && (
              <p className="text-muted">
                Completa los campos pendientes para consultar tus reuniones y la información correspondiente a tu área.
              </p>
            )}
            {error && <Alert variant="danger">{error}</Alert>}
            <Form id="employee-profile-form" onSubmit={saveEmployeeProfile}>
              <Form.Group className="mb-3">
                <Form.Label>Nombre completo</Form.Label>
                <Form.Control value={profileForm.nombre || portal?.profile?.nombre || ''} onChange={event => setProfileForm(current => ({ ...current, nombre: event.target.value }))} required />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label>Rol</Form.Label>
                <Form.Select value={profileForm.rol} onChange={event => setProfileForm(current => ({ ...current, rol: event.target.value }))} required>
                  <option value="">Selecciona tu rol</option>
                  <option value="trabajador">Trabajador</option>
                  <option value="directivo">Directivo</option>
                </Form.Select>
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label>Área o departamento</Form.Label>
                <Form.Select value={profileForm.area} onChange={event => setProfileForm(current => ({ ...current, area: event.target.value, subarea: '' }))} required={profileForm.jefatura !== 'empresa'}>
                  <option value="">{profileForm.jefatura === 'empresa' ? 'Dirección de empresa (sin área específica)' : 'Selecciona tu área'}</option>
                  {employeeDepartments.map(area => <option key={area} value={area}>{area}</option>)}
                </Form.Select>
              </Form.Group>
              {profileForm.jefatura !== 'empresa' && (
                <Form.Group className="mb-3">
                  <Form.Label>Subárea (si perteneces a una)</Form.Label>
                  <Form.Select
                    value={profileForm.subarea}
                    onChange={event => setProfileForm(current => ({ ...current, subarea: event.target.value }))}
                    disabled={!profileForm.area}
                  >
                    <option value="">No pertenezco a una subárea</option>
                    {subareasForArea(profileForm.area).map(subarea => (
                      <option key={subarea} value={subarea}>{subarea}</option>
                    ))}
                  </Form.Select>
                  {profileForm.area && !subareasForArea(profileForm.area).length && (
                    <Form.Text className="text-muted">Si tu área tiene subáreas, pide al organizador que las registre en Configuración → Empresa → Colaboradores y directivos.</Form.Text>
                  )}
                </Form.Group>
              )}
              <Form.Group className="mb-3">
                <Form.Label>Responsabilidad de jefatura</Form.Label>
                <Form.Select
                  value={profileForm.jefatura}
                  onChange={event => setProfileForm(current => ({
                    ...current,
                    jefatura: event.target.value,
                    rol: ['departamento', 'empresa'].includes(event.target.value) ? 'directivo' : current.rol
                  }))}
                  required
                >
                  <option value="">Selecciona una opción</option>
                  <option value="ninguna">No soy jefe</option>
                  <option value="departamento">Soy jefe de un departamento</option>
                  <option value="empresa">Soy jefe de la empresa</option>
                </Form.Select>
              </Form.Group>
              {profileForm.rol === 'directivo' && (
                <>
                  <Form.Group className="mb-3">
                    <Form.Label>Teléfono de contacto (opcional)</Form.Label>
                    <Form.Control value={profileForm.telefono} onChange={event => setProfileForm(current => ({ ...current, telefono: event.target.value }))} />
                  </Form.Group>
                  <Form.Group className="mb-3">
                    <Form.Label>Trabajadores a cargo (opcional)</Form.Label>
                    <Form.Control
                      type="number"
                      min="0"
                      value={profileForm.trabajadoresACargo}
                      onChange={event => setProfileForm(current => ({ ...current, trabajadoresACargo: Number(event.target.value) || 0 }))}
                    />
                  </Form.Group>
                  <Form.Check className="mb-3" label="También dirijo subáreas" checked={profileForm.dirigeSubareas} onChange={event => setProfileForm(current => ({ ...current, dirigeSubareas: event.target.checked }))} />
                  {profileForm.dirigeSubareas && (
                    <Form.Group className="mb-3">
                      <Form.Label>Subáreas a mi cargo (una por línea)</Form.Label>
                      <Form.Control as="textarea" rows={3} value={profileForm.subareas} onChange={event => setProfileForm(current => ({ ...current, subareas: event.target.value }))} required />
                    </Form.Group>
                  )}
                </>
              )}
              {!employeeDepartments.length && profileForm.jefatura !== 'empresa' && (
                <div className="small text-danger">La empresa no tiene áreas registradas; solicita al organizador que las agregue.</div>
              )}
            </Form>
          </Modal.Body>
          <Modal.Footer>
            {editingProfile && !profileNeedsCompletion && (
              <Button type="button" variant="secondary" onClick={() => setEditingProfile(false)} disabled={loading}>
                Cancelar
              </Button>
            )}
            <Button
              type="submit"
              form="employee-profile-form"
              disabled={loading || (!employeeDepartments.length && profileForm.jefatura !== 'empresa')}
            >
              {loading ? 'Guardando...' : profileNeedsCompletion ? 'Guardar y continuar' : 'Guardar cambios'}
            </Button>
          </Modal.Footer>
        </Modal>
      </Container>
    </div>
  );
};

export default EmployeePortal;
