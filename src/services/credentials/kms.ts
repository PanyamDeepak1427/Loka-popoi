import crypto from 'crypto';

export interface GeneratedDataKey {
  plaintextDek: Buffer;
  encryptedDek: string;
  keyVersion: string;
}

/**
 * Provider-independent Key Management interface.
 * Supports LocalMasterKeyProvider (v1.0) and future cloud KMS adapters (e.g. AwsKmsProvider).
 */
export interface KeyManagementProvider {
  readonly providerName: string;
  generateDataKey(): Promise<GeneratedDataKey>;
  decryptDataKey(encryptedDek: string, keyVersion: string): Promise<Buffer>;
}

function getMasterKey(): Buffer {
  const configured = process.env.POPOI_VAULT_SECRET?.trim() || '';
  if (process.env.NODE_ENV === 'production' && configured.length < 32) {
    throw new Error('POPOI_VAULT_SECRET (min 32 chars) is required in production.');
  }
  const secret =
    configured ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    `popoi-dev-vault-${process.cwd()}`;
  return crypto.createHash('sha256').update(secret).digest();
}

export class LocalMasterKeyProvider implements KeyManagementProvider {
  readonly providerName = 'local-envelope-v1';

  async generateDataKey(): Promise<GeneratedDataKey> {
    const masterKey = getMasterKey();
    const plaintextDek = crypto.randomBytes(32);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, iv);
    const enc = Buffer.concat([cipher.update(plaintextDek), cipher.final()]);
    const tag = cipher.getAuthTag();
    const encryptedDek = `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
    return {
      plaintextDek,
      encryptedDek,
      keyVersion: this.providerName,
    };
  }

  async decryptDataKey(encryptedDek: string, _keyVersion: string): Promise<Buffer> {
    const [ivHex, tagHex, encHex] = encryptedDek.split(':');
    if (!ivHex || !tagHex || !encHex) {
      throw new Error('Malformed encrypted DEK payload.');
    }
    const masterKey = getMasterKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
  }
}

let cachedKms: KeyManagementProvider | null = null;

export function getKmsProvider(): KeyManagementProvider {
  if (!cachedKms) {
    // Future: switch on process.env.POPOI_KMS_PROVIDER === 'aws-kms' to return AwsKmsProvider
    cachedKms = new LocalMasterKeyProvider();
  }
  return cachedKms;
}
