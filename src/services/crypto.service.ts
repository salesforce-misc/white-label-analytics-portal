import crypto from 'crypto';

export class CryptoService {
  private static ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || '';
  private static ALGORITHM = 'aes-256-gcm';

  // Generate RSA key pair for UAT
  static generateRSAKeyPair(): { publicKey: string; privateKey: string; keyId: string } {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const keyId = crypto.randomUUID();

    console.log('✅ RSA key pair generated. Key ID:', keyId);

    return { publicKey, privateKey, keyId };
  }

  // Encrypt sensitive data (private keys, PAT secrets)
  static encrypt(text: string): string {
    if (!this.ENCRYPTION_KEY) {
      throw new Error(
        'ENCRYPTION_KEY environment variable not set. ' +
        'Please configure the encryption key to secure sensitive data. ' +
        'Visit Admin → Setup Encryption Key in the portal for setup instructions.'
      );
    }

    if (this.ENCRYPTION_KEY.length !== 64) {
      throw new Error(
        'ENCRYPTION_KEY must be 64 characters (32 bytes in hex). ' +
        'Visit Admin → Setup Encryption Key to generate a new key.'
      );
    }

    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(
      this.ALGORITHM,
      Buffer.from(this.ENCRYPTION_KEY, 'hex'),
      iv
    );

    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  }

  // Decrypt sensitive data
  static decrypt(encryptedText: string): string {
    if (!this.ENCRYPTION_KEY) {
      throw new Error(
        'ENCRYPTION_KEY environment variable not set. ' +
        'Please configure the encryption key to decrypt sensitive data. ' +
        'Visit Admin → Setup Encryption Key in the portal for setup instructions.'
      );
    }

    const [ivHex, authTagHex, encrypted] = encryptedText.split(':');

    if (!ivHex || !authTagHex || !encrypted) {
      throw new Error('Invalid encrypted text format');
    }

    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');

    const decipher = crypto.createDecipheriv(
      this.ALGORITHM,
      Buffer.from(this.ENCRYPTION_KEY, 'hex'),
      iv
    );
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  // Generate random encryption key (for initial setup)
  static generateEncryptionKey(): string {
    return crypto.randomBytes(32).toString('hex');
  }
}
