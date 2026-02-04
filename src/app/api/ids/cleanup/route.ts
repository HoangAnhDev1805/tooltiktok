import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');

    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);

    // Reset IDs đã gán quá 30 phút mà chưa hoàn thành
    const result = await idsCollection.updateMany(
      {
        status: 'assigned',
        assignedAt: { $lt: thirtyMinutesAgo }
      },
      {
        $set: {
          status: 'pending',
          assignedTo: null,
          updatedAt: new Date()
        }
      }
    );

    console.log(`Cleanup: Reset ${result.modifiedCount} stale assigned IDs`);

    return NextResponse.json({
      success: true,
      data: {
        resetCount: result.modifiedCount,
        message: `Đã reset ${result.modifiedCount} ID quá hạn`
      }
    });

  } catch (error) {
    console.error('Cleanup error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}

// GET để kiểm tra trạng thái
export async function GET() {
  try {
    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');

    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);

    const staleCount = await idsCollection.countDocuments({
      status: 'assigned',
      assignedAt: { $lt: thirtyMinutesAgo }
    });

    return NextResponse.json({
      success: true,
      data: {
        staleCount,
        message: `Có ${staleCount} ID đã gán quá 30 phút chưa hoàn thành`
      }
    });

  } catch (error) {
    console.error('Cleanup check error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
