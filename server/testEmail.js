// Email configuration test script
import nodemailer from 'nodemailer';
export async function testEmailConfiguration() {
    console.log('Testing email configuration...');
    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;
    const smtpHost = process.env.EMAIL_HOST;
    const smtpPort = parseInt(process.env.EMAIL_PORT || '587');
    console.log(`Host: ${smtpHost}`);
    console.log(`Port: ${smtpPort}`);
    console.log(`User: ${emailUser}`);
    console.log(`Password length: ${emailPass?.length || 0} characters`);
    if (!emailUser || !emailPass || !smtpHost) {
        console.error('Missing required email environment variables');
        return false;
    }
    // Try different configurations for Office 365
    const configurations = [
        {
            name: 'Standard STARTTLS',
            config: {
                host: smtpHost,
                port: smtpPort,
                secure: false,
                requireTLS: true,
                auth: { user: emailUser, pass: emailPass },
                tls: { ciphers: 'SSLv3', rejectUnauthorized: false }
            }
        },
        {
            name: 'Alternative STARTTLS',
            config: {
                host: smtpHost,
                port: smtpPort,
                secure: false,
                auth: { user: emailUser, pass: emailPass },
                tls: { rejectUnauthorized: false }
            }
        },
        {
            name: 'Secure SSL',
            config: {
                host: smtpHost,
                port: 465,
                secure: true,
                auth: { user: emailUser, pass: emailPass },
                tls: { rejectUnauthorized: false }
            }
        }
    ];
    for (const { name, config } of configurations) {
        try {
            console.log(`\nTesting ${name} configuration...`);
            const transporter = nodemailer.createTransport(config);
            // Verify connection
            await transporter.verify();
            console.log(`✅ ${name} configuration successful!`);
            return true;
        }
        catch (error) {
            console.log(`❌ ${name} failed:`, error instanceof Error ? error.message : error);
        }
    }
    console.log('\n❌ All email configurations failed');
    return false;
}
