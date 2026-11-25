import React, { useState, useEffect } from 'react';
import { Row, Col, Card, Button, Form, Alert } from 'react-bootstrap';
import ApiService from '../services/apiService';

const getCompanyFormData = company => ({
  nombre: company?.nombre || '',
  tipoPersona: company?.tipoPersona || 'fisica',
  razonSocial: company?.razonSocial || '',
  rfc: company?.rfc || '',
  domicilioFiscal: company?.domicilioFiscal || '',
  regimenFiscal: company?.regimenFiscal || '',
  representanteLegal: company?.representanteLegal || '',
  telefonoContacto: company?.telefonoContacto || '',
  mision: company?.mision || '',
  vision: company?.vision || '',
  valores: company?.valores || [],
  estrategias: company?.estrategias || [],
  metas: company?.metas || [],
  indicadores: company?.indicadores || [],
  departamentos: company?.departamentos || []
});

const CompanyInfo = ({ companyData, setCompanyData, fodaData, setFodaData, initialEditing = false }) => {
  const [editing, setEditing] = useState(initialEditing);
  const [loading, setLoading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [formData, setFormData] = useState(() => getCompanyFormData(companyData));

  const [fodaForm, setFodaForm] = useState({
    fortalezas: fodaData?.fortalezas || [],
    debilidades: fodaData?.debilidades || [],
    oportunidades: fodaData?.oportunidades || [],
    amenazas: fodaData?.amenazas || []
  });

  useEffect(() => {
    setFodaForm({
      fortalezas: fodaData?.fortalezas || [],
      debilidades: fodaData?.debilidades || [],
      oportunidades: fodaData?.oportunidades || [],
      amenazas: fodaData?.amenazas || []
    });
  }, [fodaData]);

  useEffect(() => {
    setEditing(initialEditing);
  }, [initialEditing]);

  useEffect(() => {
    if (companyData) {
      setFormData(getCompanyFormData(companyData));
    }
  }, [companyData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setShowSuccess(false);

    try {
      const updatedCompany = { ...formData, foda: fodaForm };

      const response = await ApiService.updateEmpresa(updatedCompany);

      if (response.success) {
        if (response.empresaCompleta) {
          setCompanyData(current => ({
            ...current,
            ...response.empresaCompleta.empresa,
            empleados: response.empresaCompleta.empleados || current.empleados,
            smtpConvocatorias: current.smtpConvocatorias
          }));
          setFodaData(response.empresaCompleta.foda);
        } else {
          setCompanyData(current => ({
            ...current,
            ...updatedCompany,
            smtpConvocatorias: current.smtpConvocatorias
          }));
        }
        setShowSuccess(true);
        setTimeout(() => setShowSuccess(false), 4000);
        setEditing(false);
      } else {
        alert('No se guardaron los cambios. ' + (response.message || 'Inténtalo de nuevo.'));
      }
    } catch (error) {
      console.error('Error al guardar:', error);
      alert('No se guardaron los datos. ' + (error.message || 'Inténtalo de nuevo.'));
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleFodaChange = (e) => {
    const { name, value } = e.target;
    setFodaForm(prev => ({ ...prev, [name]: value.split('\n').filter(item => item.trim()) }));
  };

  const handleArrayChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value.split('\n').filter(item => item.trim()) }));
  };

  const sections = [
    { key: 'valores', label: 'Valores' },
    { key: 'estrategias', label: 'Estrategias' },
    { key: 'metas', label: 'Metas' },
    { key: 'indicadores', label: 'Indicadores' },
    { key: 'departamentos', label: 'Departamentos' }
  ];

  const fodaSections = [
    { key: 'fortalezas', label: 'Fortalezas' },
    { key: 'debilidades', label: 'Debilidades' },
    { key: 'oportunidades', label: 'Oportunidades' },
    { key: 'amenazas', label: 'Amenazas' }
  ];

  if (!companyData) {
    return (
      <div className="text-center p-5">
        <p className="text-muted">No hay datos de la empresa registrados</p>
      </div>
    );
  }

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4">
        <h2 className="h4 mb-0">Informacion de la Empresa</h2>
        <div className="d-flex gap-2">
          {!editing && (
            <Button
              variant="primary"
              onClick={() => setEditing(true)}
              disabled={loading}
            >
              Editar
            </Button>
          )}
          {editing && (
            <Button
              variant="outline-secondary"
              onClick={() => {
                setEditing(false);
                setFormData(getCompanyFormData(companyData));
                setFodaForm({
                  fortalezas: fodaData?.fortalezas || [],
                  debilidades: fodaData?.debilidades || [],
                  oportunidades: fodaData?.oportunidades || [],
                  amenazas: fodaData?.amenazas || []
                });
              }}
            >
              Cancelar
            </Button>
          )}
        </div>
      </div>

      {showSuccess && (
        <Alert variant="success" className="mb-3">
          Datos guardados.
        </Alert>
      )}

      {editing ? (
        <Form onSubmit={handleSubmit}>
          <Card className="mb-3">
            <Card.Header>
              <h3 className="h6 mb-0">Datos generales</h3>
            </Card.Header>
            <Card.Body>
              <Row>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>Nombre de la empresa *</Form.Label>
                    <Form.Control
                      type="text"
                      name="nombre"
                      value={formData.nombre}
                      onChange={handleChange}
                      maxLength={160}
                      required
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>Misión *</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={3}
                      name="mision"
                      value={formData.mision}
                      onChange={handleChange}
                      required
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>Visión *</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={3}
                      name="vision"
                      value={formData.vision}
                      onChange={handleChange}
                      required
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          <Card className="mb-3">
            <Card.Header>
              <h3 className="h6 mb-0">Datos legales y de contacto</h3>
            </Card.Header>
            <Card.Body>
              <Row>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>Tipo de persona *</Form.Label>
                    <Form.Select
                      name="tipoPersona"
                      value={formData.tipoPersona}
                      onChange={handleChange}
                      required
                    >
                      <option value="fisica">Persona física</option>
                      <option value="moral">Persona moral</option>
                    </Form.Select>
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>Razón social *</Form.Label>
                    <Form.Control
                      type="text"
                      name="razonSocial"
                      value={formData.razonSocial}
                      onChange={handleChange}
                      maxLength={200}
                      required
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>RFC *</Form.Label>
                    <Form.Control
                      type="text"
                      name="rfc"
                      value={formData.rfc}
                      onChange={handleChange}
                      maxLength={13}
                      pattern="[A-Za-zÑñ&]{3,4}[0-9]{6}[A-Za-z0-9]{3}"
                      required
                    />
                  </Form.Group>
                </Col>
                <Col md={12}>
                  <Form.Group className="mb-3">
                    <Form.Label>Domicilio fiscal *</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={2}
                      name="domicilioFiscal"
                      value={formData.domicilioFiscal}
                      onChange={handleChange}
                      maxLength={500}
                      required
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>Régimen fiscal *</Form.Label>
                    <Form.Control
                      type="text"
                      name="regimenFiscal"
                      value={formData.regimenFiscal}
                      onChange={handleChange}
                      maxLength={160}
                      required
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>Representante legal *</Form.Label>
                    <Form.Control
                      type="text"
                      name="representanteLegal"
                      value={formData.representanteLegal}
                      onChange={handleChange}
                      maxLength={160}
                      required
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3 mb-md-0">
                    <Form.Label>Teléfono de contacto *</Form.Label>
                    <Form.Control
                      type="tel"
                      name="telefonoContacto"
                      value={formData.telefonoContacto}
                      onChange={handleChange}
                      maxLength={20}
                      pattern="[0-9+() -]{8,20}"
                      required
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          <Card className="mb-3">
            <Card.Header>
              <h3 className="h6 mb-0">Planeación estratégica</h3>
            </Card.Header>
            <Card.Body>
              <Row>
                {sections.map(section => (
                  <Col key={section.key} md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>{section.label} (uno por línea)</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={4}
                        value={formData[section.key].join('\n')}
                        onChange={(e) => handleArrayChange(section.key, e.target.value)}
                      />
                    </Form.Group>
                  </Col>
                ))}
              </Row>
            </Card.Body>
          </Card>

          <Card className="mb-3">
            <Card.Header>
              <h3 className="h6 mb-0">Análisis FODA</h3>
            </Card.Header>
            <Card.Body>
              <Row>
                {fodaSections.map(section => (
                  <Col key={section.key} md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>{section.label} (uno por línea)</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={3}
                        name={section.key}
                        value={fodaForm[section.key].join('\n')}
                        onChange={handleFodaChange}
                      />
                    </Form.Group>
                  </Col>
                ))}
              </Row>
            </Card.Body>
          </Card>

          <div className="d-flex justify-content-end mt-3">
            <Button type="submit" variant="success" disabled={loading} size="lg">
              {loading ? 'Guardando...' : 'Guardar cambios'}
            </Button>
          </div>
        </Form>
      ) : (
        <>
          <Row>
            {[
              { key: 'nombre', label: 'Nombre', value: companyData.nombre },
              { key: 'mision', label: 'Misión', value: companyData.mision },
              { key: 'vision', label: 'Visión', value: companyData.vision }
            ].map(item => (
              <Col key={item.key} md={4} className="mb-3">
                <Card className="h-100">
                  <Card.Body>
                    <div className="text-muted small text-uppercase">{item.label}</div>
                    <div className="fw-semibold mt-1">{item.value || 'Sin registrar'}</div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>

          <Card className="mb-3">
            <Card.Header>
              <h3 className="h6 mb-0">Datos legales y de contacto</h3>
            </Card.Header>
            <Card.Body>
              <Row>
                {[
                  { key: 'tipoPersona', label: 'Tipo de persona', value: companyData.tipoPersona === 'moral' ? 'Persona moral' : 'Persona física' },
                  { key: 'razonSocial', label: 'Razón social', value: companyData.razonSocial },
                  { key: 'rfc', label: 'RFC', value: companyData.rfc },
                  { key: 'domicilioFiscal', label: 'Domicilio fiscal', value: companyData.domicilioFiscal },
                  { key: 'regimenFiscal', label: 'Régimen fiscal', value: companyData.regimenFiscal },
                  { key: 'representanteLegal', label: 'Representante legal', value: companyData.representanteLegal },
                  { key: 'telefonoContacto', label: 'Teléfono de contacto', value: companyData.telefonoContacto }
                ].map(item => (
                  <Col key={item.key} md={6} className="mb-3">
                    <div className="text-muted small text-uppercase">{item.label}</div>
                    <div className="fw-semibold mt-1">{item.value || 'Sin registrar'}</div>
                  </Col>
                ))}
              </Row>
            </Card.Body>
          </Card>

          <Row>
          {sections.map(section => (
            <Col key={section.key} md={4} className="mb-3">
              <Card className="h-100">
                <Card.Body>
                  <div className="text-muted small text-uppercase">{section.label}</div>
                  <ul className="list-unstyled small mt-1 mb-0">
                    {companyData[section.key]?.map((item, idx) => (
                      <li key={idx} className="border-bottom py-1">{item}</li>
                    )) || <li className="text-muted">Sin datos</li>}
                  </ul>
                </Card.Body>
              </Card>
            </Col>
          ))}
          </Row>
        </>
      )}

    </div>
  );
};

export default CompanyInfo;