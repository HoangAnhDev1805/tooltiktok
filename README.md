# TikTok Follow Tool - Website

Website quản lý và phân phối TikTok IDs cho tool Android tự động follow.

## Tính năng

- 📤 Upload file .txt chứa TikTok IDs
- 🔄 Phân phối ID tự động cho nhiều device
- 📊 Thống kê và theo dõi tiến độ
- 🔐 Bảo mật API với JWT token
- 📱 Quản lý nhiều device đồng thời
- 🎯 Tránh trùng lặp và đảm bảo hoàn thành tất cả IDs

## Cài đặt

1. Cài đặt dependencies:
```bash
npm install
```

2. Cấu hình môi trường:
```bash
cp .env.example .env.local
# Chỉnh sửa MONGODB_URI và JWT_SECRET trong .env.local
```

3. Khởi động server:
```bash
npm run dev
```

4. Truy cập http://localhost:3000

## API Endpoints

### Authentication
- `POST /api/auth/register` - Đăng ký device
- Headers: `Content-Type: application/json`
- Body: `{ "deviceName": "Device 1", "deviceId": "unique_device_id" }`

### ID Management
- `POST /api/ids/fetch` - Lấy danh sách IDs cần follow
- Headers: `Authorization: Bearer <token>`
- Body: `{ "limit": 10 }`

- `POST /api/ids/update` - Cập nhật status ID
- Headers: `Authorization: Bearer <token>`
- Body: `{ "tiktokId": "username", "status": "completed|failed", "error": "optional_error_message" }`

### File Upload
- `POST /api/upload` - Upload file .txt chứa IDs
- Body: FormData với file và batchName

### Statistics
- `GET /api/stats` - Lấy thống kê
- Headers: `Authorization: Bearer <token>`

## Database Schema

### TikTok IDs
```javascript
{
  id: "username", // TikTok ID
  status: "pending|assigned|completed|failed",
  assignedDevice: "device_id",
  batchId: "batch_id",
  createdAt: Date,
  updatedAt: Date
}
```

### Devices
```javascript
{
  deviceId: "unique_device_id",
  deviceName: "Device Name",
  status: "online|offline|busy",
  lastSeen: Date,
  totalFollowed: Number
}
```

### Batches
```javascript
{
  name: "Batch Name",
  totalIds: Number,
  completedIds: Number,
  status: "pending|processing|completed"
}
```

## Logic phân phối

1. Device đăng ký và nhận JWT token
2. Device request IDs từ API
3. Server trả về IDs có status = "pending"
4. Server đánh dấu IDs là "assigned" cho device đó
5. Device thực hiện follow và cập nhật status
6. Status "completed" khi follow thành công
7. Status "failed" khi có lỗi
8. Device có thể request IDs mới khi hoàn thành

## Bảo mật

- JWT token xác thực device
- Rate limiting trên API endpoints
- Validation input data
- Error handling chi tiết
