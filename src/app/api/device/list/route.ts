import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

// Force dynamic để không bị cache
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await getDatabase();
    const devicesCollection = db.collection('devices');
    const idsCollection = db.collection('tiktok_ids');

    const devices = await devicesCollection
      .find({})
      .sort({ lastSeen: -1 })
      .toArray();

    // Tính thống kê thực tế từ fetchedBy trong tiktok_ids cho mỗi device
    const deviceStatsAgg = await idsCollection.aggregate([
      { $unwind: { path: '$fetchedBy', preserveNullAndEmptyArrays: false } },
      { $match: { 'fetchedBy.deviceId': { $exists: true } } },
      {
        $group: {
          _id: '$fetchedBy.deviceId',
          fetchCount: { $sum: 1 },
          assignedCount: {
            $sum: { $cond: [{ $eq: ['$fetchedBy.status', 'assigned'] }, 1, 0] }
          },
          successCount: {
            $sum: { $cond: [{ $eq: ['$fetchedBy.status', 'completed'] }, 1, 0] }
          },
          failedCount: {
            $sum: { $cond: [{ $eq: ['$fetchedBy.status', 'failed'] }, 1, 0] }
          }
        }
      }
    ]).toArray();

    // Chuyển thành map để tra cứu nhanh
    const deviceStatsMap = new Map(
      deviceStatsAgg.map(d => [d._id, d])
    );

    // Kiểm tra realtime status: nếu lastSeen > 30 giây trước thì offline
    const now = new Date();
    const offlineThreshold = 30 * 1000; // 30 giây

    const devicesWithStatus = devices.map(device => {
      const lastSeenTime = device.lastSeen ? new Date(device.lastSeen).getTime() : 0;
      const timeDiff = now.getTime() - lastSeenTime;
      
      // Xác định trạng thái:
      // - busy: device đang chạy (isRunning=true hoặc status=busy) VÀ lastSeen còn mới
      // - online: device trực tuyến nhưng không chạy
      // - offline: lastSeen quá cũ
      let currentStatus = device.status || 'offline';
      if (timeDiff > offlineThreshold) {
        currentStatus = 'offline';
      } else if (device.isRunning || device.status === 'busy') {
        currentStatus = 'busy';
      } else if (device.status !== 'busy') {
        currentStatus = 'online';
      }

      // Lấy thống kê thực tế từ fetchedBy
      const realStats = deviceStatsMap.get(device.deviceId) || {
        fetchCount: 0,
        assignedCount: 0,
        successCount: 0,
        failedCount: 0
      };

      return {
        deviceId: device.deviceId,
        deviceName: device.deviceName,
        status: currentStatus,
        lastSeen: device.lastSeen,
        totalFollowed: realStats.successCount, // Sử dụng successCount thực tế
        fetchCount: realStats.fetchCount,      // Tổng số lần fetch
        successCount: realStats.successCount,  // Số lần thành công
        failedCount: realStats.failedCount,    // Số lần thất bại
        assignedCount: realStats.assignedCount, // Số lần đang chờ xử lý
        currentTask: device.currentTask,
        currentStep: device.currentStep,
        currentId: device.currentId,
        isRunning: device.isRunning || false
      };
    });

    return NextResponse.json({
      success: true,
      data: devicesWithStatus
    });

  } catch (error) {
    console.error('Device list error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
