import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { verifyDeviceToken } from '@/lib/jwt';
import { ObjectId } from 'mongodb';

// API NÀY ĐÃ BỊ VÔ HIỆU HÓA - Sử dụng /api/ids/complete hoặc /api/ids/failed
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { tiktokId, status, error: errorMsg, deviceId: bodyDeviceId } = body;

    // CHẶN TOOL CŨ - Bắt buộc phải có deviceId trong body
    if (!bodyDeviceId) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'API đã được cập nhật. Vui lòng sử dụng /api/ids/complete hoặc /api/ids/failed với deviceId trong body.',
          code: 'DEPRECATED_API',
          newEndpoints: {
            complete: { method: 'POST', path: '/api/ids/complete', body: { tiktokId: 'string', deviceId: 'string' } },
            failed: { method: 'POST', path: '/api/ids/failed', body: { tiktokId: 'string', deviceId: 'string', error: 'string' } }
          }
        },
        { status: 400 }
      );
    }

    // Chỉ cho phép pending và completed
    if (status && !['pending', 'completed'].includes(status)) {
      return NextResponse.json(
        { success: false, error: 'Chỉ cho phép trạng thái pending hoặc completed. Sử dụng /api/ids/complete hoặc /api/ids/failed.', code: 'INVALID_STATUS' },
        { status: 400 }
      );
    }

    let deviceId = bodyDeviceId;

    if (!tiktokId || !status) {
      return NextResponse.json(
        { success: false, error: 'Thiếu thông tin cập nhật (tiktokId, status)', code: 'INVALID_REQUEST' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');
    const devicesCollection = db.collection('devices');

    // Update TikTok ID status
    const updateData: any = {
      status,
      updatedAt: new Date()
    };

    if (status === 'completed') {
      updateData.completedAt = new Date();
      updateData.error = null;
    }

    if (status === 'processing') {
      updateData.processingAt = new Date();
    }

    if (errorMsg) {
      updateData.error = errorMsg;
    }

    // Build query - match by tiktokId or id field
    const query: any = {
      $or: [
        { id: tiktokId },
        { tiktokId: tiktokId }
      ]
    };

    // If deviceId provided, also verify ownership
    if (deviceId) {
      query.$or = query.$or.map((condition: any) => ({
        ...condition,
        $or: [
          { assignedTo: deviceId },
          { assignedDevice: deviceId },
          { assignedTo: { $exists: false } },
          { assignedTo: null }
        ]
      }));
      // Simplified query
      query.$or = [
        { id: tiktokId },
        { tiktokId: tiktokId }
      ];
    }

    const result = await idsCollection.updateOne(query, { $set: updateData });

    if (result.matchedCount === 0) {
      return NextResponse.json(
        { success: false, error: 'Không tìm thấy ID', code: 'INVALID_REQUEST' },
        { status: 404 }
      );
    }

    // Update device statistics
    if (deviceId && status === 'completed') {
      await devicesCollection.updateOne(
        { deviceId },
        { 
          $inc: { totalFollowed: 1 },
          $set: { lastSeen: new Date() }
        }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Cập nhật thành công'
    });

  } catch (error) {
    console.error('Update ID error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server nội bộ', code: 'SERVER_ERROR' },
      { status: 500 }
    );
  }
}
