import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';

export const dynamic = 'force-dynamic';

// GET: Device polling để lấy command từ web
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const deviceId = searchParams.get('deviceId');

    if (!deviceId) {
      return NextResponse.json(
        { success: false, error: 'Thiếu deviceId' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const commandsCollection = db.collection('device_commands');

    // Lấy command chưa xử lý mới nhất
    const command = await commandsCollection.findOne(
      { deviceId, processed: false },
      { sort: { createdAt: -1 } }
    );

    if (!command) {
      return NextResponse.json({
        success: true,
        data: null
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        commandId: command._id.toString(),
        command: command.command,
        params: command.params || command.config || null,
        createdAt: command.createdAt
      }
    });

  } catch (error) {
    console.error('Get command error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}

// POST: Admin gửi command đến device
export async function POST(request: NextRequest) {
  try {
    const { deviceId, command, params, config } = await request.json();

    if (!deviceId || !command) {
      return NextResponse.json(
        { success: false, error: 'Thiếu thông tin deviceId hoặc command' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const devicesCollection = db.collection('devices');
    const commandsCollection = db.collection('device_commands');

    const device = await devicesCollection.findOne({ deviceId });
    if (!device) {
      return NextResponse.json(
        { success: false, error: 'Không tìm thấy thiết bị', code: 'DEVICE_NOT_FOUND' },
        { status: 404 }
      );
    }

    // Xóa các command cũ chưa xử lý của device này
    await commandsCollection.deleteMany({ deviceId, processed: false });

    const commandParams = params || config || null;

    switch (command) {
      case 'start':
        await devicesCollection.updateOne(
          { deviceId },
          { $set: { status: 'busy', isRunning: true, lastSeen: new Date(), updatedAt: new Date() } }
        );
        await commandsCollection.insertOne({
          deviceId,
          command: 'start',
          params: commandParams,
          createdAt: new Date(),
          processed: false
        });
        break;

      case 'stop':
        await devicesCollection.updateOne(
          { deviceId },
          { $set: { status: 'online', isRunning: false, currentId: null, currentStep: null, lastSeen: new Date(), updatedAt: new Date() } }
        );
        await commandsCollection.insertOne({
          deviceId,
          command: 'stop',
          createdAt: new Date(),
          processed: false
        });
        break;

      case 'pause':
        await devicesCollection.updateOne(
          { deviceId },
          { $set: { status: 'online', isRunning: false, currentStep: 'Tạm dừng', lastSeen: new Date(), updatedAt: new Date() } }
        );
        await commandsCollection.insertOne({
          deviceId,
          command: 'pause',
          createdAt: new Date(),
          processed: false
        });
        break;

      case 'resume':
        await devicesCollection.updateOne(
          { deviceId },
          { $set: { status: 'busy', isRunning: true, lastSeen: new Date(), updatedAt: new Date() } }
        );
        await commandsCollection.insertOne({
          deviceId,
          command: 'resume',
          createdAt: new Date(),
          processed: false
        });
        break;

      case 'config':
        await commandsCollection.insertOne({
          deviceId,
          command: 'config',
          params: commandParams,
          createdAt: new Date(),
          processed: false
        });
        break;

      case 'remove':
        await devicesCollection.deleteOne({ deviceId });
        await commandsCollection.deleteMany({ deviceId });
        break;

      default:
        return NextResponse.json(
          { success: false, error: 'Lệnh không hợp lệ', code: 'INVALID_REQUEST' },
          { status: 400 }
        );
    }

    return NextResponse.json({
      success: true,
      message: `Đã gửi lệnh ${command} đến thiết bị`
    });

  } catch (error) {
    console.error('Device command error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server', code: 'SERVER_ERROR' },
      { status: 500 }
    );
  }
}
