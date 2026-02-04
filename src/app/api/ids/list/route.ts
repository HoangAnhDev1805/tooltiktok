import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const status = searchParams.get('status') || '';
    const search = searchParams.get('search') || '';
    const batchId = searchParams.get('batchId') || '';
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const sortOrder = searchParams.get('sortOrder') || 'desc';
    const deviceFilter = searchParams.get('device') || '';

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');

    // Build query
    const query: any = {};
    if (status && status !== 'all') {
      query.status = status;
    }
    if (search) {
      query.id = { $regex: search, $options: 'i' };
    }
    if (batchId) {
      query.batchId = batchId;
    }
    if (deviceFilter) {
      // Tìm theo cả assignedTo và fetchedBy.deviceId
      query.$or = [
        { assignedTo: deviceFilter },
        { 'fetchedBy.deviceId': deviceFilter }
      ];
    }

    // Build sort options
    const sortOptions: any = {};
    const validSortFields = ['createdAt', 'fetchCount', 'assignedTo', 'status', 'updatedAt'];
    if (validSortFields.includes(sortBy)) {
      sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;
    } else {
      sortOptions.createdAt = -1;
    }

    // Get total count
    const total = await idsCollection.countDocuments(query);
    
    // Get paginated data
    const skip = (page - 1) * limit;
    const ids = await idsCollection
      .find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .toArray();

    // Get status counts
    const statusCounts = await idsCollection.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]).toArray();

    const counts = {
      total: 0,
      pending: 0,
      assigned: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      skipped: 0
    };

    statusCounts.forEach((item: any) => {
      counts[item._id as keyof typeof counts] = item.count;
      counts.total += item.count;
    });

    // Lấy unique deviceIds từ fetchedBy để hiển thị trong bộ lọc
    const uniqueDeviceIds = await idsCollection.aggregate([
      { $unwind: { path: '$fetchedBy', preserveNullAndEmptyArrays: false } },
      { $group: { _id: '$fetchedBy.deviceId' } },
      { $project: { deviceId: '$_id', _id: 0 } }
    ]).toArray();

    return NextResponse.json({
      success: true,
      data: {
        ids: ids.map(doc => ({
          _id: doc._id.toString(),
          id: doc.id,
          tiktokId: doc.tiktokId || doc.id,
          status: doc.status,
          batchId: doc.batchId,
          assignedTo: doc.assignedTo,
          retryCount: doc.retryCount || 0,
          error: doc.error,
          maxFetchCount: doc.maxFetchCount || 1,
          fetchCount: doc.fetchCount || 0,
          fetchedBy: doc.fetchedBy || [],
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        },
        counts,
        uniqueDeviceIds: uniqueDeviceIds.map(d => d.deviceId).filter(Boolean)
      }
    });

  } catch (error) {
    console.error('IDs list error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
