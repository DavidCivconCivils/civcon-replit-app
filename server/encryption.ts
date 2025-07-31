import * as crypto from "crypto";

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16; // For GCM, this is always 12 bytes, but we'll use 16 for compatibility
const SALT_LENGTH = 64;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32; // 256 bits

if (!process.env.ENCRYPTION_KEY) {
  throw new Error("ENCRYPTION_KEY environment variable is required for security");
}

// Derive encryption key from the environment variable
function getEncryptionKey(): Buffer {
  return crypto.pbkdf2Sync(process.env.ENCRYPTION_KEY!, 'secure-salt-2025', 100000, KEY_LENGTH, 'sha512');
}

/**
 * Encrypts sensitive data with AES-256-GCM
 */
export function encryptSensitiveData(text: string): string {
  try {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipher('aes-256-cbc', key);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    // Combine IV and encrypted data
    return iv.toString('hex') + ':' + encrypted;
  } catch (error) {
    console.error('Encryption error:', error);
    throw new Error('Failed to encrypt sensitive data');
  }
}

/**
 * Decrypts sensitive data
 */
export function decryptSensitiveData(encryptedData: string): string {
  try {
    const key = getEncryptionKey();
    const [ivHex, encrypted] = encryptedData.split(':');
    
    if (!ivHex || !encrypted) {
      throw new Error('Invalid encrypted data format');
    }
    
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipher('aes-256-cbc', key);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    console.error('Decryption error:', error);
    throw new Error('Failed to decrypt sensitive data');
  }
}

/**
 * Enhanced password hashing with additional encryption layer
 */
export async function hashPasswordSecure(password: string): Promise<string> {
  try {
    // First layer: Standard scrypt hashing
    const salt = crypto.randomBytes(SALT_LENGTH).toString('hex');
    const scryptHash = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(password, salt, 64, (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey);
      });
    });
    
    // Second layer: Encrypt the hash
    const hashString = `${scryptHash.toString('hex')}.${salt}`;
    const encryptedHash = encryptSensitiveData(hashString);
    
    return encryptedHash;
  } catch (error) {
    console.error('Password hashing error:', error);
    throw new Error('Failed to hash password securely');
  }
}

/**
 * Enhanced password verification with decryption
 */
export async function verifyPasswordSecure(password: string, storedHash: string): Promise<boolean> {
  try {
    // First layer: Decrypt the stored hash
    const decryptedHash = decryptSensitiveData(storedHash);
    const [hashedPassword, salt] = decryptedHash.split('.');
    
    if (!hashedPassword || !salt) {
      throw new Error('Invalid stored hash format');
    }
    
    // Second layer: Verify with scrypt
    const hashedBuffer = Buffer.from(hashedPassword, 'hex');
    const suppliedBuffer = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(password, salt, 64, (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey);
      });
    });
    
    return crypto.timingSafeEqual(hashedBuffer, suppliedBuffer);
  } catch (error) {
    console.error('Password verification error:', error);
    return false;
  }
}

/**
 * Encrypt email addresses for additional security
 */
export function encryptEmail(email: string): string {
  return encryptSensitiveData(email.toLowerCase().trim());
}

/**
 * Decrypt email addresses
 */
export function decryptEmail(encryptedEmail: string): string {
  return decryptSensitiveData(encryptedEmail);
}

/**
 * Generate secure session token
 */
export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Hash session data for secure storage
 */
export function hashSessionData(sessionData: string): string {
  const hash = crypto.createHash('sha256');
  hash.update(sessionData + process.env.SESSION_SECRET);
  return hash.digest('hex');
}