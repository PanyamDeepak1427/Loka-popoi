import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getKmsProvider } from './kms';
import { appDataPath } from '@/lib/appDataPath';

interface VaultEntry {
  userId?: string;
  provider: string;
  iv: string;
  tag: string;
  ciphertext: string;
  encryptedDek?: string;
  kmsKeyVersion?: string;
  masked: string;
  revokedAt?: string | null;
  updatedAt: string;
}

const VAULT_FILE = appDataPath('.popoi-vault.json');

function getLegacyVaultKey(): Buffer {
  const secret =
    process.env.POPOI_VAULT_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    `popoi-local-vault-${process.cwd()}`;
  return crypto.createHash('sha256').update(secret).digest();
}

function readVault(): Record<string, VaultEntry> {
  try {
    if (!fs.existsSync(VAULT_FILE)) return {};
    return JSON.parse(fs.readFileSync(VAULT_FILE, 'utf8')) as Record<string, VaultEntry>;
  } catch {
    return {};
  }
}

function writeVault(data: Record<string, VaultEntry>): void {
  fs.writeFileSync(VAULT_FILE, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '****';
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

export async function storeEncryptedCredential(
  provider: string,
  apiKey: string,
  userId = 'local-dev-user'
): Promise<{
  credentialRef: string;
  masked: string;
  kmsKeyVersion: string;
}> {
  const kms = getKmsProvider();
  const { plaintextDek, encryptedDek, keyVersion } = await kms.generateDataKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', plaintextDek, iv);
  const encrypted = Buffer.concat([cipher.update(apiKey.trim(), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  const credentialRef = `cred_${provider.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${crypto
    .createHash('sha256')
    .update(`${userId}:${provider}`)
    .digest('hex')
    .slice(0, 10)}`;

  const masked = maskApiKey(apiKey);
  const vault = readVault();
  vault[credentialRef] = {
    userId,
    provider,
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encrypted.toString('hex'),
    encryptedDek,
    kmsKeyVersion: keyVersion,
    masked,
    revokedAt: null,
    updatedAt: new Date().toISOString(),
  };
  writeVault(vault);
  return { credentialRef, masked, kmsKeyVersion: keyVersion };
}

export async function resolveDecryptedCredential(
  credentialRef: string,
  expectedUserId?: string
): Promise<string | null> {
  const vault = readVault();
  const entry = vault[credentialRef];
  if (!entry || entry.revokedAt) return null;

  // Enforce ownership when userId is tracked and caller supplies expectedUserId
  if (expectedUserId && entry.userId && entry.userId !== expectedUserId) {
    return null;
  }

  try {
    const key =
      entry.encryptedDek && entry.kmsKeyVersion
        ? await getKmsProvider().decryptDataKey(entry.encryptedDek, entry.kmsKeyVersion)
        : getLegacyVaultKey();

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(entry.iv, 'hex'));
    decipher.setAuthTag(Buffer.from(entry.tag, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(entry.ciphertext, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function listCredentialMetadata(userId?: string): {
  credentialRef: string;
  provider: string;
  masked: string;
  kmsKeyVersion?: string;
  revokedAt?: string | null;
  updatedAt: string;
}[] {
  const vault = readVault();
  return Object.entries(vault)
    .filter(([, entry]) => !userId || !entry.userId || entry.userId === userId)
    .map(([credentialRef, entry]) => ({
      credentialRef,
      provider: entry.provider,
      masked: entry.masked,
      kmsKeyVersion: entry.kmsKeyVersion,
      revokedAt: entry.revokedAt ?? null,
      updatedAt: entry.updatedAt,
    }));
}

export async function rotateEncryptedCredential(
  credentialRef: string,
  newApiKey: string,
  expectedUserId?: string
): Promise<{
  credentialRef: string;
  provider: string;
  masked: string;
  kmsKeyVersion: string;
} | null> {
  const vault = readVault();
  const existing = vault[credentialRef];
  if (!existing) return null;
  if (expectedUserId && existing.userId && existing.userId !== expectedUserId) {
    return null;
  }

  const kms = getKmsProvider();
  const { plaintextDek, encryptedDek, keyVersion } = await kms.generateDataKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', plaintextDek, iv);
  const encrypted = Buffer.concat([cipher.update(newApiKey.trim(), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const masked = maskApiKey(newApiKey);

  vault[credentialRef] = {
    userId: existing.userId || expectedUserId || 'local-dev-user',
    provider: existing.provider,
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encrypted.toString('hex'),
    encryptedDek,
    kmsKeyVersion: keyVersion,
    masked,
    revokedAt: null,
    updatedAt: new Date().toISOString(),
  };
  writeVault(vault);
  return { credentialRef, provider: existing.provider, masked, kmsKeyVersion: keyVersion };
}

export function revokeEncryptedCredential(credentialRef: string, expectedUserId?: string): boolean {
  const vault = readVault();
  const existing = vault[credentialRef];
  if (!existing) return false;
  if (expectedUserId && existing.userId && existing.userId !== expectedUserId) {
    return false;
  }
  existing.revokedAt = new Date().toISOString();
  existing.updatedAt = new Date().toISOString();
  writeVault(vault);
  return true;
}

export function deleteEncryptedCredential(credentialRef: string, expectedUserId?: string): boolean {
  const vault = readVault();
  const existing = vault[credentialRef];
  if (!existing) return false;
  if (expectedUserId && existing.userId && existing.userId !== expectedUserId) {
    return false;
  }
  delete vault[credentialRef];
  writeVault(vault);
  return true;
}
