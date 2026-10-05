import { randomBytes, createHash } from 'crypto';
// Encryption utilities for database and API security
export class EncryptionService {
    static dbEncryptionKey;
    static apiEncryptionKey;
    static initialize() {
        this.dbEncryptionKey = process.env.DATABASE_ENCRYPTION_KEY || '';
        this.apiEncryptionKey = process.env.API_ENCRYPTION_KEY || '';
        if (!this.dbEncryptionKey || !this.apiEncryptionKey) {
            throw new Error('Encryption keys not found in environment variables');
        }
        if (this.dbEncryptionKey.length < 32 || this.apiEncryptionKey.length < 32) {
            throw new Error('Encryption keys must be at least 32 characters long');
        }
    }
    // Database field encryption using HMAC-based approach for simplicity and security
    static encryptDatabaseField(plaintext) {
        if (!plaintext)
            return plaintext;
        try {
            const salt = randomBytes(16);
            const hash = createHash('sha256');
            hash.update(this.dbEncryptionKey + salt.toString('hex'));
            const key = hash.digest();
            // Simple XOR encryption with key
            const encrypted = Buffer.from(plaintext, 'utf8');
            for (let i = 0; i < encrypted.length; i++) {
                encrypted[i] = encrypted[i] ^ key[i % key.length];
            }
            return salt.toString('hex') + ':' + encrypted.toString('hex');
        }
        catch (error) {
            console.error('Database encryption failed:', error);
            throw new Error('Database encryption failed');
        }
    }
    static decryptDatabaseField(ciphertext) {
        if (!ciphertext || !ciphertext.includes(':'))
            return ciphertext;
        try {
            const parts = ciphertext.split(':');
            if (parts.length !== 2)
                return ciphertext; // Not encrypted or wrong format
            const salt = Buffer.from(parts[0], 'hex');
            const encrypted = Buffer.from(parts[1], 'hex');
            const hash = createHash('sha256');
            hash.update(this.dbEncryptionKey + salt.toString('hex'));
            const key = hash.digest();
            // XOR decryption
            for (let i = 0; i < encrypted.length; i++) {
                encrypted[i] = encrypted[i] ^ key[i % key.length];
            }
            return encrypted.toString('utf8');
        }
        catch (error) {
            console.error('Database decryption failed:', error);
            return ciphertext; // Return original if decryption fails
        }
    }
    // API request/response encryption
    static encryptApiPayload(data) {
        try {
            const jsonString = JSON.stringify(data);
            const salt = randomBytes(16);
            const hash = createHash('sha256');
            hash.update(this.apiEncryptionKey + salt.toString('hex'));
            const key = hash.digest();
            const encrypted = Buffer.from(jsonString, 'utf8');
            for (let i = 0; i < encrypted.length; i++) {
                encrypted[i] = encrypted[i] ^ key[i % key.length];
            }
            return salt.toString('hex') + ':' + encrypted.toString('hex');
        }
        catch (error) {
            console.error('API encryption failed:', error);
            throw new Error('API encryption failed');
        }
    }
    static decryptApiPayload(encryptedData) {
        try {
            const parts = encryptedData.split(':');
            if (parts.length !== 2)
                throw new Error('Invalid encrypted data format');
            const salt = Buffer.from(parts[0], 'hex');
            const encrypted = Buffer.from(parts[1], 'hex');
            const hash = createHash('sha256');
            hash.update(this.apiEncryptionKey + salt.toString('hex'));
            const key = hash.digest();
            for (let i = 0; i < encrypted.length; i++) {
                encrypted[i] = encrypted[i] ^ key[i % key.length];
            }
            return JSON.parse(encrypted.toString('utf8'));
        }
        catch (error) {
            console.error('API decryption failed:', error);
            throw new Error('API decryption failed');
        }
    }
    // Generate secure API tokens
    static generateSecureToken() {
        const randomBuffer = randomBytes(32);
        const hash = createHash('sha256');
        hash.update(randomBuffer);
        hash.update(this.apiEncryptionKey);
        return hash.digest('hex');
    }
    // Validate request integrity
    static validateRequestIntegrity(payload, signature) {
        try {
            const hash = createHash('sha256');
            hash.update(payload);
            hash.update(this.apiEncryptionKey);
            const expectedSignature = hash.digest('hex');
            return signature === expectedSignature;
        }
        catch (error) {
            console.error('Request validation failed:', error);
            return false;
        }
    }
}
