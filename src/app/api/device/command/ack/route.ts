import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';

export async function POST(request: NextRequest) {
  try {
    const { deviceId, commandId } = await request.json();

    if (!deviceId || !commandId) {
      return NextResponse.json(
        { success: false, error: 'Thiếu deviceId hoặc commandId' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const commandsCollection = db.collection('device_commands');

    let objectId;
    try {
      objectId = new ObjectId(commandId);
    } catch {
      return NextResponse.json(
        { success: false, error: 'commandId không hợp lệ' },
        { status: 400 }
      );
    }

    const result = await commandsCollection.updateOne(
      { _id: objectId, deviceId },
      { 
        $set: { 
          processed: true, 
          processedAt: new Date() 
        } 
      }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json(
        { success: false, error: 'Không tìm thấy command' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Đã xác nhận command'
    });

  } catch (error) {
    console.error('Command ack error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
