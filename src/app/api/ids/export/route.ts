import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') || 'txt';
    const status = searchParams.get('status') || '';
    const device = searchParams.get('device') || '';

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');

    // Build query
    const query: any = {};
    if (status && status !== 'all') {
      query.status = status;
    }
    if (device) {
      query.assignedTo = device;
    }

    // Get all IDs matching query
    const ids = await idsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .toArray();

    if (format === 'txt') {
      // Simple TXT format - just TikTok IDs
      const content = ids.map(doc => doc.id || doc.tiktokId).join('\n');
      
      return new NextResponse(content, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': `attachment; filename="tiktok_ids_${new Date().toISOString().split('T')[0]}.txt"`
        }
      });
    } else if (format === 'csv') {
      // CSV format with full info
      const headers = ['TikTok ID', 'Trạng thái', 'Thiết bị', 'Fetch', 'Max Fetch', 'Ngày tạo', 'Cập nhật'];
      const rows = ids.map(doc => [
        doc.id || doc.tiktokId || '',
        getStatusText(doc.status),
        doc.assignedTo || '',
        doc.fetchCount || 0,
        doc.maxFetchCount || 1,
        doc.createdAt ? new Date(doc.createdAt).toLocaleString('vi-VN') : '',
        doc.updatedAt ? new Date(doc.updatedAt).toLocaleString('vi-VN') : ''
      ]);

      // Add BOM for Excel UTF-8 compatibility
      const BOM = '\uFEFF';
      const csvContent = BOM + [headers.join(','), ...rows.map(row => row.map(cell => `"${cell}"`).join(','))].join('\n');

      return new NextResponse(csvContent, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="tiktok_ids_${new Date().toISOString().split('T')[0]}.csv"`
        }
      });
    } else if (format === 'json') {
      // JSON format with full info
      const jsonData = ids.map(doc => ({
        tiktokId: doc.id || doc.tiktokId,
        status: doc.status,
        statusText: getStatusText(doc.status),
        assignedTo: doc.assignedTo || null,
        fetchCount: doc.fetchCount || 0,
        maxFetchCount: doc.maxFetchCount || 1,
        fetchedBy: doc.fetchedBy || [],
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt
      }));

      return new NextResponse(JSON.stringify(jsonData, null, 2), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="tiktok_ids_${new Date().toISOString().split('T')[0]}.json"`
        }
      });
    }

    return NextResponse.json({ success: false, error: 'Format không hợp lệ' }, { status: 400 });

  } catch (error) {
    console.error('Export error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server' },
      { status: 500 }
    );
  }
}

function getStatusText(status: string): string {
  const statusMap: Record<string, string> = {
    'pending': 'Chờ xử lý',
    'assigned': 'Đã gán',
    'processing': 'Đang xử lý',
    'completed': 'Hoàn thành',
    'failed': 'Thất bại',
    'skipped': 'Bỏ qua'
  };
  return statusMap[status] || status;
}
