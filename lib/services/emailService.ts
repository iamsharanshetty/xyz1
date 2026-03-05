// lib/services/emailService.ts
import { logger } from "@/lib/utils/logger";
import { LeadData } from "./aiAgent";

interface EmailConfig {
  provider: "resend" | "smtp";
  apiKey?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  fromEmail: string;
  fromName: string;
}

/**
 * Email service for sending lead notifications
 */
export class EmailService {
  private config: EmailConfig | null = null;

  constructor() {
    // Determine which email provider to use
    if (process.env.RESEND_API_KEY) {
      this.config = {
        provider: "resend",
        apiKey: process.env.RESEND_API_KEY,
        fromEmail: process.env.FROM_EMAIL || "notifications@alenta.app",
        fromName: process.env.FROM_NAME || "Alenta AI Notifications",
      };
    } else if (process.env.SMTP_HOST) {
      this.config = {
        provider: "smtp",
        smtpHost: process.env.SMTP_HOST,
        smtpPort: parseInt(process.env.SMTP_PORT || "587"),
        smtpUser: process.env.SMTP_USER,
        smtpPass: process.env.SMTP_PASS,
        fromEmail: process.env.FROM_EMAIL || process.env.SMTP_USER || "",
        fromName: process.env.FROM_NAME || "Alenta AI Notifications",
      };
    } else {
      logger.warn(
        "No email service configured. Set RESEND_API_KEY or SMTP credentials."
      );
    }
  }

  /**
   * Send lead notification email using Resend
   */
  private async sendWithResend(
    to: string,
    subject: string,
    html: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config?.apiKey}`,
        },
        body: JSON.stringify({
          from: `${this.config?.fromName} <${this.config?.fromEmail}>`,
          to: [to],
          subject,
          html,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = errorText;
        try {
          const parsed = JSON.parse(errorText);
          errorMessage = parsed.message || errorText;
        } catch { }

        logger.error("Resend API error", { error: errorText, status: response.status });
        return { success: false, error: errorMessage };
      }

      const data = await response.json();
      logger.info("Email sent via Resend", { emailId: data.id, to });
      return { success: true };
    } catch (error: any) {
      logger.error("Error sending email via Resend", { error });
      return { success: false, error: error.message };
    }
  }

  /**
   * Send lead notification email using SMTP
   */
  private async sendWithSMTP(
    to: string,
    subject: string,
    html: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      // Dynamic import to avoid bundling nodemailer if not used
      const nodemailer = await import("nodemailer");

      const transporter = nodemailer.createTransport({
        host: this.config?.smtpHost,
        port: this.config?.smtpPort,
        secure: this.config?.smtpPort === 465,
        auth: {
          user: this.config?.smtpUser,
          pass: this.config?.smtpPass,
        },
      });

      const info = await transporter.sendMail({
        from: `"${this.config?.fromName}" <${this.config?.fromEmail}>`,
        to,
        subject,
        html,
      });

      logger.info("Email sent via SMTP", { messageId: info.messageId, to });
      return { success: true };
    } catch (error: any) {
      logger.error("Error sending email via SMTP", { error });
      return { success: false, error: error.message };
    }
  }

  /**
   * Generate lead notification email HTML
   */
  private generateLeadEmailHTML(
    leadData: LeadData,
    agentName: string,
    agentRole: string
  ): string {
    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>New Lead Captured</title>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
            .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
            .lead-info { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; }
            .info-row { padding: 10px 0; border-bottom: 1px solid #eee; }
            .info-label { font-weight: bold; color: #667eea; display: inline-block; width: 120px; }
            .cta-button { display: inline-block; background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin-top: 20px; }
            .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>🎉 New Lead Captured!</h1>
              <p>A new lead has shown interest through your AI agent</p>
            </div>
            
            <div class="content">
              <p><strong>Agent:</strong> ${agentName} (${agentRole})</p>
              
              <div class="lead-info">
                <h2>Lead Information</h2>
                ${leadData.name
        ? `<div class="info-row"><span class="info-label">Name:</span> ${leadData.name}</div>`
        : ""
      }
                ${leadData.email
        ? `<div class="info-row"><span class="info-label">Email:</span> <a href="mailto:${leadData.email}">${leadData.email}</a></div>`
        : ""
      }
                ${leadData.phone
        ? `<div class="info-row"><span class="info-label">Phone:</span> <a href="tel:${leadData.phone}">${leadData.phone}</a></div>`
        : ""
      }
                ${leadData.company
        ? `<div class="info-row"><span class="info-label">Company:</span> ${leadData.company}</div>`
        : ""
      }
                ${leadData.interest
        ? `<div class="info-row"><span class="info-label">Interest:</span> ${leadData.interest}</div>`
        : ""
      }
                <div class="info-row">
                  <span class="info-label">Captured:</span> ${new Date(
        leadData.capturedAt
      ).toLocaleString()}
                </div>
                <div class="info-row">
                  <span class="info-label">Conversation:</span> ${leadData.conversationId
      }
                </div>
              </div>
              
              <p style="margin-top: 30px;">
                <strong>Next Steps:</strong><br>
                Follow up with this lead promptly to increase your chances of conversion. 
                The faster you respond, the more likely they are to engage with your business.
              </p>
              
              <div style="text-align: center;">
                <a href="${process.env.NEXT_PUBLIC_APP_URL || "https://alenta.app"
      }/dashboard/analytics?conversationId=${leadData.conversationId
      }" class="cta-button">
                  View Full Conversation
                </a>
              </div>
            </div>
            
            <div class="footer">
              <p>This is an automated notification from Alenta AI Agent System</p>
              <p>To manage your notification settings, visit your dashboard</p>
            </div>
          </div>
        </body>
      </html>
    `;
  }

  /**
   * Send lead notification email
   */
  async sendLeadNotification(
    leadData: LeadData,
    agentName: string,
    agentRole: string,
    recipientEmail?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const to = recipientEmail || process.env.LEAD_NOTIFICATION_EMAIL || "";

      // ✅ VALIDATION: Recipient email
      if (!to || typeof to !== 'string' || !to.includes("@") || to.trim().length < 5) {
        logger.warn("No recipient email or invalid email configured for lead notifications", { to });
        return { success: false, error: "Missing or invalid recipient email" };
      }

      // Check lead email if provided
      if (leadData.email && (typeof leadData.email !== 'string' || !leadData.email.includes('@'))) {
        logger.warn("Lead captured with invalid email format, skipping for security", { leadEmail: leadData.email });
        return { success: false, error: "Invalid lead email format" };
      }

      if (!this.config) {
        return { success: false, error: "Email service not properly configured" };
      }

      const subject = `🎯 New Lead: ${leadData.name || leadData.email || "Unknown"
        } - ${agentName}`;
      const html = this.generateLeadEmailHTML(leadData, agentName, agentRole);

      logger.info("Sending lead notification email", {
        to,
        leadEmail: leadData.email,
        agentName,
      });

      // Send based on configured provider
      if (this.config?.provider === "resend") {
        const res = await this.sendWithResend(to, subject, html);
        return res;
      } else {
        const res = await this.sendWithSMTP(to, subject, html);
        return res;
      }
    } catch (error: any) {
      logger.error("Error sending lead notification", { error });
      return { success: false, error: error.message };
    }
  }

  /**
   * Send test email to verify configuration
   */
  async sendTestEmail(recipientEmail: string): Promise<{ success: boolean; error?: string }> {
    try {
      if (!this.config) {
        return { success: false, error: "Email service not properly configured" };
      }

      const subject = "Test Email from Alenta AI";
      const html = `
        <div style="font-family: Arial, sans-serif; padding: 20px;">
          <h1>✅ Email Configuration Test</h1>
          <p>If you're reading this, your email service is configured correctly!</p>
          <p>Provider: ${this.config?.provider}</p>
          <p>From: ${this.config?.fromEmail}</p>
          <p>Timestamp: ${new Date().toISOString()}</p>
        </div>
      `;

      if (this.config?.provider === "resend") {
        const res = await this.sendWithResend(recipientEmail, subject, html);
        return res;
      } else {
        const res = await this.sendWithSMTP(recipientEmail, subject, html);
        return res;
      }
    } catch (error: any) {
      logger.error("Error sending test email", { error });
      return { success: false, error: error.message };
    }
  }
  /**
   * Send team invitation email
   */
  async sendTeamInvitation(
    to: string,
    inviterName: string,
    orgName: string,
    inviteLink: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      if (!this.config) {
        return { success: false, error: "Email service not properly configured" };
      }

      const { isValidEmail } = await import("@/lib/utils/validation");
      if (!isValidEmail(to)) {
        logger.error("Invalid recipient email for team invitation", { to });
        return { success: false, error: "Invalid recipient email" };
      }

      const subject = `Join ${orgName} on Alenta AI`;
      const html = `
        <!DOCTYPE html>
        <html>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="text-align: center; margin-bottom: 30px;">
              <h1 style="color: #2563eb;">Alenta AI</h1>
            </div>
            <div style="background: #f9fafb; padding: 30px; border-radius: 10px; border: 1px solid #e5e7eb;">
              <h2 style="margin-top: 0;">You've been invited!</h2>
              <p><strong>${inviterName}</strong> has invited you to join the organization <strong>${orgName}</strong> on Alenta AI.</p>
              <p>Click the button below to accept the invitation and get started:</p>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${inviteLink}" style="background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Accept Invitation</a>
              </div>
              <p style="font-size: 14px; color: #6b7280;">or copy this link: <a href="${inviteLink}" style="color: #2563eb;">${inviteLink}</a></p>
            </div>
          </body>
        </html>
      `;

      logger.info("Sending team invitation email", { to, inviterName, orgName });

      if (this.config?.provider === "resend") {
        return await this.sendWithResend(to, subject, html);
      } else {
        return await this.sendWithSMTP(to, subject, html);
      }
    } catch (error: any) {
      logger.error("Error sending team invitation", { error });
      return { success: false, error: error.message };
    }
  }

  /**
   * Send authentication magic link
   */
  async sendAuthMagicLink(
    to: string,
    link: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { isValidEmail } = await import("@/lib/utils/validation");
      if (!isValidEmail(to)) {
        logger.error("Invalid recipient email for magic link", { to });
        return { success: false, error: "Invalid recipient email" };
      }
      const subject = "Log in to Alenta AI";
      const html = `
        <!DOCTYPE html>
        <html>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="text-align: center; margin-bottom: 30px;">
              <h1 style="color: #2563eb;">Alenta AI</h1>
            </div>
            <div style="background: #f9fafb; padding: 30px; border-radius: 10px; border: 1px solid #e5e7eb;">
              <h2 style="margin-top: 0;">Log in to your account</h2>
              <p>Click the button below to log in to Alenta AI. This link will expire in 24 hours.</p>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${link}" style="background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Log In</a>
              </div>
              <p style="font-size: 14px; color: #6b7280;">or copy this link: <a href="${link}" style="color: #2563eb;">${link}</a></p>
            </div>
          </body>
        </html>
      `;

      logger.info("Sending magic link email", { to });

      if (this.config?.provider === "resend") {
        return await this.sendWithResend(to, subject, html);
      } else {
        return await this.sendWithSMTP(to, subject, html);
      }
    } catch (error: any) {
      logger.error("Error sending magic link", { error });
      return { success: false, error: error.message };
    }
  }

  /**
   * Send demo request notification
   */
  async sendDemoRequestNotification(
    data: {
      firstName: string | null;
      lastName: string | null;
      email: string | null;
      website: string | null;
      goals: string | null;
    },
    to: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { isValidEmail } = await import("@/lib/utils/validation");
      if (!isValidEmail(to)) {
        logger.error("Invalid recipient email for demo request", { to });
        return { success: false, error: "Invalid recipient email" };
      }
      const subject = `🚀 New Demo Request: ${data.firstName} ${data.lastName}`;
      const html = `
        <!DOCTYPE html>
        <html>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #f9fafb; padding: 30px; border-radius: 10px; border: 1px solid #e5e7eb;">
              <h2 style="margin-top: 0; color: #2563eb;">New Demo Request Received</h2>
              <p>A new prospect has requested a demo of Alenta AI.</p>
              
              <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
                <tr>
                  <td style="padding: 10px; border-bottom: 1px solid #eee; width: 150px; font-weight: bold;">Name</td>
                  <td style="padding: 10px; border-bottom: 1px solid #eee;">${data.firstName} ${data.lastName}</td>
                </tr>
                <tr>
                  <td style="padding: 10px; border-bottom: 1px solid #eee; font-weight: bold;">Work Email</td>
                  <td style="padding: 10px; border-bottom: 1px solid #eee;"><a href="mailto:${data.email}">${data.email}</a></td>
                </tr>
                <tr>
                  <td style="padding: 10px; border-bottom: 1px solid #eee; font-weight: bold;">Company Website</td>
                  <td style="padding: 10px; border-bottom: 1px solid #eee;"><a href="${data.website}">${data.website}</a></td>
                </tr>
                <tr>
                  <td style="padding: 10px; font-weight: bold; vertical-align: top;">Goals/Reasons</td>
                  <td style="padding: 10px; white-space: pre-wrap;">${data.goals || "Not specified"}</td>
                </tr>
              </table>
            </div>
          </body>
        </html>
      `;

      logger.info("Sending demo request notification email", { to, userEmail: data.email });

      if (this.config?.provider === "resend") {
        return await this.sendWithResend(to, subject, html);
      } else {
        return await this.sendWithSMTP(to, subject, html);
      }
    } catch (error: any) {
      logger.error("Error sending demo request notification", { error });
      return { success: false, error: error.message };
    }
  }
}
