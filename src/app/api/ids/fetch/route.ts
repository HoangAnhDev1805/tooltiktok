import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { verifyDeviceToken } from '@/lib/jwt';
import { TikTokId } from '@/types';
import { ObjectId } from 'mongodb';

export async function POST(request: NextRequest) {
  try {
    // Verify authentication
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
    
    // CHẶN TOOL CŨ HOÀN TOÀN - Yêu cầu API version 2
    const apiVersion = request.headers.get('x-api-version') || body.apiVersion;
    if (apiVersion !== '2') {
      return NextResponse.json(
        { 
          success: false, 
          error: 'API đã được cập nhật lên version 2. Vui lòng cập nhật tool Android/Flutter. Thêm header "X-API-Version: 2" hoặc "apiVersion": "2" trong body.', 
          code: 'DEPRECATED_API',
          requiredFormat: {
            method: 'POST',
            headers: { 'X-API-Version': '2' },
            body: { deviceId: 'string (required)', limit: 'number (optional)', apiVersion: '2' }
          }
        },
        { status: 400 }
      );
    }
    
    // Bắt buộc phải có deviceId trong body
    if (!body.deviceId) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Thiếu deviceId trong body request.', 
          code: 'INVALID_REQUEST'
        },
        { status: 400 }
      );
    }
    
    const deviceId = body.deviceId;
    const limit = body.limit || 1;

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');
    const devicesCollection = db.collection('devices');

    // Update device last seen (KHÔNG tăng fetchCount ở đây, chỉ tăng khi thực sự fetch ID mới)
    await devicesCollection.updateOne(
      { deviceId },
      { 
        $set: { 
          lastSeen: new Date(),
          status: 'busy',
          isRunning: true
        }
      }
    );

    const now = new Date();
    let availableIds: any[] = [];
    let isReturningPendingId = false;

    // BƯỚC 1: Kiểm tra xem device có ID nào đang "assigned" hoặc "failed" chưa hoàn thành không
    // Nếu có → trả lại ID đó thay vì ID mới
    const pendingIdForDevice = await idsCollection.findOne({
      status: 'pending',
      'fetchedBy': {
        $elemMatch: {
          deviceId: deviceId,
          status: { $in: ['assigned', 'failed'] }
        }
      }
    }, { sort: { createdAt: 1 } });

    if (pendingIdForDevice) {
      // Tìm thấy ID mà device đang xử lý dở hoặc bị lỗi → trả lại ID này
      const fetchedBy = pendingIdForDevice.fetchedBy || [];
      const deviceEntryIndex = fetchedBy.findIndex((f: any) => 
        typeof f === 'object' && f.deviceId === deviceId && (f.status === 'assigned' || f.status === 'failed')
      );

      if (deviceEntryIndex >= 0) {
        // Nếu status là failed → reset về assigned
        if (fetchedBy[deviceEntryIndex].status === 'failed') {
          fetchedBy[deviceEntryIndex].status = 'assigned';
          fetchedBy[deviceEntryIndex].fetchedAt = now;
          delete fetchedBy[deviceEntryIndex].failedAt;
          delete fetchedBy[deviceEntryIndex].error;

          await idsCollection.updateOne(
            { _id: pendingIdForDevice._id },
            { 
              $set: { 
                fetchedBy: fetchedBy,
                assignedTo: deviceId,
                assignedAt: now,
                updatedAt: now
              }
            }
          );
        }

        availableIds = [pendingIdForDevice];
        isReturningPendingId = true;
      }
    }

    // BƯỚC 2: Nếu không có ID đang xử lý dở → tìm ID mới
    if (availableIds.length === 0) {
      // Lấy tất cả IDs pending theo thứ tự FIFO
      const allPendingIds = await idsCollection.find({ status: 'pending' })
        .sort({ createdAt: 1 })
        .toArray();
      
      // Tìm ID đầu tiên mà device này chưa fetch VÀ còn quota
      for (const id of allPendingIds) {
        const fetchCount = id.fetchCount || 0;
        const maxFetchCount = id.maxFetchCount || 100;
        
        // Kiểm tra còn quota không
        if (fetchCount >= maxFetchCount) continue;
        
        // Kiểm tra device đã fetch ID này chưa
        const fetchedBy = id.fetchedBy || [];
        const deviceAlreadyFetched = fetchedBy.some((f: any) => {
          if (typeof f === 'object' && f.deviceId) {
            return f.deviceId === deviceId;
          }
          return f === deviceId;
        });
        
        // Nếu device chưa fetch ID này → đây là ID cần trả về
        if (!deviceAlreadyFetched) {
          availableIds = [id];
          break;
        }
      }
    }

    // Get stats - chỉ có pending và completed
    const statsAgg = await idsCollection.aggregate([
      {
        $addFields: {
          _fetchCount: { $ifNull: ['$fetchCount', 0] },
          _maxFetchCount: { $ifNull: ['$maxFetchCount', 100] }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          totalFetchSlots: { $sum: '$_maxFetchCount' },
          usedFetchSlots: { $sum: '$_fetchCount' },
          completedIds: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          pendingIds: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } }
        }
      }
    ]).toArray();

    const s = statsAgg[0] || { total: 0, totalFetchSlots: 0, usedFetchSlots: 0, completedIds: 0, pendingIds: 0 };

    const stats = {
      total: s.total,
      totalFetchSlots: s.totalFetchSlots,
      usedFetchSlots: s.usedFetchSlots,
      remainingFetchSlots: s.totalFetchSlots - s.usedFetchSlots,
      pending: s.pendingIds,
      completed: s.completedIds,
      available: s.totalFetchSlots - s.usedFetchSlots
    };

    if (availableIds.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          ids: [],
          stats,
          message: isReturningPendingId 
            ? 'Không có ID nào đang chờ xử lý' 
            : 'Không có ID nào khả dụng cho thiết bị này'
        }
      });
    }

    // Nếu đây là ID mới (không phải trả lại ID cũ) → cập nhật fetchedBy và tăng counter
    if (!isReturningPendingId) {
      for (const id of availableIds) {
        const fetchEntry = {
          deviceId: deviceId,
          status: 'assigned',
          fetchedAt: now
        };
        
        await idsCollection.updateOne(
          { _id: id._id },
          {
            $set: {
              assignedTo: deviceId,
              assignedAt: now,
              updatedAt: now
            },
            $push: { fetchedBy: fetchEntry } as any,
            $inc: { fetchCount: 1 }
          }
        );

        // Tăng fetchCount cho device khi fetch ID mới
        await devicesCollection.updateOne(
          { deviceId },
          { $inc: { fetchCount: 1 } }
        );
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        ids: availableIds.map((id: any) => ({
          _id: id._id.toString(),
          id: id.id || id.tiktokId || '',
          tiktokId: id.id || id.tiktokId || '',
          status: 'pending',
          assignedTo: deviceId,
          fetchCount: isReturningPendingId ? (id.fetchCount || 0) : (id.fetchCount || 0) + 1,
          maxFetchCount: id.maxFetchCount || 100,
          isRetry: isReturningPendingId // Thông báo cho client biết đây là ID retry
        })),
        stats
      }
    });

  } catch (error) {
    console.error('Fetch IDs error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server nội bộ', code: 'SERVER_ERROR' },
      { status: 500 }
    );
  }
}
