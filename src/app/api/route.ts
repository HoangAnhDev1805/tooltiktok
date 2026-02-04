import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    success: true,
    message: 'DevItMous TikTok Tool API',
    version: '1.0.0',
    endpoints: {
      auth: {
        register: 'POST /api/auth/register - Đăng ký device mới',
      },
      ids: {
        fetch: 'POST /api/ids/fetch - Lấy danh sách IDs cần follow',
        update: 'POST /api/ids/update - Cập nhật trạng thái ID',
      },
      stats: {
        get: 'GET /api/stats - Lấy thống kê',
      },
      upload: {
        post: 'POST /api/upload - Upload file TikTok IDs (.txt)',
      },
      admin: {
        login: 'POST /api/admin/login - Đăng nhập admin',
      },
    },
    documentation: '/FLUTTER_INTEGRATION.md',
  });
}
