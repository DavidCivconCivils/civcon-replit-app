// Subcontractors, their certifications and insurance reminders.
import { type Express } from "express";
import { escapeHtml as htmlEscape } from "../htmlEscape";
import { storage, InUseError } from "../storage";
import { isAuthenticated } from "../auth";
import { insertSubcontractorSchema, insertSubcontractorCertificationSchema } from "@shared/schema";
import { ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { companyName, companyComplianceEmail } from "./shared";
import { requirePermission } from "../permissions";

export function registerSubcontractorsRoutes(app: Express) {
  // Subcontractor routes
  app.get('/api/subcontractors', isAuthenticated, requirePermission('subcontractors.view'), async (_req, res) => {
    try {
      const subcontractors = await storage.getSubcontractors();
      res.json(subcontractors);
    } catch (error) {
      console.error("Error fetching subcontractors:", error);
      res.status(500).json({ message: "Failed to fetch subcontractors" });
    }
  });
  app.get('/api/subcontractors/:id(\\d+)', isAuthenticated, requirePermission('subcontractors.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }
      
      const subcontractor = await storage.getSubcontractor(id);
      if (!subcontractor) {
        return res.status(404).json({ message: "Subcontractor not found" });
      }
      
      res.json(subcontractor);
    } catch (error) {
      console.error("Error fetching subcontractor:", error);
      res.status(500).json({ message: "Failed to fetch subcontractor" });
    }
  });
  app.post('/api/subcontractors', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      console.log("Received subcontractor data:", JSON.stringify(req.body, null, 2));
      const validatedData = insertSubcontractorSchema.parse(req.body);
      const subcontractor = await storage.createSubcontractor(validatedData);
      res.status(201).json(subcontractor);
    } catch (error) {
      if (error instanceof ZodError) {
        console.error("Subcontractor validation error:", error.errors);
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error creating subcontractor:", error);
      res.status(500).json({ message: "Failed to create subcontractor" });
    }
  });
  app.put('/api/subcontractors/:id(\\d+)', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }

      const validatedData = insertSubcontractorSchema.partial().parse(req.body);
      const subcontractor = await storage.updateSubcontractor(id, validatedData);

      if (!subcontractor) {
        return res.status(404).json({ message: "Subcontractor not found" });
      }

      res.json(subcontractor);
    } catch (error) {
      if (error instanceof ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error updating subcontractor:", error);
      res.status(500).json({ message: "Failed to update subcontractor" });
    }
  });
  app.delete('/api/subcontractors/:id(\\d+)', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }
      
      const deleted = await storage.deleteSubcontractor(id);
      
      if (!deleted) {
        return res.status(404).json({ message: "Subcontractor not found" });
      }
      
      res.status(204).end();
    } catch (error) {
      if (error instanceof InUseError) {
        return res.status(409).json({ message: error.message });
      }
      console.error("Error deleting subcontractor:", error);
      res.status(500).json({ message: "Failed to delete subcontractor" });
    }
  });
  // Subcontractor Certification routes
  app.get('/api/subcontractors/:id/certifications', isAuthenticated, requirePermission('subcontractors.view'), async (req, res) => {
    try {
      const subcontractorId = parseInt(req.params.id);
      if (isNaN(subcontractorId)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }
      
      const certifications = await storage.getSubcontractorCertifications(subcontractorId);
      res.json(certifications);
    } catch (error) {
      console.error("Error fetching certifications:", error);
      res.status(500).json({ message: "Failed to fetch certifications" });
    }
  });
  app.post('/api/subcontractors/:id/certifications', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const subcontractorId = parseInt(req.params.id);
      if (isNaN(subcontractorId)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }
      
      const certificationData = {
        ...req.body,
        subcontractorId
      };
      
      const validatedData = insertSubcontractorCertificationSchema.parse(certificationData);
      const certification = await storage.createSubcontractorCertification(validatedData);
      res.status(201).json(certification);
    } catch (error) {
      if (error instanceof ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error creating certification:", error);
      res.status(500).json({ message: "Failed to create certification" });
    }
  });
  app.put('/api/subcontractor-certifications/:id(\\d+)', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid certification ID" });
      }

      const validatedData = insertSubcontractorCertificationSchema.partial().parse(req.body);
      const certification = await storage.updateSubcontractorCertification(id, validatedData);

      if (!certification) {
        return res.status(404).json({ message: "Certification not found" });
      }

      res.json(certification);
    } catch (error) {
      if (error instanceof ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error updating certification:", error);
      res.status(500).json({ message: "Failed to update certification" });
    }
  });
  app.delete('/api/subcontractor-certifications/:id(\\d+)', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid certification ID" });
      }
      
      const success = await storage.deleteSubcontractorCertification(id);
      if (!success) {
        return res.status(404).json({ message: "Certification not found" });
      }
      
      res.sendStatus(204);
    } catch (error) {
      console.error("Error deleting certification:", error);
      res.status(500).json({ message: "Failed to delete certification" });
    }
  });
  // Add the route structure that the frontend expects
  app.delete('/api/subcontractors/:subcontractorId/certifications/:certificationId', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const subcontractorId = parseInt(req.params.subcontractorId);
      const certificationId = parseInt(req.params.certificationId);
      
      if (isNaN(subcontractorId) || isNaN(certificationId)) {
        return res.status(400).json({ message: "Invalid subcontractor or certification ID" });
      }
      
      // The certification must belong to the subcontractor in the URL.
      const certifications = await storage.getSubcontractorCertifications(subcontractorId);
      if (!certifications.some(cert => cert.id === certificationId)) {
        return res.status(404).json({ message: "Certification not found" });
      }
      const success = await storage.deleteSubcontractorCertification(certificationId);
      if (!success) {
        return res.status(404).json({ message: "Certification not found" });
      }
      
      res.sendStatus(204);
    } catch (error) {
      console.error("Error deleting certification:", error);
      res.status(500).json({ message: "Failed to delete certification" });
    }
  });
  // Check subcontractor compliance status (insurance + certifications)
  app.get('/api/subcontractors/:id/compliance', isAuthenticated, requirePermission('subcontractors.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }
      if (!(await storage.getSubcontractor(id))) {
        return res.status(404).json({ message: "Subcontractor not found" });
      }
      const compliance = await storage.getSubcontractorComplianceStatus(id);
      res.json(compliance);
    } catch (error) {
      console.error("Error checking subcontractor compliance:", error);
      res.status(500).json({ message: "Failed to check compliance status" });
    }
  });
  // Email subcontractor about expired insurance
  app.post('/api/subcontractors/:id/email-insurance-reminder', isAuthenticated, requirePermission('subcontractors.send_reminders'), async (req: any, res) => {
    try {
      const subcontractorId = parseInt(req.params.id);
      if (isNaN(subcontractorId)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }

      // Get subcontractor details
      const subcontractor = await storage.getSubcontractor(subcontractorId);
      if (!subcontractor) {
        return res.status(404).json({ message: "Subcontractor not found" });
      }

      if (!subcontractor.email) {
        return res.status(400).json({ message: "Subcontractor has no email address on file" });
      }

      // Check which insurances are expired or expiring soon
      const today = new Date();
      const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));

      const getExpiryStatus = (expiryDate: Date) => {
        const timeDiff = expiryDate.getTime() - today.getTime();
        const daysUntilExpiry = Math.ceil(timeDiff / (1000 * 3600 * 24));
        
        if (daysUntilExpiry < 0) {
          return { status: 'expired', daysUntilExpiry: Math.abs(daysUntilExpiry) };
        } else if (daysUntilExpiry <= 30) {
          return { status: 'expiring', daysUntilExpiry };
        } else {
          return { status: 'valid', daysUntilExpiry };
        }
      };

      const publicLiabilityStatus = getExpiryStatus(subcontractor.publicLiabilityExpiryDate);
      const employerLiabilityStatus = getExpiryStatus(subcontractor.employerLiabilityExpiryDate);

      // Get subcontractor certifications to check for expired ones
      const certifications = await storage.getSubcontractorCertifications(subcontractorId);
      const expiredCertifications = certifications.filter(cert => {
        if (!cert.expiryDate) return false;
        const certStatus = getExpiryStatus(new Date(cert.expiryDate));
        return certStatus.status === 'expired' || certStatus.status === 'expiring';
      });

      // Check if any insurance needs attention
      const hasExpiredInsurance = publicLiabilityStatus.status === 'expired' || employerLiabilityStatus.status === 'expired';
      const hasExpiringInsurance = publicLiabilityStatus.status === 'expiring' || employerLiabilityStatus.status === 'expiring';

      if (!hasExpiredInsurance && !hasExpiringInsurance && expiredCertifications.length === 0) {
        return res.status(400).json({ message: "No insurance or certification issues found - all are valid" });
      }

      // Generate email content based on insurance status
      let urgencyLevel = hasExpiredInsurance ? 'URGENT' : 'IMPORTANT';
      let subject = `${urgencyLevel}: Documents Required - ${subcontractor.name}`;

      let insuranceIssues: string[] = [];
      let certificationIssues: string[] = [];
      
      if (publicLiabilityStatus.status === 'expired') {
        insuranceIssues.push(`• Public Liability Insurance (Policy: ${htmlEscape(subcontractor.publicLiabilityPolicyNumber)}) - EXPIRED ${publicLiabilityStatus.daysUntilExpiry} days ago`);
      } else if (publicLiabilityStatus.status === 'expiring') {
        insuranceIssues.push(`• Public Liability Insurance (Policy: ${htmlEscape(subcontractor.publicLiabilityPolicyNumber)}) - Expires in ${publicLiabilityStatus.daysUntilExpiry} days`);
      }

      if (employerLiabilityStatus.status === 'expired') {
        insuranceIssues.push(`• Employer Liability Insurance (Policy: ${htmlEscape(subcontractor.employerLiabilityPolicyNumber)}) - EXPIRED ${employerLiabilityStatus.daysUntilExpiry} days ago`);
      } else if (employerLiabilityStatus.status === 'expiring') {
        insuranceIssues.push(`• Employer Liability Insurance (Policy: ${htmlEscape(subcontractor.employerLiabilityPolicyNumber)}) - Expires in ${employerLiabilityStatus.daysUntilExpiry} days`);
      }

      // Add expired/expiring certifications to separate list
      expiredCertifications.forEach(cert => {
        const certStatus = getExpiryStatus(new Date(cert.expiryDate));
        if (certStatus.status === 'expired') {
          certificationIssues.push(`• ${htmlEscape(cert.certificationName)} (ID: ${htmlEscape(String(cert.certificationId ?? ''))}) - EXPIRED ${certStatus.daysUntilExpiry} days ago`);
        } else if (certStatus.status === 'expiring') {
          certificationIssues.push(`• ${htmlEscape(cert.certificationName)} (ID: ${htmlEscape(String(cert.certificationId ?? ''))}) - Expires in ${certStatus.daysUntilExpiry} days`);
        }
      });

      const brandName = await companyName();
      const complianceEmail = await companyComplianceEmail();

      const formatDate = (date: Date) => {
        return date.toLocaleDateString('en-GB', { 
          day: '2-digit', 
          month: '2-digit', 
          year: 'numeric' 
        });
      };

      const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
            <h2 style="color: #dc3545; margin: 0;">Documents Required</h2>
            <p style="margin: 10px 0 0 0; color: #6c757d;">${htmlEscape(brandName)} - Compliance Team</p>
          </div>

          <div style="background-color: white; padding: 20px; border: 1px solid #dee2e6; border-radius: 8px;">
            <p>Dear ${htmlEscape(subcontractor.contactPerson || 'Sir/Madam')},</p>

            <p>I hope you're keeping well! We'd love to have you on board and continue working together — we just need a little help keeping our records up to date. It looks like some of your documentation needs to be renewed, and we'd be grateful if you could assist us with this.</p>

            ${insuranceIssues.length > 0 ? `
            <div style="background-color: ${hasExpiredInsurance ? '#f8d7da' : '#fff3cd'}; border-left: 4px solid ${hasExpiredInsurance ? '#dc3545' : '#ffc107'}; padding: 15px; margin: 20px 0;">
              <h3 style="margin: 0 0 10px 0; color: ${hasExpiredInsurance ? '#721c24' : '#856404'};">Insurance Items Needing Attention:</h3>
              ${insuranceIssues.map(issue => `<p style="margin: 5px 0;">${issue}</p>`).join('')}
            </div>
            ` : ''}

            ${certificationIssues.length > 0 ? `
            <div style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0;">
              <h3 style="margin: 0 0 10px 0; color: #856404;">Certification Items Needing Attention:</h3>
              ${certificationIssues.map(issue => `<p style="margin: 5px 0;">${issue}</p>`).join('')}
            </div>
            ` : ''}

            <p><strong>What We'd Love From You:</strong></p>
            <p>Could you please send us updated documentation for the items above so we can keep everything in order? Here's what we'll need:</p>
            <ul>
              ${insuranceIssues.length > 0 ? '<li>Updated insurance certificates showing current coverage</li>' : ''}
              ${certificationIssues.length > 0 ? '<li>Updated certifications with current validity</li>' : ''}
              <li>Policy numbers and coverage amounts (for insurance)</li>
              <li>Certification IDs and validity periods (for certifications)</li>
              <li>New expiry dates</li>
              <li>Confirmation that coverage meets our minimum requirements</li>
            </ul>

            <p><strong>Minimum Coverage Requirements:</strong></p>
            <ul>
              <li>Public Liability Insurance: Minimum £10,000,000</li>
              <li>Employer Liability Insurance: Minimum £10,000,000</li>
            </ul>

            ${hasExpiredInsurance ?
              '<p style="background-color: #f8d7da; padding: 10px; border-radius: 4px; color: #721c24;"><strong>Please Note:</strong> We may need to pause work until valid insurance documentation has been received — we appreciate your understanding and prompt attention.</p>' :
              '<p style="background-color: #d1ecf1; padding: 10px; border-radius: 4px; color: #0c5460;"><strong>Friendly Reminder:</strong> To avoid any interruption to your work, it would be wonderful if you could send the updated documents before the expiry dates shown above.</p>'
            }

            <p><strong>How to Send Your Documents:</strong></p>
            <p>Could you please send your documents directly to our compliance team at: <a href="mailto:${htmlEscape(complianceEmail)}">${htmlEscape(complianceEmail)}</a></p>

            <p>If you have any questions at all or need anything clarified, please don't hesitate to get in touch — we're always happy to help.</p>

            <p>Thank you so much for your time and for your continued partnership with ${htmlEscape(brandName)}. We really do appreciate it!</p>

            <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #dee2e6;">
              <p style="margin: 0;"><strong>Warm regards,</strong></p>
              <p style="margin: 5px 0 0 0;">Compliance Team</p>
              <p style="margin: 0; color: #6c757d;">${htmlEscape(brandName)}</p>
              <p style="margin: 0; color: #6c757d;">Email: <a href="mailto:${htmlEscape(complianceEmail)}">${htmlEscape(complianceEmail)}</a></p>
            </div>
          </div>

          <div style="margin-top: 20px; padding: 15px; background-color: #f8f9fa; border-radius: 8px; text-align: center;">
            <p style="margin: 0; font-size: 12px; color: #6c757d;">
              This is an automated message. Please do not reply directly to this email.
              <br>Email sent on ${htmlEscape(String(formatDate(today)))} at ${htmlEscape(String(today.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })))}
            </p>
          </div>
        </div>
      `;

      const emailText = `
Documents Required - ${subcontractor.name}

Dear ${subcontractor.contactPerson || 'Sir/Madam'},

I hope you're keeping well! We'd love to have you on board and continue working together — we just need a little help keeping our records up to date. It looks like some of your documentation needs to be renewed, and we'd be grateful if you could assist us with this.

${insuranceIssues.length > 0 ? `
Insurance Items Needing Attention:
${insuranceIssues.join('\n')}
` : ''}

${certificationIssues.length > 0 ? `
Certification Items Needing Attention:
${certificationIssues.join('\n')}
` : ''}

What We'd Love From You:
Could you please send us updated documentation for the items above? Here's what we'll need:
${insuranceIssues.length > 0 ? '- Updated insurance certificates showing current coverage\n' : ''}${certificationIssues.length > 0 ? '- Updated certifications with current validity\n' : ''}- Policy numbers and coverage amounts (for insurance)
- Certification IDs and validity periods (for certifications)
- New expiry dates
- Confirmation that coverage meets our minimum requirements

Minimum Coverage Requirements:
- Public Liability Insurance: Minimum £10,000,000
- Employer Liability Insurance: Minimum £10,000,000

${hasExpiredInsurance ?
  'Please Note: We may need to pause work until valid insurance documentation has been received — we appreciate your understanding and prompt attention.' :
  'Friendly Reminder: To avoid any interruption to your work, it would be wonderful if you could send the updated documents before the expiry dates shown above.'
}

How to Send Your Documents:
Could you please send your documents directly to our compliance team at: ${complianceEmail}

If you have any questions at all or need anything clarified, please don't hesitate to get in touch — we're always happy to help.

Thank you so much for your time and for your continued partnership with ${brandName}. We really do appreciate it!

Warm regards,
Compliance Team
${brandName}
Email: ${complianceEmail}

Email sent on ${formatDate(today)} at ${today.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
      `;

      // Send the email with logging information
      // Send insurance reminder email immediately
      const { emailQueueService } = await import('../emailQueue');
      // Build CC list: always include compliance team, plus the logged-in user if available
      const ccAddresses = [complianceEmail];
      if (req.user.email && req.user.email !== complianceEmail) {
        ccAddresses.push(req.user.email);
      }
      const emailResult = await emailQueueService.sendEmailImmediately({
        to: subcontractor.email,
        cc: ccAddresses.join(', '),
        subject: subject,
        text: emailText,
        html: emailHtml,
        emailType: 'subcontractor_insurance_reminder',
        entityId: subcontractorId,
        createdBy: req.user.id
      });

      if (emailResult.success) {
        console.log(`Insurance reminder email sent immediately - Message ID: ${emailResult.messageId}`);
        res.json({ 
          message: "Documentation reminder email sent successfully",
          emailSent: true,
          recipient: subcontractor.email,
          insuranceIssuesFound: insuranceIssues.length,
          certificationIssuesFound: certificationIssues.length,
          urgencyLevel,
          messageId: emailResult.messageId
        });
      } else {
        console.error("Failed to send insurance reminder email:", emailResult.error);
        res.status(500).json({ message: "Failed to send email", error: emailResult.error });
      }
      
    } catch (error) {
      console.error("Error sending insurance reminder email:", error);
      res.status(500).json({ message: "Failed to send insurance reminder email" });
    }
  });
}
