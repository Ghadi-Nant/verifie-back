import { Injectable, Logger } from "@nestjs/common";
import * as React from 'react';
import { render } from '@react-email/render'; 
import * as nodemailer from 'nodemailer';
import { ConfigService } from "@nestjs/config";
import PasswordResetEmail from "src/common/template/reset-password.template"; 

@Injectable()
export class MailerService {
    //private transporter: nodemailer.Transporter;
    private readonly logger = new Logger(MailerService.name);
    private readonly apiKey: string;
    private readonly fromEmail = 'VÉRIFIE <onboarding@resend.dev>'; 

    constructor(private readonly configService: ConfigService) {
        
        /*this.transporter = nodemailer.createTransport({
            host: this.configService.getOrThrow<string>('SMTP_HOST'), 
            port: this.configService.getOrThrow<number>('SMTP_PORT'), 
            secure: this.configService.get<string>('SMTP_SECURE') === 'true', 
            auth: {
                user: this.configService.getOrThrow<string>('SMTP_USER'),
                pass: this.configService.getOrThrow<string>('SMTP_PASS'),
            },
        });*/
        this.apiKey = this.configService.getOrThrow<string>('RESEND_API_KEY');
        if (!this.apiKey) {
            throw new Error('RESEND_API_KEY est manquant dans les variables d\'environnement.');
        }
    }

    private async sendEmailViaResend(to: string, subject: string, html: string): Promise<void> {
        try {
            const response = await fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                headers: {
                    'api-key': this.apiKey,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    sender: { email: 'claudeghadi@gmail.com', name: 'VERIFIE' }, 
                    to: [{ email: to }],
                    subject: subject,
                    htmlContent: html,
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                this.logger.error(`Erreur Resend: ${JSON.stringify(errorData)}`);
                throw new Error(`Erreur API Resend: ${response.statusText}`);
            }

            this.logger.log(`📧 Email envoyé à ${to}`);
        } catch (error: any) {
            this.logger.error(`Erreur d'envoi d'email: ${error.message}`);
            throw new Error(`Erreur d'envoi d'email: ${error.message}`);
        }
    }


    //email de reinitialisation
    async sendResetPasswordEmail(to: string, options: { resetLink?: string; otpCode?: string }) {
        const { resetLink, otpCode } = options;
        const isMobile = !!otpCode;

        const subject = 'Réinitialisation de votre mot de passe - VÉRIFIE';
        
        let htmlContent = '';

        if (isMobile) {
            htmlContent = `
                <div style="font-family: Arial, sans-serif; color: #333; padding: 20px;">
                    <h2 style="color: #10B981;">VÉRIFIE - Réinitialisation</h2>
                    <p>Voici votre code de vérification à 6 chiffres pour réinitialiser votre mot de passe :</p>
                    <div style="background: #f4f4f5; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; border-radius: 8px; margin: 20px 0;">
                        ${otpCode}
                    </div>
                    <p style="font-size: 12px; color: #71717a;">Ce code est valide pendant 10 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>
                </div>
            `;
        } else {
            htmlContent = await render(
                React.createElement(PasswordResetEmail, {
                    companyName: 'VÉRIFIE',
                    url: resetLink,
                })
            );
        }

            /*await this.transporter.sendMail({
                from: `"VERIFIE" <${this.configService.get<string>('SMTP_USER')}>`,
                to,
                subject,
                html: htmlContent,
            });*/

        await this.sendEmailViaResend(to, subject, htmlContent);

        console.log(`Email de réinitialisation (${isMobile ? 'Mobile - OTP' : 'Desktop - Link'}) envoyé à ${to}`);
    }

    //prevenir de l'expiration
    async sendExpirationReminder(to: string, userName: string, keyCode: string) {
        const subject = 'Votre accès VÉRIFIE expire bientôt';
        
        const htmlContent = `
            <div style="font-family: Arial, sans-serif; color: #333; padding: 20px; max-width: 600px; margin: 0 auto;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <h1 style="color: #10B981; margin: 0;">VÉRIFIE</h1>
                </div>
                <h2>Bonjour ${userName || 'cher utilisateur'},</h2>
                <p>Votre clé d'activation <strong style="font-family: monospace; background: #f4f4f5; padding: 2px 6px; border-radius: 4px;">${keyCode}</strong> arrive bientôt à expiration.</p>
                <p>Pour continuer à protéger vos échanges et vos paiements contre la fraude, nous vous invitons à renouveler votre accès dès maintenant.</p>
                <div style="margin: 25px 0; padding: 15px; background-color: #f0fdf4; border-left: 4px solid #10B981; border-radius: 4px;">
                    <p style="margin: 0; font-weight: bold; color: #065f46;">🛡️ Ne laissez pas la fraude vous surprendre.</p>
                </div>
                <p style="font-size: 12px; color: #71717a; text-align: center;">L'équipe VÉRIFIE<br/><em>Ne crois pas. Vérifie.</em></p>
            </div>
        `;

        // 👇 Appel de la méthode centrale
        await this.sendEmailViaResend(to, subject, htmlContent);

           
        this.logger.log(`Rappel d'expiration envoyé à ${to}`);

    }
}