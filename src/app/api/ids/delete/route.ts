import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';

export async function POST(request: NextRequest) {
  try {
    const { ids, deleteAll, status, batchId } = await request.json();

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');

    let result;
    let deletedCount = 0;

    if (deleteAll) {
      // Xóa tất cả hoặc theo điều kiện
      const query: any = {};
      if (status && status !== 'all') {
        query.status = status;
      }
      if (batchId) {
        query.batchId = batchId;
      }
      
      result = await idsCollection.deleteMany(query);
      deletedCount = result.deletedCount;
    } else if (ids && Array.isArray(ids) && ids.length > 0) {
      // Xóa theo danh sách IDs được chọn
      const objectIds = ids.map(id => {
        try {
          return new ObjectId(id);
        } catch {
          return id;
        }
      });
      
      result = await idsCollection.deleteMany({
        $or: [
          { _id: { $in: objectIds } },
          { id: { $in: ids } }
        ]
      });
      deletedCount = result.deletedCount;
    } else {
      return NextResponse.json(
        { success: false, error: 'Thiếu thông tin: cần ids array hoặc deleteAll=true' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        deletedCount,
        message: `Đã xóa ${deletedCount} ID`
      }
    });

  } catch (error) {
    console.error('IDs delete error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
