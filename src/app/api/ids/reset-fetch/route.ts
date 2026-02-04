import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { ids, resetAll, currentStatus } = body;

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');

    let result;

    if (resetAll) {
      // Reset fetch count cho tất cả IDs (có thể lọc theo status)
      const query: any = {};
      if (currentStatus && currentStatus !== 'all') {
        query.status = currentStatus;
      }

      result = await idsCollection.updateMany(
        query,
        {
          $set: {
            fetchCount: 0,
            fetchedBy: [],
            updatedAt: new Date()
          }
        }
      );
    } else if (ids && ids.length > 0) {
      // Reset fetch count cho các IDs đã chọn
      const objectIds = ids.map((id: string) => {
        try {
          return new ObjectId(id);
        } catch {
          return id;
        }
      });

      result = await idsCollection.updateMany(
        { _id: { $in: objectIds } },
        {
          $set: {
            fetchCount: 0,
            fetchedBy: [],
            updatedAt: new Date()
          }
        }
      );
    } else {
      return NextResponse.json(
        { success: false, error: 'Thiếu tham số ids hoặc resetAll' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        modifiedCount: result.modifiedCount,
        message: `Đã reset fetch count cho ${result.modifiedCount} ID`
      }
    });

  } catch (error) {
    console.error('Reset fetch error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
