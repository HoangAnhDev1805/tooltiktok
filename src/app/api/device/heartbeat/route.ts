import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

export async function POST(request: NextRequest) {
  try {
    const { deviceId, isRunning, currentId } = await request.json();

    if (!deviceId) {
      return NextResponse.json(
        { success: false, error: 'Thiếu deviceId' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const devicesCollection = db.collection('devices');
    const commandsCollection = db.collection('device_commands');

    // Cập nhật lastSeen và status
    const updateData: any = {
      lastSeen: new Date(),
      updatedAt: new Date()
    };
    
    if (typeof isRunning === 'boolean') {
      updateData.isRunning = isRunning;
      updateData.status = isRunning ? 'busy' : 'online';
    }
    if (currentId) updateData.currentId = currentId;

    await devicesCollection.updateOne(
      { deviceId },
      { $set: updateData }
    );

    // Kiểm tra có command chưa xử lý không
    const pendingCommand = await commandsCollection.findOne({
      deviceId,
      processed: false
    }, {
      sort: { createdAt: -1 }
    });

    return NextResponse.json({
      success: true,
      data: {
        command: pendingCommand ? {
          commandId: pendingCommand._id.toString(),
          command: pendingCommand.command,
          config: pendingCommand.config,
          createdAt: pendingCommand.createdAt
        } : null
      }
    });

  } catch (error) {
    console.error('Heartbeat error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
