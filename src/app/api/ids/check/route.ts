import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tiktokId = searchParams.get('tiktokId');
    const deviceId = searchParams.get('deviceId');

    if (!tiktokId) {
      return NextResponse.json(
        { success: false, error: 'Thiếu tiktokId' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');

    const doc = await idsCollection.findOne({
      $or: [
        { id: tiktokId },
        { tiktokId: tiktokId }
      ]
    });

    if (!doc) {
      return NextResponse.json({
        success: true,
        data: {
          exists: false,
          alreadyFollowed: false,
          status: null
        }
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        exists: true,
        alreadyFollowed: doc.status === 'completed',
        status: doc.status,
        assignedTo: doc.assignedTo
      }
    });

  } catch (error) {
    console.error('IDs check error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}
