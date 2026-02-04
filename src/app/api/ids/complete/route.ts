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
    const { tiktokId, deviceId, status } = body;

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
        fetchedBy[deviceIndex].status = 'completed';
        fetchedBy[deviceIndex].completedAt = new Date();
      } else {
        fetchedBy[deviceIndex] = {
          deviceId: fetchedBy[deviceIndex],
          status: 'completed',
          fetchedAt: currentDoc.assignedAt || new Date(),
          completedAt: new Date()
        };
      }
    } else {
      // THÊM MỚI device vào fetchedBy nếu chưa có (fix lỗi data)
      fetchedBy.push({
        deviceId: deviceId,
        status: 'completed',
        fetchedAt: new Date(),
        completedAt: new Date()
      });
      console.log(`[COMPLETE] Device ${deviceId} không có trong fetchedBy, đã thêm mới`);
    }

    // Đếm số lượng completed trong fetchedBy
    const completedCount = fetchedBy.filter((f: any) => 
      typeof f === 'object' && f.status === 'completed'
    ).length;

    // Kiểm tra xem đã đủ maxFetchCount chưa để set status
    const maxFetchCount = currentDoc.maxFetchCount || 100;
    const newStatus = completedCount >= maxFetchCount ? 'completed' : 'pending';

    // Cập nhật ID
    await idsCollection.updateOne(
      { _id: currentDoc._id },
      {
        $set: {
          status: newStatus,
          fetchedBy: fetchedBy,
          assignedTo: null, // Reset assignedTo sau khi complete
          updatedAt: new Date()
        }
      }
    );

    // Cập nhật totalFollowed và successCount của device
    await devicesCollection.updateOne(
      { deviceId },
      {
        $inc: { totalFollowed: 1, successCount: 1 },
        $set: { lastSeen: new Date(), updatedAt: new Date() }
      }
    );

    return NextResponse.json({
      success: true,
      data: {
        completedCount,
        maxFetchCount,
        isFullyCompleted: completedCount >= maxFetchCount
      },
      message: completedCount >= maxFetchCount 
        ? 'ID đã hoàn thành đủ số lượng fetch' 
        : `Đã đánh dấu hoàn thành (${completedCount}/${maxFetchCount})`
    });

  } catch (error) {
    console.error('IDs complete error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
