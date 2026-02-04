import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';

export async function POST(request: NextRequest) {
  try {
    const { ids, newStatus, updateAll, currentStatus, batchId } = await request.json();

    if (!newStatus) {
      return NextResponse.json(
        { success: false, error: 'Thiếu trạng thái mới (newStatus)' },
        { status: 400 }
      );
    }

    // Chỉ cho phép 2 trạng thái: pending và completed
    const validStatuses = ['pending', 'completed'];
    if (!validStatuses.includes(newStatus)) {
      return NextResponse.json(
        { success: false, error: `Trạng thái không hợp lệ. Chỉ cho phép: ${validStatuses.join(', ')}` },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');

    let result;
    let modifiedCount = 0;

    if (updateAll) {
      // Cập nhật tất cả hoặc theo điều kiện
      const query: any = {};
      if (currentStatus && currentStatus !== 'all') {
        query.status = currentStatus;
      }
      if (batchId) {
        query.batchId = batchId;
      }
      
      // Reset đầy đủ khi chuyển về pending
      const updateFields: any = { 
        status: newStatus, 
        updatedAt: new Date()
      };
      
      if (newStatus === 'pending') {
        updateFields.assignedTo = null;
        updateFields.retryCount = 0;
        updateFields.error = null;
      }
      
      result = await idsCollection.updateMany(query, { $set: updateFields });
      modifiedCount = result.modifiedCount;
    } else if (ids && Array.isArray(ids) && ids.length > 0) {
      // Cập nhật theo danh sách IDs được chọn
      const objectIds = ids.map(id => {
        try {
          return new ObjectId(id);
        } catch {
          return id;
        }
      });
      
      // Reset đầy đủ khi chuyển về pending
      const updateFields: any = { 
        status: newStatus, 
        updatedAt: new Date()
      };
      
      if (newStatus === 'pending') {
        updateFields.assignedTo = null;
        updateFields.retryCount = 0;
        updateFields.error = null;
      }
      
      result = await idsCollection.updateMany(
        {
          $or: [
            { _id: { $in: objectIds } },
            { id: { $in: ids } }
          ]
        },
        { $set: updateFields }
      );
      modifiedCount = result.modifiedCount;
    } else {
      return NextResponse.json(
        { success: false, error: 'Thiếu thông tin: cần ids array hoặc updateAll=true' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        modifiedCount,
        newStatus,
        message: `Đã cập nhật ${modifiedCount} ID sang trạng thái "${newStatus}"`
      }
    });

  } catch (error) {
    console.error('IDs status update error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
