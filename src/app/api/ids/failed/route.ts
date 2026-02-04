import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { verifyDeviceToken } from '@/lib/jwt';

export async function POST(request: NextRequest) {
  try {
    // CHẶN TOOL CŨ - Yêu cầu cả token và deviceId trong body
    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { success: false, error: 'Thiếu token xác thực', code: 'UNAUTHORIZED' },
        { status: 401 }
      );
    }

    const token = authHeader.substring(7);
    const deviceData = verifyDeviceToken(token);
    
    if (!deviceData) {
      return NextResponse.json(
        { success: false, error: 'Token không hợp lệ', code: 'UNAUTHORIZED' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { tiktokId, deviceId, error: errorMsg } = body;

    // CHẶN TOOL CŨ HOÀN TOÀN - Yêu cầu API version 2
    const apiVersion = request.headers.get('x-api-version') || body.apiVersion;
    if (apiVersion !== '2') {
      return NextResponse.json(
        { 
          success: false, 
          error: 'API đã được cập nhật lên version 2. Vui lòng cập nhật tool Android/Flutter. Thêm header "X-API-Version: 2" hoặc "apiVersion": "2" trong body.',
          code: 'DEPRECATED_API'
        },
        { status: 400 }
      );
    }

    if (!deviceId || !tiktokId) {
      return NextResponse.json(
        { success: false, error: 'Thiếu tiktokId hoặc deviceId' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');
    const devicesCollection = db.collection('devices');

    // Lấy thông tin ID hiện tại
    const currentDoc = await idsCollection.findOne({
      $or: [
        { id: tiktokId },
        { tiktokId: tiktokId }
      ]
    });

    if (!currentDoc) {
      return NextResponse.json(
        { success: false, error: 'Không tìm thấy ID' },
        { status: 404 }
      );
    }

    // Cập nhật trạng thái device trong fetchedBy
    const fetchedBy = currentDoc.fetchedBy || [];
    const deviceIndex = fetchedBy.findIndex((f: any) => 
      typeof f === 'object' ? f.deviceId === deviceId : f === deviceId
    );

    if (deviceIndex >= 0) {
      // Cập nhật device đã tồn tại
      if (typeof fetchedBy[deviceIndex] === 'object') {
        fetchedBy[deviceIndex].status = 'failed';
        fetchedBy[deviceIndex].failedAt = new Date();
        fetchedBy[deviceIndex].error = errorMsg || 'Unknown error';
      } else {
        fetchedBy[deviceIndex] = {
          deviceId: fetchedBy[deviceIndex],
          status: 'failed',
          fetchedAt: currentDoc.assignedAt || new Date(),
          failedAt: new Date(),
          error: errorMsg || 'Unknown error'
        };
      }
    } else {
      // THÊM MỚI device vào fetchedBy nếu chưa có (fix lỗi data)
      fetchedBy.push({
        deviceId: deviceId,
        status: 'failed',
        fetchedAt: new Date(),
        failedAt: new Date(),
        error: errorMsg || 'Unknown error'
      });
      console.log(`[FAILED] Device ${deviceId} không có trong fetchedBy, đã thêm mới`);
    }

    // Đếm số lượng theo status
    const completedCount = fetchedBy.filter((f: any) => 
      typeof f === 'object' && f.status === 'completed'
    ).length;
    const failedCount = fetchedBy.filter((f: any) => 
      typeof f === 'object' && f.status === 'failed'
    ).length;

    // Status ID vẫn là pending vì còn slot để các device khác fetch
    const maxFetchCount = currentDoc.maxFetchCount || 100;
    const newStatus = completedCount >= maxFetchCount ? 'completed' : 'pending';

    // Cập nhật ID
    await idsCollection.updateOne(
      { _id: currentDoc._id },
      {
        $set: {
          status: newStatus,
          fetchedBy: fetchedBy,
          assignedTo: null, // Reset assignedTo sau khi failed
          error: errorMsg || 'Unknown error',
          updatedAt: new Date()
        }
      }
    );

    // Cập nhật failedCount của device
    await devicesCollection.updateOne(
      { deviceId },
      {
        $inc: { failedCount: 1 },
        $set: { lastSeen: new Date(), updatedAt: new Date() }
      }
    );

    return NextResponse.json({
      success: true,
      data: {
        completedCount,
        failedCount,
        maxFetchCount
      },
      message: `Đã đánh dấu thất bại (${completedCount} hoàn thành, ${failedCount} lỗi / ${maxFetchCount})`
    });

  } catch (error) {
    console.error('IDs failed error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
