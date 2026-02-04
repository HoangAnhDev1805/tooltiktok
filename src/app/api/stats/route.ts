import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { verifyDeviceToken } from '@/lib/jwt';
import { verifyAdminToken } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    // Verify authentication - support both admin cookie and device token
    const authHeader = request.headers.get('authorization');
    const adminToken = request.cookies.get('admin_token')?.value;
    
    let isAuthenticated = false;
    
    // Check admin cookie first
    if (adminToken) {
      const adminData = await verifyAdminToken(adminToken);
      if (adminData) isAuthenticated = true;
    }
    
    // Check device token if no admin cookie
    if (!isAuthenticated && authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const deviceData = verifyDeviceToken(token);
      if (deviceData) isAuthenticated = true;
    }
    
    if (!isAuthenticated) {
      return NextResponse.json(
        { success: false, error: 'Thiếu token xác thực' },
        { status: 401 }
      );
    }

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');
    const devicesCollection = db.collection('devices');

    // Get today's date range
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Get fetch-based statistics using aggregation
    const fetchStatsAgg = await idsCollection.aggregate([
      {
        $addFields: {
          _fetchCount: { $ifNull: ['$fetchCount', 0] },
          _maxFetchCount: { $ifNull: ['$maxFetchCount', 100] },
          _fetchedBy: { $ifNull: ['$fetchedBy', []] }
        }
      },
      {
        $addFields: {
          remainingFetches: { $subtract: ['$_maxFetchCount', '$_fetchCount'] },
          isFullyFetched: { $gte: ['$_fetchCount', '$_maxFetchCount'] },
          // Đếm số lượng fetch theo trạng thái trong fetchedBy
          fetchAssigned: {
            $size: {
              $filter: {
                input: '$_fetchedBy',
                as: 'f',
                cond: { $eq: [{ $ifNull: ['$$f.status', 'assigned'] }, 'assigned'] }
              }
            }
          },
          fetchCompleted: {
            $size: {
              $filter: {
                input: '$_fetchedBy',
                as: 'f',
                cond: { $eq: ['$$f.status', 'completed'] }
              }
            }
          },
          fetchFailed: {
            $size: {
              $filter: {
                input: '$_fetchedBy',
                as: 'f',
                cond: { $eq: ['$$f.status', 'failed'] }
              }
            }
          }
        }
      },
      {
        $group: {
          _id: null,
          totalIds: { $sum: 1 },
          totalFetchSlots: { $sum: '$_maxFetchCount' },
          usedFetchSlots: { $sum: '$_fetchCount' },
          remainingFetchSlots: { $sum: '$remainingFetches' },
          fullyFetchedIds: { $sum: { $cond: ['$isFullyFetched', 1, 0] } },
          pendingStatusIds: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          assignedStatusIds: { $sum: { $cond: [{ $eq: ['$status', 'assigned'] }, 1, 0] } },
          failedStatusIds: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
          completedStatusIds: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          // Tổng số lượt fetch theo trạng thái
          totalFetchAssigned: { $sum: '$fetchAssigned' },
          totalFetchCompleted: { $sum: '$fetchCompleted' },
          totalFetchFailed: { $sum: '$fetchFailed' }
        }
      }
    ]).toArray();

    const fs = fetchStatsAgg[0] || {
      totalIds: 0, totalFetchSlots: 0, usedFetchSlots: 0, remainingFetchSlots: 0,
      fullyFetchedIds: 0, pendingStatusIds: 0, assignedStatusIds: 0, failedStatusIds: 0, completedStatusIds: 0,
      totalFetchAssigned: 0, totalFetchCompleted: 0, totalFetchFailed: 0
    };

    // Device stats
    const [totalDevices, onlineDevices, runningDevices] = await Promise.all([
      devicesCollection.countDocuments(),
      devicesCollection.countDocuments({ status: { $in: ['online', 'busy'] } }),
      devicesCollection.countDocuments({ status: 'busy' })
    ]);

    // Today's stats
    const todayFetchedAgg = await idsCollection.aggregate([
      { $match: { updatedAt: { $gte: today, $lt: tomorrow } } },
      { $group: { _id: null, count: { $sum: { $ifNull: ['$fetchCount', 0] } } } }
    ]).toArray();
    const todayFetched = todayFetchedAgg[0]?.count || 0;

    return NextResponse.json({
      success: true,
      data: {
        // Thống kê theo lượt fetch
        totalIds: fs.totalIds,
        totalFetchSlots: fs.totalFetchSlots,
        usedFetchSlots: fs.usedFetchSlots,
        remainingFetchSlots: fs.remainingFetchSlots,
        fullyFetchedIds: fs.fullyFetchedIds,
        
        // Thống kê theo status (để tương thích)
        pendingIds: fs.pendingStatusIds,
        assignedIds: fs.assignedStatusIds,
        failedIds: fs.failedStatusIds,
        completedIds: fs.completedStatusIds,
        
        // Thống kê chi tiết theo trạng thái fetch
        fetchStats: {
          assigned: fs.totalFetchAssigned,  // Đang chờ xử lý (đã fetch, chưa complete/failed)
          completed: fs.totalFetchCompleted, // Đã follow thành công
          failed: fs.totalFetchFailed        // Follow thất bại
        },
        
        // Legacy fields
        total: fs.totalIds,
        pending: fs.pendingStatusIds,
        processing: fs.assignedStatusIds,
        completed: fs.fullyFetchedIds,
        failed: fs.failedStatusIds,
        
        // Tỉ lệ hoàn thành theo lượt fetch
        completionRate: fs.totalFetchSlots > 0 
          ? Math.round((fs.usedFetchSlots / fs.totalFetchSlots) * 100) 
          : 0,
        
        // Thiết bị
        activeDevices: onlineDevices,
        todayFetched,
        devices: {
          total: totalDevices,
          online: onlineDevices,
          running: runningDevices
        }
      }
    });

  } catch (error) {
    console.error('Stats error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server nội bộ' },
      { status: 500 }
    );
  }
}
