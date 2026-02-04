import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

export async function POST(request: NextRequest) {
  try {
    const { deviceId, status, isRunning, currentId, totalFollowed, failedCount } = await request.json();

    if (!deviceId) {
      return NextResponse.json(
        { success: false, error: 'Thiếu deviceId' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const devicesCollection = db.collection('devices');

    const updateData: any = {
      lastSeen: new Date(),
      updatedAt: new Date()
    };

    if (status) updateData.status = status;
    if (typeof isRunning === 'boolean') updateData.isRunning = isRunning;
    if (currentId) updateData.currentId = currentId;
    if (typeof totalFollowed === 'number') updateData.totalFollowed = totalFollowed;
    if (typeof failedCount === 'number') updateData.failedCount = failedCount;

    const result = await devicesCollection.updateOne(
      { deviceId },
      { $set: updateData }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json(
        { success: false, error: 'Không tìm thấy thiết bị' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Đã cập nhật trạng thái thiết bị'
    });

  } catch (error) {
    console.error('Device status error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
