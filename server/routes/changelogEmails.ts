// Emailing system updates (changelogs) to users.
import { type Express } from "express";
import { escapeHtml as htmlEscape } from "../htmlEscape";
import { isAuthenticated } from "../auth";
import { sendEmail } from "../email";
import { txDb as db } from "../dbTransaction";
import { eq, and, desc } from "drizzle-orm";
import ErrorLogger from "../errorLogger";
import { parseAffectedRoles, changelogTargetsRole } from "./shared";
import { can } from "../permissions";

export function registerChangelogEmailsRoutes(app: Express) {
  // Email changelog to users (admin only)
  app.post('/api/change-logs/:id(\\d+)/email', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'changelog.manage'))) {
        return res.status(403).json({ message: "Only admin users can email change logs" });
      }

      const { changeLogs, users } = await import('@shared/schema');
      const changeLogId = parseInt(req.params.id);
      
      if (isNaN(changeLogId)) {
        return res.status(400).json({ message: "Invalid change log ID" });
      }

      // Get the change log
      const [changeLog] = await db
        .select()
        .from(changeLogs)
        .where(eq(changeLogs.id, changeLogId));

      if (!changeLog) {
        return res.status(404).json({ message: "Change log not found" });
      }

      const affectedRoles = parseAffectedRoles(changeLog.affectedRoles);

      // System updates go to every active account with an affected role.
      const allUsers = await db.select().from(users).where(eq(users.isActive, true));
      const targetUsers = allUsers.filter(user => 
        user.email && changelogTargetsRole(affectedRoles, user.role)
      );

      if (targetUsers.length === 0) {
        return res.status(400).json({ message: "No users found with the affected roles" });
      }

      // Generate email content
      const emailSubject = `System Update: ${changeLog.title} (${changeLog.version})`;
      
      const getTypeLabel = (type: string) => {
        switch (type) {
          case 'feature': return '🚀 New Feature';
          case 'improvement': return '⚡ Improvement';
          case 'bugfix': return '🐛 Bug Fix';
          case 'security': return '🔒 Security Update';
          default: return '📋 Update';
        }
      };

      const getImpactLabel = (impact: string) => {
        switch (impact) {
          case 'high': return '🔴 High Impact';
          case 'medium': return '🟡 Medium Impact';
          case 'low': return '🟢 Low Impact';
          default: return 'Impact';
        }
      };

      // Format description for better readability in email
      const formatDescription = (text: string) => {
        // Split by double newlines to get paragraphs
        const sections = text.split('\n\n');
        
        return sections.map(section => {
          const trimmed = section.trim();
          
          // Check if this section has bullet points
          const lines = trimmed.split('\n');
          const hasBullets = lines.some(line => line.trim().startsWith('•') || line.trim().startsWith('-'));
          
          if (hasBullets) {
            // Convert to HTML list
            const listItems = lines
              .filter(line => line.trim().startsWith('•') || line.trim().startsWith('-'))
              .map(line => {
                const text = line.replace(/^[•\-]\s*/, '').trim();
                // Convert **bold** to <strong>
                const formatted = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
                return `<li style="margin: 8px 0; color: #475569; line-height: 1.6;">${formatted}</li>`;
              })
              .join('');
            
            // Get the intro text (before first bullet)
            const intro = lines.find(line => !line.trim().startsWith('•') && !line.trim().startsWith('-'));
            
            return (intro ? `<p style="margin: 0 0 10px 0; color: #475569; line-height: 1.6;">${intro}</p>` : '') +
                   `<ul style="margin: 10px 0; padding-left: 20px;">${listItems}</ul>`;
          } else if (trimmed.startsWith('**') && trimmed.includes(':**')) {
            // This is a section header like "**What Changed:**"
            const headerText = trimmed.replace(/\*\*(.*?):\*\*/, '<strong>$1:</strong>');
            return `<p style="margin: 15px 0 10px 0; color: #1e293b; font-weight: 600; line-height: 1.6;">${headerText}</p>`;
          } else {
            // Regular paragraph
            const formatted = trimmed.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
            return `<p style="margin: 10px 0; color: #475569; line-height: 1.6;">${formatted}</p>`;
          }
        }).join('');
      };

      const emailHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>System Update</title>
        </head>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background-color: #f5f5f5;">
          <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; margin: 20px auto; background-color: white;">
            <!-- Header -->
            <tr>
              <td style="background-color: #2563eb; padding: 30px; text-align: center;">
                <h1 style="color: white; margin: 0; font-size: 24px;">System Update</h1>
              </td>
            </tr>
            
            <!-- Version Badge -->
            <tr>
              <td style="padding: 20px 30px 10px 30px; text-align: center;">
                <span style="background-color: #e0e7ff; color: #3730a3; padding: 8px 16px; border-radius: 20px; font-size: 14px; font-weight: 600;">
                  Version ${htmlEscape(String(changeLog.version))}
                </span>
              </td>
            </tr>
            
            <!-- Title -->
            <tr>
              <td style="padding: 10px 30px 20px 30px; text-align: center;">
                <h2 style="margin: 0; color: #1e293b; font-size: 20px;">${htmlEscape(String(changeLog.title))}</h2>
              </td>
            </tr>
            
            <!-- Content -->
            <tr>
              <td style="padding: 0 30px 30px 30px;">
                <div style="background-color: #f8fafc; border-left: 4px solid #2563eb; padding: 20px; margin-bottom: 20px;">
                  <h3 style="margin: 0 0 15px 0; color: #1e293b; font-size: 16px;">What's New:</h3>
                  ${formatDescription(changeLog.description)}
                </div>
                
                ${changeLog.howToUse ? `
                <div style="background-color: #ecfdf5; border-left: 4px solid: #10b981; padding: 20px;">
                  <h3 style="margin: 0 0 15px 0; color: #1e293b; font-size: 16px;">How to Use:</h3>
                  ${formatDescription(changeLog.howToUse)}
                </div>
                ` : ''}
              </td>
            </tr>
            
            <!-- Footer -->
            <tr>
              <td style="background-color: #f1f5f9; padding: 20px 30px; text-align: center; border-top: 1px solid #e2e8f0;">
                <p style="margin: 0; font-size: 14px; color: #64748b;">
                  This update is now live in your Civcon Office system
                </p>
                <p style="margin: 10px 0 0 0; font-size: 12px; color: #94a3b8;">
                  Civcon Civil Engineering Ltd - Procurement Management System
                </p>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `;

      const emailText = `
System Update: ${changeLog.title} (${changeLog.version})

${getTypeLabel(changeLog.type)} • ${getImpactLabel(changeLog.impact)}
Released: ${new Date(changeLog.releaseDate).toLocaleDateString('en-GB')}

What's Changed:
${changeLog.description}

${changeLog.howToUse ? `How to Use:\n${changeLog.howToUse}\n` : ''}

Affected Roles: ${affectedRoles.join(', ')}

This update is now active in your Civcon Office system.
      `;

      // Send emails to all target users
      const emailPromises = targetUsers.map(async (user) => {
        try {
          const result = await sendEmail({
            to: user.email,
            subject: emailSubject,
            text: emailText,
            html: emailHtml,
            emailType: 'changelog_notification',
            entityId: changeLogId,
            createdBy: req.user.id
          });
          return { success: result.success, email: user.email };
        } catch (error) {
          console.error(`Failed to send changelog email to ${user.email}:`, error);
          return { success: false, email: user.email, error: error instanceof Error ? error.message : String(error) };
        }
      });

      const results = await Promise.allSettled(emailPromises);
      const successes = results.filter(r => r.status === 'fulfilled' && r.value.success).length;
      const failures = results.filter(r => r.status === 'rejected' || (r.status === 'fulfilled' && !r.value.success)).length;

      res.json({
        success: true,
        message: `Changelog emailed to ${successes} users`,
        details: {
          totalUsers: targetUsers.length,
          successful: successes,
          failed: failures,
          affectedRoles: affectedRoles
        }
      });

    } catch (error) {
      console.error("Failed to email changelog:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to email changelog" });
    }
  });
  // Email all changelogs to users (admin only)
  app.post('/api/change-logs/email-all', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'changelog.manage'))) {
        return res.status(403).json({ message: "Only admin users can email change logs" });
      }

      const { changeLogs, users } = await import('@shared/schema');
      
      // Get all visible change logs from the last 30 days or the latest 10
      const recentChangeLogs = await db
        .select()
        .from(changeLogs)
        .where(
          and(
            eq(changeLogs.isVisible, true),
            eq(changeLogs.status, 'released')
          )
        )
        .orderBy(desc(changeLogs.releaseDate), desc(changeLogs.createdAt))
        .limit(10);

      if (recentChangeLogs.length === 0) {
        return res.status(400).json({ message: "No recent change logs found" });
      }

      const allUsers = (await db.select().from(users).where(eq(users.isActive, true))).filter(user => user.email);
      
      if (allUsers.length === 0) {
        return res.status(400).json({ message: "No users found" });
      }

      // Generate comprehensive email content
      const emailSubject = `Civcon Office - Recent System Updates Summary`;
      
      const changelogs = recentChangeLogs.map(log => {
        const affectedRoles = parseAffectedRoles(log.affectedRoles);

        return { ...log, affectedRoles };
      });

      // Helper function to format text with proper HTML line breaks and lists
      const formatTextForEmail = (text: string): string => {
        if (!text) return '';
        
        // Replace line breaks with <br> tags
        let formatted = text.replace(/\n/g, '<br>');
        
        // Detect and convert bullet points to HTML lists
        const lines = text.split('\n');
        let inList = false;
        let html = '';
        
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          
          // Check if line starts with a bullet point (-, *, •, or numbered list)
          if (line.match(/^[-*•]\s+/) || line.match(/^\d+\.\s+/)) {
            if (!inList) {
              html += '<ul style="margin: 10px 0; padding-left: 20px;">';
              inList = true;
            }
            // Remove the bullet/number and add as list item
            const content = line.replace(/^[-*•]\s+/, '').replace(/^\d+\.\s+/, '');
            html += `<li style="margin: 5px 0;">${content}</li>`;
          } else {
            if (inList) {
              html += '</ul>';
              inList = false;
            }
            if (line) {
              html += line + '<br>';
            }
          }
        }
        
        if (inList) {
          html += '</ul>';
        }
        
        return html;
      };

      const emailHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <title>System Updates Summary</title>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 700px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
            .content { background: #f8f9fa; padding: 30px; border: 1px solid #e9ecef; }
            .footer { background: #6c757d; color: white; padding: 20px; text-align: center; border-radius: 0 0 8px 8px; font-size: 14px; }
            .changelog-item { background: white; margin: 20px 0; padding: 20px; border-radius: 8px; border-left: 4px solid #667eea; }
            .changelog-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
            .badge { display: inline-block; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: bold; margin: 2px; }
            .type-feature { background: #e3f2fd; color: #1976d2; }
            .type-improvement { background: #e8f5e8; color: #388e3c; }
            .type-bugfix { background: #fff3e0; color: #f57c00; }
            .type-security { background: #ffebee; color: #d32f2f; }
            .impact-high { background: #ffebee; color: #d32f2f; }
            .impact-medium { background: #fff8e1; color: #f57c00; }
            .impact-low { background: #e8f5e8; color: #388e3c; }
            .version { font-weight: bold; color: #667eea; }
            .date { color: #6c757d; font-size: 14px; }
            ul { margin: 10px 0; padding-left: 20px; }
            li { margin: 5px 0; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>📊 System Updates Summary</h1>
            <p>Recent changes and improvements to your Civcon Office system</p>
            <p>Generated on ${htmlEscape(String(new Date().toLocaleDateString('en-GB')))}</p>
          </div>
          
          <div class="content">
            <h2>Recent Updates (${changelogs.length} items)</h2>
            
            ${changelogs.map(log => {
              const getTypeLabel = (type: string) => {
                switch (type) {
                  case 'feature': return '🚀 New Feature';
                  case 'improvement': return '⚡ Improvement';
                  case 'bugfix': return '🐛 Bug Fix';
                  case 'security': return '🔒 Security Update';
                  default: return '📋 Update';
                }
              };

              return `
              <div class="changelog-item">
                <div class="changelog-header">
                  <h3>${htmlEscape(String(log.title ?? ''))}</h3>
                  <div>
                    <span class="version">${htmlEscape(String(log.version ?? ''))}</span>
                    <div class="date">${new Date(log.releaseDate).toLocaleDateString('en-GB')}</div>
                  </div>
                </div>
                
                <div style="margin-bottom: 15px;">
                  <span class="badge type-${log.type}">${getTypeLabel(log.type)}</span>
                  <span class="badge impact-${log.impact}">${log.impact.toUpperCase()} IMPACT</span>
                </div>
                
                <div style="margin: 15px 0;">
                  <strong>What's Changed:</strong><br>
                  ${formatTextForEmail(log.description)}
                </div>
                
                ${log.howToUse ? `
                <div style="background: #f1f3f4; padding: 15px; border-radius: 6px; margin: 15px 0;">
                  <strong>🚀 How to Use:</strong><br>
                  ${formatTextForEmail(log.howToUse)}
                </div>
                ` : ''}
                
                <p><strong>Affected Roles:</strong> ${log.affectedRoles.join(', ')}</p>
              </div>
              `;
            }).join('')}
          </div>
          
          <div class="footer">
            <p>All updates are now active in your Civcon Office system.</p>
            <p>Questions? Contact your system administrator.</p>
            <p>Civcon Office - Procurement Management System</p>
          </div>
        </body>
        </html>
      `;

      const emailText = `
Civcon Office - Recent System Updates Summary
Generated on ${new Date().toLocaleDateString('en-GB')}

Recent Updates (${changelogs.length} items):

${changelogs.map((log, index) => `
${index + 1}. ${htmlEscape(String(log.title ?? ''))} (${htmlEscape(String(log.version ?? ''))})
   Released: ${new Date(log.releaseDate).toLocaleDateString('en-GB')}
   Type: ${log.type.toUpperCase()} | Impact: ${log.impact.toUpperCase()}
   
   What's Changed:
   ${htmlEscape(String(log.description ?? ''))}
   
   ${log.howToUse ? `How to Use:\n   ${log.howToUse}\n` : ''}
   
   Affected Roles: ${log.affectedRoles.join(', ')}
`).join('\n---\n')}

All updates are now active in your Civcon Office system.
      `;

      // Send emails to all users
      const emailPromises = allUsers.map(async (user) => {
        try {
          const result = await sendEmail({
            to: user.email,
            subject: emailSubject,
            text: emailText,
            html: emailHtml,
            emailType: 'changelog_summary',
            createdBy: req.user.id
          });
          return { success: result.success, email: user.email };
        } catch (error) {
          console.error(`Failed to send changelog summary to ${user.email}:`, error);
          return { success: false, email: user.email, error: error instanceof Error ? error.message : String(error) };
        }
      });

      const results = await Promise.allSettled(emailPromises);
      const successes = results.filter(r => r.status === 'fulfilled' && r.value.success).length;
      const failures = results.filter(r => r.status === 'rejected' || (r.status === 'fulfilled' && !r.value.success)).length;

      res.json({
        success: true,
        message: `Changelog summary emailed to ${successes} users`,
        details: {
          totalUsers: allUsers.length,
          successful: successes,
          failed: failures,
          changelogsIncluded: changelogs.length
        }
      });

    } catch (error) {
      console.error("Failed to email changelog summary:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to email changelog summary" });
    }
  });
}
