import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

export async function POST(request: NextRequest) {
  try {
    const { 
      deviceId, 
      status, 
      currentId, 
      completedCount, 
      totalCount, 
      failedCount, 
      currentStep,
      timestamp 
    } = await request.json();

    if (!deviceId) {
      return NextResponse.json(
        { success: false, error: 'Thiếu deviceId' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const devicesCollection = db.collection('devices');
    const progressCollection = db.collection('device_progress');

    // Cập nhật device
    const updateData: any = {
      lastSeen: new Date(),
      updatedAt: new Date()
    };
    
    if (status) updateData.status = status;
    if (currentId) updateData.currentId = currentId;
    if (typeof completedCount === 'number') updateData.totalFollowed = completedCount;
    if (typeof failedCount === 'number') updateData.failedCount = failedCount;
    if (currentStep) updateData.currentStep = currentStep;

    await devicesCollection.updateOne(
      { deviceId },
      { $set: updateData }
    );

    // Lưu lịch sử progress
    await progressCollection.insertOne({
      deviceId,
      status,
      currentId,
      completedCount,
      totalCount,
      failedCount,
      currentStep,
      timestamp: timestamp ? new Date(timestamp) : new Date(),
      createdAt: new Date()
    });

    return NextResponse.json({
      success: true,
      message: 'Đã cập nhật tiến độ'
    });

  } catch (error) {
    console.error('Progress error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
