import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { generateDeviceToken } from '@/lib/jwt';
import { Device } from '@/types';

export async function POST(request: NextRequest) {
  try {
    const { deviceName, deviceId } = await request.json();

    if (!deviceName || !deviceId) {
      return NextResponse.json(
        { success: false, error: 'Thiếu thông tin thiết bị' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const devicesCollection = db.collection<Device>('devices');

    // Check if device already exists
    const existingDevice = await devicesCollection.findOne({ deviceId });
    
    let device: Device;
    if (existingDevice) {
      // Update existing device
      device = {
        ...existingDevice,
        deviceName,
        status: 'online',
        lastSeen: new Date(),
        updatedAt: new Date(),
      };
      
      await devicesCollection.updateOne(
        { deviceId },
        { 
          $set: {
            deviceName,
            status: 'online',
            lastSeen: new Date(),
            updatedAt: new Date(),
          }
        }
      );
    } else {
      // Create new device - không gán _id, để MongoDB tự tạo
      const newDevice = {
        deviceId,
        deviceName,
        status: 'online',
        lastSeen: new Date(),
        totalFollowed: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      
      await devicesCollection.insertOne(newDevice as any);
      device = { ...newDevice, _id: '' } as Device;
    }

    // Generate token
    const token = generateDeviceToken(device);

    return NextResponse.json({
      success: true,
      data: {
        token,
        device: {
          deviceId: device.deviceId,
          deviceName: device.deviceName,
          status: device.status,
          totalFollowed: device.totalFollowed,
        }
      }
    });

  } catch (error) {
    console.error('Device registration error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server nội bộ' },
      { status: 500 }
    );
  }
}
