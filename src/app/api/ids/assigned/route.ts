import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// API NÀY ĐÃ BỊ VÔ HIỆU HÓA - Sử dụng /api/ids/fetch thay thế
export async function GET(request: NextRequest) {
  return NextResponse.json(
    { 
      success: false, 
      error: 'API này đã bị vô hiệu hóa. Vui lòng cập nhật tool Android/Flutter và sử dụng POST /api/ids/fetch với deviceId trong body request.',
      code: 'DEPRECATED_API',
      newEndpoint: {
        method: 'POST',
        path: '/api/ids/fetch',
        body: { deviceId: 'string (required)', limit: 'number (optional)' }
      }
    },
    { status: 410 } // Gone
  );
}
