import jwt from 'jsonwebtoken';
import { Device } from '@/types';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

export function generateDeviceToken(device: Device): string {
  return jwt.sign(
    { 
      deviceId: device.deviceId,
      deviceName: device.deviceName 
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function verifyDeviceToken(token: string): { deviceId: string; deviceName: string } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { deviceId: string; deviceName: string };
  } catch (error) {
    return null;
  }
}

export function generateApiKey(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 32; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}
