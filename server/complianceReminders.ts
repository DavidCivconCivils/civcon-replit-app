import { storage } from './storage';
import { sendEmail } from './email';

export async function checkAndSendExpiryReminders(): Promise<void> {
  try {
    console.log('Compliance reminder check: starting...');

    const expiringDocs = await storage.getExpiringDocuments(60);
    if (expiringDocs.length === 0) {
      console.log('Compliance reminder check: no documents expiring within 60 days.');
      return;
    }

    const userEmails = await storage.getAllUserEmails();
    if (userEmails.length === 0) {
      console.log('Compliance reminder check: no user emails found, skipping.');
      return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const docRows = expiringDocs.map(doc => {
      const expiry = new Date(doc.expiryDate);
      expiry.setHours(0, 0, 0, 0);
      const msPerDay = 1000 * 60 * 60 * 24;
      const daysRemaining = Math.round((expiry.getTime() - today.getTime()) / msPerDay);
      const expiryFormatted = expiry.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

      return `
        <tr>
          <td style="padding:8px;border:1px solid #ddd;"><strong>${doc.name}</strong></td>
          <td style="padding:8px;border:1px solid #ddd;">${doc.type || '-'}</td>
          <td style="padding:8px;border:1px solid #ddd;">${doc.policyNumber || '-'}</td>
          <td style="padding:8px;border:1px solid #ddd;">${doc.insurer || '-'}</td>
          <td style="padding:8px;border:1px solid #ddd;">${expiryFormatted}</td>
          <td style="padding:8px;border:1px solid #ddd;color:${daysRemaining <= 30 ? '#dc3545' : daysRemaining <= 60 ? '#fd7e14' : '#28a745'};font-weight:bold;">
            ${daysRemaining} day${daysRemaining !== 1 ? 's' : ''}
          </td>
        </tr>`;
    }).join('');

    const htmlBody = `
      <h2>Compliance Reminder: Insurance Documents Expiring Soon</h2>
      <p>The following insurance documents are expiring within the next 60 days. Please take action to renew them.</p>
      <table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:14px;">
        <thead>
          <tr style="background:#1a5276;color:#fff;">
            <th style="padding:8px;border:1px solid #ddd;text-align:left;">Document Name</th>
            <th style="padding:8px;border:1px solid #ddd;text-align:left;">Type</th>
            <th style="padding:8px;border:1px solid #ddd;text-align:left;">Policy Number</th>
            <th style="padding:8px;border:1px solid #ddd;text-align:left;">Insurer</th>
            <th style="padding:8px;border:1px solid #ddd;text-align:left;">Expiry Date</th>
            <th style="padding:8px;border:1px solid #ddd;text-align:left;">Days Remaining</th>
          </tr>
        </thead>
        <tbody>
          ${docRows}
        </tbody>
      </table>
      <p style="margin-top:16px;">Please log in to <strong>Civcon Office</strong> to manage these documents.</p>
      <p>Regards,<br>Civcon Office Compliance System</p>
    `;

    const textBody = expiringDocs.map(doc => {
      const expiry = new Date(doc.expiryDate);
      expiry.setHours(0, 0, 0, 0);
      const daysRemaining = Math.round((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      return `${doc.name} (${doc.type || 'N/A'}) - Policy: ${doc.policyNumber || 'N/A'} - Insurer: ${doc.insurer || 'N/A'} - Expires: ${doc.expiryDate} (${daysRemaining} days remaining)`;
    }).join('\n');

    const result = await sendEmail({
      to: 'procurement@civconcivils.co.uk',
      bcc: userEmails.join(','),
      subject: `Compliance Reminder: ${expiringDocs.length} Insurance Document${expiringDocs.length !== 1 ? 's' : ''} Expiring Soon`,
      text: `Compliance Reminder: The following insurance documents are expiring within 60 days:\n\n${textBody}`,
      html: htmlBody,
    });

    if (result.success) {
      console.log(`Compliance reminder check: email sent for ${expiringDocs.length} expiring document(s) to ${userEmails.length} user(s).`);
    } else {
      console.error('Compliance reminder check: failed to send email.', result.error);
    }
  } catch (error) {
    console.error('Compliance reminder check: unexpected error.', error);
  }
}

export function startReminderScheduler(): void {
  console.log('Compliance reminder scheduler started');
  checkAndSendExpiryReminders();
  setInterval(checkAndSendExpiryReminders, 86400000);
}
