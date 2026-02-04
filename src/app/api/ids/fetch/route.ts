// FIX: Race condition khi nhiều device fetch cùng lúc
// Dùng findOneAndUpdate() atomic thay vì find() + updateOne() riêng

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

    // Update device last seen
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
    let resultId: any = null;
    let isReturningPendingId = false;

    // ============================================================
    // BƯỚC 1: Kiểm tra device có ID nào đang "assigned" hoặc "failed" không
    // Nếu có → trả lại ID đó (ưu tiên retry trước)
    // ============================================================
    const pendingIdForDevice = await idsCollection.findOneAndUpdate(
      {
        status: 'pending',
        'fetchedBy': {
          $elemMatch: {
            deviceId: deviceId,
            status: { $in: ['assigned', 'failed'] }
          }
        }
      },
      {
        $set: {
          'fetchedBy.$[elem].status': 'assigned',
          'fetchedBy.$[elem].fetchedAt': now,
          assignedTo: deviceId,
          assignedAt: now,
          updatedAt: now
        },
        $unset: {
          'fetchedBy.$[elem].failedAt': '',
          'fetchedBy.$[elem].error': ''
        }
      },
      {
        arrayFilters: [{ 'elem.deviceId': deviceId, 'elem.status': { $in: ['assigned', 'failed'] } }],
        returnDocument: 'after'
      }
    );

    if (pendingIdForDevice) {
      resultId = pendingIdForDevice;
      isReturningPendingId = true;
      console.log(`[FETCH] Device ${deviceId} - Retry ID: ${resultId.tiktokId || resultId.id}`);
    }

    // ============================================================
    // BƯỚC 2: Nếu không có ID retry → tìm ID MỚI RANDOM (ATOMIC)
    // Dùng aggregation $sample để lấy random, sau đó findOneAndUpdate
    // ============================================================
    if (!resultId) {
      // Lấy random 1 ID pending mà device chưa fetch
      const randomIds = await idsCollection.aggregate([
        {
          $match: {
            status: 'pending',
            $expr: { 
              $lt: [
                { $ifNull: ['$fetchCount', 0] }, 
                { $ifNull: ['$maxFetchCount', 100] }
              ] 
            },
            'fetchedBy.deviceId': { $ne: deviceId }  // Device này chưa fetch
          }
        },
        { $sample: { size: 1 } }  // Lấy random 1 ID
      ]).toArray();

      if (randomIds.length > 0) {
        // Dùng findOneAndUpdate với _id cụ thể để đảm bảo atomic
        const newId = await idsCollection.findOneAndUpdate(
          {
            _id: randomIds[0]._id,
            status: 'pending',
            'fetchedBy.deviceId': { $ne: deviceId }  // Double check
          },
          {
            $set: {
              assignedTo: deviceId,
              assignedAt: now,
              updatedAt: now
            },
            $push: {
              fetchedBy: {
                deviceId: deviceId,
                status: 'assigned',
                fetchedAt: now
              }
            } as any,
            $inc: { fetchCount: 1 }
          },
          {
            returnDocument: 'after'
          }
        );

        if (newId) {
          resultId = newId;
          isReturningPendingId = false;
          console.log(`[FETCH] Device ${deviceId} - Random ID: ${resultId.tiktokId || resultId.id}`);

          // Tăng fetchCount cho device
          await devicesCollection.updateOne(
            { deviceId },
            { $inc: { fetchCount: 1 } }
          );
        }
      }
    }

    // ============================================================
    // Get stats
    // ============================================================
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

    // ============================================================
    // Không có ID khả dụng
    // ============================================================
    if (!resultId) {
      console.log(`[FETCH] Device ${deviceId} - No IDs available`);
      return NextResponse.json({
        success: true,
        data: {
          ids: [],
          stats,
          message: 'Không có ID nào khả dụng cho thiết bị này'
        }
      });
    }

    // ============================================================
    // Trả về ID
    // ============================================================
    return NextResponse.json({
      success: true,
      data: {
        ids: [{
          _id: resultId._id.toString(),
          id: resultId.id || resultId.tiktokId || '',
          tiktokId: resultId.id || resultId.tiktokId || '',
          status: 'pending',
          assignedTo: deviceId,
          fetchCount: resultId.fetchCount || 1,
          maxFetchCount: resultId.maxFetchCount || 100,
          isRetry: isReturningPendingId
        }],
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
