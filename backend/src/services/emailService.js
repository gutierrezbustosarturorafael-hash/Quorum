const nodemailer = require('nodemailer');
const net = require('net');
const { domainToASCII } = require('url');

const escapeHtml = value => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

class EmailService {
  createTransporter(smtpConfig) {
    const providers = {
      gmail: { host: 'smtp.gmail.com', port: 465, secure: true },
      outlook: { host: 'smtp-mail.outlook.com', port: 587, secure: false }
    };
    const provider = smtpConfig?.provider === 'custom'
      ? {
        host: this.validateCustomSmtpHost(smtpConfig.host),
        port: Number(smtpConfig.port),
        secure: smtpConfig.secure
      }
      : providers[smtpConfig?.provider];
    if (!provider || !smtpConfig.email || !smtpConfig.password) {
      const error = new Error('Configura el proveedor SMTP, el correo y la contraseña de acceso.');
      error.statusCode = 400;
      throw error;
    }
    if (smtpConfig.provider === 'custom'
      && (![465, 587, 2525].includes(provider.port)
        || typeof provider.secure !== 'boolean'
        || (provider.port === 465) !== provider.secure)) {
      const error = new Error('Usa puerto 465 con SSL/TLS directo o puerto 587/2525 con STARTTLS.');
      error.statusCode = 400;
      throw error;
    }
    return nodemailer.createTransport({
      ...provider,
      requireTLS: !provider.secure,
      allowInternalNetworkInterfaces: false,
      auth: {
        user: smtpConfig.email,
        pass: smtpConfig.provider === 'custom'
          ? smtpConfig.password
          : smtpConfig.password.replace(/\s+/g, '')
      },
      tls: { rejectUnauthorized: true },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000
    });
  }

  validateCustomSmtpHost(host) {
    const normalizedHost = domainToASCII(String(host || '').trim().toLowerCase().replace(/\.$/, ''));
    const labels = normalizedHost.split('.');
    const isValidHostname = normalizedHost.length <= 253
      && labels.length >= 2
      && labels.every(label => label.length > 0
        && label.length <= 63
        && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label));
    const reservedSuffixes = ['localhost', 'local', 'internal', 'lan', 'home', 'test', 'invalid', 'example'];
    if (!normalizedHost || net.isIP(normalizedHost) || !isValidHostname
      || reservedSuffixes.some(suffix => normalizedHost === suffix || normalizedHost.endsWith(`.${suffix}`))) {
      const error = new Error('Ingresa el nombre público del servidor SMTP proporcionado por tu servicio de correo.');
      error.statusCode = 400;
      throw error;
    }
    return normalizedHost;
  }

  async verifySmtpCredentials(smtpConfig) {
    const connectionOptions = smtpConfig.provider === 'custom'
      ? [
        { port: 465, secure: true },
        { port: 587, secure: false },
        { port: 2525, secure: false }
      ]
      : [{}];
    let lastError;

    for (let index = 0; index < connectionOptions.length; index += 1) {
      let transporter;
      try {
        const options = { ...smtpConfig, ...connectionOptions[index] };
        transporter = this.createTransporter(options);
        await transporter.verify();
        return smtpConfig.provider === 'custom' ? connectionOptions[index] : {};
      } catch (error) {
        lastError = error;
        const canTryNextPort = smtpConfig.provider === 'custom'
          && index < connectionOptions.length - 1
          && ['ECONNECTION', 'ESOCKET', 'ETIMEDOUT', 'ECONNREFUSED', 'ENOTFOUND', 'ETLS'].includes(error.code)
          && ![530, 534, 535].includes(Number(error.responseCode));
        if (!canTryNextPort) throw error;
      } finally {
        transporter?.close();
      }
    }
    throw lastError;
  }

  getVerificationError(error) {
    const code = String(error?.code || '').toUpperCase();
    const responseCode = Number(error?.responseCode);
    if (code === 'EAUTH' || [530, 534, 535].includes(responseCode)) {
      return 'El servidor de correo rechazó el acceso. Comprueba el usuario y la contraseña SMTP; algunos proveedores requieren una contraseña de aplicación o habilitar SMTP autenticado.';
    }
    if (code === 'ENOTFOUND') {
      return 'No se pudo localizar el servicio de correo. Comprueba la conexión a Internet e inténtalo de nuevo.';
    }
    if (['ETIMEDOUT', 'ESOCKET', 'ECONNECTION', 'ECONNREFUSED'].includes(code)) {
      return 'No se pudo conectar con Gmail u Outlook. Comprueba la conexión a Internet e inténtalo de nuevo más tarde.';
    }
    if (responseCode >= 500) {
      return 'El servidor de correo rechazó la solicitud. Revisa la dirección y las credenciales SMTP.';
    }
    return 'No se pudo verificar el correo. Comprueba el servidor SMTP, el puerto, el cifrado y las credenciales.';
  }

  async sendEmail(to, subject, html, text, smtpConfig, senderName, attachments = []) {
    let transporter;
    try {
      const recipients = to.split(',').map(email => email.trim()).filter(Boolean);
      if (!recipients.length) {
        return { success: false, message: 'No hay correos válidos para enviar la convocatoria.' };
      }
      transporter = this.createTransporter(smtpConfig);
      const mailOptions = {
        from: {
          name: `${senderName} · Quorum`,
          address: smtpConfig.email
        },
        replyTo: smtpConfig.email,
        to: recipients.join(', '),
        subject,
        html: html || text || '',
        text: text || html || ''
      };
      if (attachments.length) mailOptions.attachments = attachments;

      const info = await transporter.sendMail(mailOptions);
      console.log('Correo enviado a:', recipients.length, 'destinatarios');
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error('Error enviando correo:', error.message);
      return {
        success: false,
        message: 'No se pudo enviar el correo. Comprueba que la cuenta siga activa y autorizada para enviar mensajes.'
      };
    } finally {
      transporter?.close();
    }
  }

  generateConvocatoria(meeting, empresaNombre, directivos) {
    const fecha = new Date(meeting.fecha);
    const fechaFormateada = fecha.toLocaleDateString('es-ES', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });

    const tipos = {
      general: 'Reunión',
      'check-in': 'Check-in Meeting',
      'exco': 'Exco Meeting (Comite Ejecutivo)',
      'wrap-up': 'Wrap-up Meeting',
      'one-to-one': 'One-to-One Meeting',
      'strategic': 'Strategic Meeting',
      'operational': 'Operational Meeting',
      'review': 'Review Meeting',
      'planning': 'Planning Meeting',
      'all-hands': 'All-Hands Meeting',
      'board': 'Board Meeting (Junta Directiva)',
      'emergency': 'Emergency Meeting',
      'training': 'Training Meeting'
    };

    const tipoLabel = tipos[meeting.tipoReunion] || meeting.tipoReunion;
    const convocatoriaImagenes = (meeting.convocatoriaImagenes || [])
      .filter(image => /^[a-f0-9]{32}@quorum\.local$/.test(String(image.cid || '')))
      .map(image => `
        <figure style="margin:15px 0;text-align:center;">
          <img src="cid:${escapeHtml(image.cid)}" alt="${escapeHtml(image.nombreArchivo)}" style="max-width:100%;height:auto;border-radius:6px;">
          <figcaption style="font-size:12px;color:#666;">${escapeHtml(image.nombreArchivo)}</figcaption>
        </figure>
      `)
      .join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head><style>
        body { font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto; }
        .header { background: #1a3a5c; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { padding: 20px; border: 1px solid #ddd; border-top: none; border-radius: 0 0 8px 8px; }
        .info-row { display: flex; padding: 8px 0; border-bottom: 1px solid #eee; }
        .info-label { font-weight: bold; width: 120px; color: #1a3a5c; }
        .info-value { flex: 1; }
        .footer { margin-top: 20px; padding-top: 20px; border-top: 1px solid #eee; font-size: 12px; color: #888; text-align: center; }
        .badge { background: #2a7aba; color: white; padding: 2px 10px; border-radius: 12px; font-size: 12px; display: inline-block; }
        .directivos-list { margin: 10px 0; padding-left: 20px; }
        .directivos-list li { padding: 4px 0; }
        .convocation-images { margin-top: 20px; }
      </style></head>
      <body>
        <div class="header">
          <h2 style="margin:0;">Convocatoria de Reunion</h2>
          <p style="margin:5px 0 0; opacity:0.8;">${escapeHtml(empresaNombre)}</p>
        </div>
        <div class="content">
          <h3 style="color:#1a3a5c;">${escapeHtml(meeting.titulo)}</h3>
          <p><span class="badge">${escapeHtml(tipoLabel)}</span></p>
          <div class="info-row"><span class="info-label">Fecha</span><span class="info-value">${escapeHtml(fechaFormateada)}</span></div>
          <div class="info-row"><span class="info-label">Hora</span><span class="info-value">${escapeHtml(meeting.hora)}</span></div>
          <div class="info-row"><span class="info-label">Duracion</span><span class="info-value">${escapeHtml(meeting.duracion || 'No especificada')}</span></div>
          <div class="info-row"><span class="info-label">Lugar</span><span class="info-value">${escapeHtml(meeting.lugar || 'No especificado')}</span></div>
          <div class="info-row"><span class="info-label">Coordinador</span><span class="info-value">${escapeHtml(meeting.coordinador || 'No especificado')}</span></div>
          ${meeting.objetivo ? `<div style="margin:15px 0;padding:15px;background:#f0f4f8;border-radius:6px;"><strong>Objetivo</strong><p style="margin:5px 0 0;">${escapeHtml(meeting.objetivo)}</p></div>` : ''}
          ${meeting.agenda && meeting.agenda.length > 0 ? `<div style="margin:15px 0;"><strong>Agenda</strong><ul style="margin:5px 0 0;padding-left:20px;">${meeting.agenda.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>` : ''}
          ${directivos && directivos.length > 0 ? `<div style="margin:15px 0;"><strong>Personas convocadas</strong><ul class="directivos-list">${directivos.map(d => `<li>${escapeHtml(d.nombre)}${d.area ? ` (${escapeHtml(d.area)})` : ''}${d.email ? ` · ${escapeHtml(d.email)}` : ''}</li>`).join('')}</ul></div>` : ''}
          ${convocatoriaImagenes ? `<div class="convocation-images"><strong>Imágenes de la convocatoria</strong>${convocatoriaImagenes}</div>` : ''}
          <div style="margin-top:20px;text-align:center;"><p style="font-size:14px;color:#666;">Por favor confirmar asistencia a la brevedad.</p></div>
          <div class="footer"><p>Este es un correo automatico generado por Quorum.</p><p>${new Date().toLocaleString()}</p></div>
        </div>
      </body>
      </html>
    `;

    const text = `CONVOCATORIA DE REUNION\n=======================\n\nEmpresa: ${empresaNombre}\nTitulo: ${meeting.titulo}\nTipo: ${tipoLabel}\n\nFecha: ${fechaFormateada}\nHora: ${meeting.hora}\nDuracion: ${meeting.duracion || 'No especificada'}\nLugar: ${meeting.lugar || 'No especificado'}\nCoordinador: ${meeting.coordinador || 'No especificado'}\n\n${meeting.objetivo ? 'Objetivo: ' + meeting.objetivo + '\n' : ''}${meeting.agenda && meeting.agenda.length > 0 ? 'Agenda:\n' + meeting.agenda.map(item => '  - ' + item).join('\n') + '\n' : ''}${convocatoriaImagenes ? 'Se incluyen imágenes de la convocatoria como adjuntos en línea.\n' : ''}${directivos && directivos.length > 0 ? 'Personas convocadas:\n' + directivos.map(d => '  - ' + d.nombre + (d.area ? ' (' + d.area + ')' : '') + (d.email ? ' <' + d.email + '>' : '')).join('\n') + '\n' : ''}---\nEste es un correo automatico generado por Quorum.\n${new Date().toLocaleString()}`;

    return { html, text };
  }

  async sendConvocatoria(meeting, empresaNombre, directivos, smtpConfig, attachments = []) {
    if (!directivos || directivos.length === 0) {
      return { success: false, message: 'No hay directivos para convocar' };
    }
    const emails = directivos.map(d => d.email).filter(Boolean);
    if (emails.length === 0) {
      return { success: false, message: 'No hay correos validos' };
    }
    const subject = `[SGE] Convocatoria: ${meeting.titulo}`;
    const { html, text } = this.generateConvocatoria(meeting, empresaNombre, directivos);
    return this.sendEmail(emails.join(','), subject, html, text, smtpConfig, empresaNombre, attachments);
  }
}

module.exports = new EmailService();