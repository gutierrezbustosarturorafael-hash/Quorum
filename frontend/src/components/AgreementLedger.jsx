import React, { useMemo, useState } from 'react';
import { Alert, Badge, Form, Spinner, Table } from 'react-bootstrap';

const agreementStatusLabels = {
  pendiente: 'Pendiente',
  'en-proceso': 'En proceso',
  completado: 'Completado'
};

const historyActionLabels = {
  creado: 'Acuerdo registrado',
  estado: 'Estado actualizado',
  archivado: 'Acuerdo archivado',
  reactivado: 'Acuerdo reactivado'
};

const formatTimestamp = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Fecha no disponible'
    : date.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
};

const AgreementLedger = ({ agreements = [], loading = false, error = '', onUpdateStatus }) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [areaFilter, setAreaFilter] = useState('todas');
  const [showOverdueOnly, setShowOverdueOnly] = useState(false);
  const areas = useMemo(() => [...new Set(agreements.flatMap(agreement => agreement.areas || []))]
    .sort((first, second) => first.localeCompare(second, 'es')), [agreements]);
  const today = new Date().toISOString().slice(0, 10);
  const filteredAgreements = agreements.filter(agreement => {
    const text = [
      agreement.descripcion,
      agreement.responsable,
      agreement.reunionTitulo,
      agreement.seguimientoTitulo,
      ...(agreement.areas || [])
    ].join(' ').toLocaleLowerCase('es');
    const overdue = agreement.activo !== false
      && agreement.estado !== 'completado'
      && agreement.fechaCompromiso
      && agreement.fechaCompromiso < today;
    return (!query || text.includes(query.trim().toLocaleLowerCase('es')))
      && (statusFilter === 'todos'
        || (statusFilter === 'archivado' ? agreement.activo === false : agreement.estado === statusFilter))
      && (areaFilter === 'todas' || (agreement.areas || []).includes(areaFilter))
      && (!showOverdueOnly || overdue);
  });
  const overdueCount = agreements.filter(agreement =>
    agreement.activo !== false
    && agreement.estado !== 'completado'
    && agreement.fechaCompromiso
    && agreement.fechaCompromiso < today
  ).length;

  return (
    <section aria-label="Bitácora de acuerdos">
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
        <Badge bg="secondary">{agreements.length} acuerdos</Badge>
        <Badge bg="danger">{overdueCount} vencidos</Badge>
      </div>
      <div className="row g-2 mb-3">
        <Form.Group className="col-md-5">
          <Form.Label htmlFor="agreement-ledger-search">Buscar acuerdo, reunión o responsable</Form.Label>
          <Form.Control
            id="agreement-ledger-search"
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </Form.Group>
        <Form.Group className="col-md-3">
          <Form.Label htmlFor="agreement-ledger-status">Estado</Form.Label>
          <Form.Select id="agreement-ledger-status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
            <option value="todos">Todos</option>
            <option value="pendiente">Pendiente</option>
            <option value="en-proceso">En proceso</option>
            <option value="completado">Completado</option>
            <option value="archivado">Archivado</option>
          </Form.Select>
        </Form.Group>
        <Form.Group className="col-md-3">
          <Form.Label htmlFor="agreement-ledger-area">Área</Form.Label>
          <Form.Select id="agreement-ledger-area" value={areaFilter} onChange={event => setAreaFilter(event.target.value)}>
            <option value="todas">Todas</option>
            {areas.map(area => <option key={area} value={area}>{area}</option>)}
          </Form.Select>
        </Form.Group>
        <Form.Group className="col-md-1 d-flex align-items-end">
          <Form.Check
            id="agreement-ledger-overdue"
            type="checkbox"
            label="Vencidos"
            checked={showOverdueOnly}
            onChange={event => setShowOverdueOnly(event.target.checked)}
          />
        </Form.Group>
      </div>
      {loading ? (
        <div className="text-center py-4"><Spinner animation="border" role="status" /></div>
      ) : filteredAgreements.length ? (
        <Table responsive hover className="align-middle">
          <thead>
            <tr>
              <th>Reunión</th>
              <th>Acuerdo</th>
              <th>Responsable</th>
              <th>Fecha compromiso</th>
              <th>Estado</th>
              <th>Historial</th>
            </tr>
          </thead>
          <tbody>
            {filteredAgreements.map(agreement => (
              <tr key={`${agreement.reunionId}:${agreement.seguimientoId || 'main'}:${agreement.acuerdoId}`}>
                <td>
                  <strong>{agreement.reunionTitulo}</strong>
                  {agreement.seguimientoTitulo && <div className="small text-muted">{agreement.seguimientoTitulo}</div>}
                  <div className="small text-muted">{agreement.fechaReunion} · {(agreement.areas || []).join(', ') || 'Sin área'}</div>
                </td>
                <td>{agreement.descripcion}</td>
                <td>{agreement.responsable || 'Sin responsable asignado'}</td>
                <td>
                  {agreement.fechaCompromiso || 'Sin fecha'}
                  {agreement.activo !== false
                    && agreement.estado !== 'completado'
                    && agreement.fechaCompromiso < today
                    && <Badge bg="danger" className="ms-2">Vencido</Badge>}
                </td>
                <td>
                  {agreement.activo === false ? (
                    <Badge bg="secondary">Archivado</Badge>
                  ) : (
                    <Form.Select
                      aria-label={`Estado del acuerdo: ${agreement.descripcion}`}
                      value={agreement.estado}
                      onChange={event => onUpdateStatus?.(agreement, event.target.value)}
                    >
                      {Object.entries(agreementStatusLabels).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </Form.Select>
                  )}
                </td>
                <td>
                  <details>
                    <summary>{agreement.historial?.length || 0} eventos</summary>
                    {agreement.historial?.length ? (
                      <ul className="small ps-3 mt-2 mb-0">
                        {agreement.historial.map(event => (
                          <li key={event._id || `${event.accion}-${event.registradoEn}`}>
                            <strong>{historyActionLabels[event.accion] || event.accion}</strong>
                            {' · '}{agreementStatusLabels[event.estado] || event.estado}
                            {' · '}{event.actorNombre || 'Sistema'}
                            {event.actorEmail && ` (${event.actorEmail})`}
                            {' · '}{formatTimestamp(event.registradoEn)}
                          </li>
                        ))}
                      </ul>
                    ) : <div className="small text-muted mt-2">Sin historial anterior.</div>}
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : error ? null : (
        <div className="text-muted py-4 text-center">
          {agreements.length ? 'No hay acuerdos que coincidan con los filtros.' : 'Todavía no hay acuerdos registrados.'}
        </div>
      )}
    </section>
  );
};

export default AgreementLedger;
