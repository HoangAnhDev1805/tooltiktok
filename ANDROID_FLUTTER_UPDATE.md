# Hướng dẫn cập nhật Tool Android/Flutter - API Version 2

## ⚠️ QUAN TRỌNG - API ĐÃ CẬP NHẬT LÊN VERSION 2

Tất cả các API đã được cập nhật lên **Version 2**. Tool cũ sẽ bị **CHẶN HOÀN TOÀN**.

**Base URL:** `https://devitmous.site/api`

---

## 1. YÊU CẦU BẮT BUỘC - API VERSION 2

### ❌ Cách cũ (BỊ CHẶN):
```dart
final response = await http.post(
  Uri.parse('$baseUrl/api/ids/fetch'),
  headers: {'Authorization': 'Bearer $token'},
  body: jsonEncode({'deviceId': deviceId, 'limit': 1})
);
```

### ✅ Cách mới (BẮT BUỘC - API v2):
```dart
final response = await http.post(
  Uri.parse('$baseUrl/api/ids/fetch'),
  headers: {
    'Authorization': 'Bearer $token',
    'Content-Type': 'application/json',
    'X-API-Version': '2'  // QUAN TRỌNG!
  },
  body: jsonEncode({
    'deviceId': deviceId,  // BẮT BUỘC
    'apiVersion': '2',     // QUAN TRỌNG!
    'limit': 1             // Optional, mặc định 1
  })
);
```

**Lỗi nếu không có apiVersion:**
```json
{
  "success": false,
  "error": "API đã được cập nhật lên version 2. Vui lòng cập nhật tool Android/Flutter.",
  "code": "DEPRECATED_API"
}
```

---

## 2. Cơ chế fetch mới - FETCH THEO THỨ TỰ + RETRY TỰ ĐỘNG

### Quy tắc mới:
1. **Fetch tuần tự**: Hệ thống sẽ trả về ID theo thứ tự FIFO (ID được upload trước sẽ được fetch trước)
2. **Ưu tiên ID đang chờ xử lý**: Nếu device có ID đang "chờ xử lý" (assigned) hoặc "lỗi" (failed) → API sẽ trả lại ID đó thay vì ID mới
3. **Auto retry khi lỗi**: Nếu ID bị đánh dấu failed, khi fetch lại sẽ tự động reset về assigned
4. **Chỉ chuyển ID mới khi hoàn thành**: Device chỉ nhận ID mới khi đã complete ID hiện tại

### Flow xử lý:
```
Device fetch → Có ID đang assigned/failed? 
  → CÓ: Trả lại ID đó (nếu failed thì reset về assigned)
  → KHÔNG: Tìm ID mới chưa fetch
```

### Response có trường `isRetry`:
```json
{
  "success": true,
  "data": {
    "ids": [{
      "tiktokId": "user123",
      "isRetry": true  // true = ID retry, false = ID mới
    }]
  }
}
```

### Ví dụ:
- Device A fetch ID `user123` → nhận ID, status = `assigned`
- Device A gặp lỗi → gọi `/api/ids/failed` → status = `failed`
- Device A fetch lại → nhận lại ID `user123` (status reset về `assigned`)
- Device A thành công → gọi `/api/ids/complete` → status = `completed`
- Device A fetch → nhận ID mới `user456`

---

## 3. Chỉ còn 2 trạng thái ID

### Trạng thái cũ (ĐÃ LOẠI BỎ):
- ~~assigned~~
- ~~failed~~  
- ~~skipped~~
- ~~processing~~

### Trạng thái mới:
| Trạng thái | Mô tả |
|------------|-------|
| `pending` | ID đang chờ xử lý, chưa đủ số lượt fetch thành công |
| `completed` | ID đã hoàn thành đủ số lượt fetch thành công |

---

## 4. API Response format mới

### Fetch thành công:
```json
{
  "success": true,
  "data": {
    "ids": [{
      "_id": "...",
      "tiktokId": "user123",
      "status": "pending",
      "assignedTo": "device_001",
      "fetchCount": 5,
      "maxFetchCount": 100
    }],
    "stats": {
      "total": 286,
      "pending": 200,
      "completed": 86,
      "available": 150
    }
  }
}
```

### Không có ID khả dụng:
```json
{
  "success": true,
  "data": {
    "ids": [],
    "stats": {...},
    "message": "Không có ID nào khả dụng cho thiết bị này"
  }
}
```

---

## 5. Cập nhật API Complete/Failed (YÊU CẦU API v2)

### Complete - Đánh dấu thành công:
```dart
await http.post(
  Uri.parse('$baseUrl/api/ids/complete'),
  headers: {
    'Authorization': 'Bearer $token',
    'Content-Type': 'application/json',
    'X-API-Version': '2'
  },
  body: jsonEncode({
    'tiktokId': 'user123',
    'deviceId': deviceId,
    'apiVersion': '2'  // BẮT BUỘC
  })
);
```

**Response:**
```json
{
  "success": true,
  "data": {
    "completedCount": 50,
    "maxFetchCount": 100,
    "isFullyCompleted": false
  },
  "message": "Đã đánh dấu hoàn thành (50/100)"
}
```

### Failed - Đánh dấu thất bại:
```dart
await http.post(
  Uri.parse('$baseUrl/api/ids/failed'),
  headers: {
    'Authorization': 'Bearer $token',
    'Content-Type': 'application/json',
    'X-API-Version': '2'
  },
  body: jsonEncode({
    'tiktokId': 'user123',
    'deviceId': deviceId,
    'apiVersion': '2',  // BẮT BUỘC
    'error': 'User not found'  // Optional
  })
);
```

---

## 6. Code mẫu Flutter/Dart HOÀN CHỈNH (API v2)

```dart
import 'dart:convert';
import 'package:http/http.dart' as http;

class TikTokApiService {
  final String baseUrl = 'https://devitmous.site/api';
  final String deviceId;
  String? token;

  TikTokApiService({required this.deviceId});

  // Headers chuẩn cho tất cả request
  Map<String, String> get _headers => {
    'Authorization': 'Bearer $token',
    'Content-Type': 'application/json',
    'X-API-Version': '2',
  };

  // 1. ĐĂNG KÝ DEVICE
  Future<bool> register(String deviceName) async {
    final response = await http.post(
      Uri.parse('$baseUrl/auth/register'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'deviceId': deviceId,
        'deviceName': deviceName,
      })
    );

    final data = jsonDecode(response.body);
    if (data['success']) {
      token = data['data']['token'];
      return true;
    }
    return false;
  }

  // 2. FETCH ID MỚI (API v2)
  Future<Map<String, dynamic>?> fetchNextId() async {
    final response = await http.post(
      Uri.parse('$baseUrl/ids/fetch'),
      headers: _headers,
      body: jsonEncode({
        'deviceId': deviceId,
        'apiVersion': '2',
        'limit': 1
      })
    );

    final data = jsonDecode(response.body);
    
    // Kiểm tra lỗi DEPRECATED_API
    if (data['code'] == 'DEPRECATED_API') {
      print('LỖI: Tool cần cập nhật lên API v2!');
      return null;
    }
    
    if (data['success'] && data['data']['ids'].isNotEmpty) {
      return data['data']['ids'][0];
    }
    
    return null; // Không còn ID khả dụng
  }

  // 3. ĐÁNH DẤU HOÀN THÀNH (API v2)
  Future<bool> markComplete(String tiktokId) async {
    final response = await http.post(
      Uri.parse('$baseUrl/ids/complete'),
      headers: _headers,
      body: jsonEncode({
        'tiktokId': tiktokId,
        'deviceId': deviceId,
        'apiVersion': '2'
      })
    );

    final data = jsonDecode(response.body);
    return data['success'] == true;
  }

  // 4. ĐÁNH DẤU THẤT BẠI (API v2)
  Future<bool> markFailed(String tiktokId, String error) async {
    final response = await http.post(
      Uri.parse('$baseUrl/ids/failed'),
      headers: _headers,
      body: jsonEncode({
        'tiktokId': tiktokId,
        'deviceId': deviceId,
        'apiVersion': '2',
        'error': error
      })
    );

    final data = jsonDecode(response.body);
    return data['success'] == true;
  }

  // 5. LẤY THỐNG KÊ
  Future<Map<String, dynamic>?> getStats() async {
    final response = await http.get(
      Uri.parse('$baseUrl/stats'),
      headers: _headers,
    );

    final data = jsonDecode(response.body);
    if (data['success']) {
      return data['data'];
    }
    return null;
  }
}
```

---

## 7. API THỐNG KÊ ĐẦY ĐỦ

### GET /api/stats
```dart
final response = await http.get(
  Uri.parse('$baseUrl/stats'),
  headers: _headers,
);
```

**Response:**
```json
{
  "success": true,
  "data": {
    "totalIds": 286,
    "totalFetchSlots": 28600,
    "usedFetchSlots": 150,
    "remainingFetchSlots": 28450,
    "fullyFetchedIds": 0,
    
    "pendingIds": 286,
    "completedIds": 0,
    
    "completionRate": 1,
    
    "activeDevices": 50,
    "todayFetched": 100,
    "devices": {
      "total": 100,
      "online": 50,
      "running": 30
    }
  }
}
```

| Field | Mô tả |
|-------|-------|
| `totalIds` | Tổng số TikTok IDs |
| `totalFetchSlots` | Tổng số lượt fetch cho phép (sum maxFetchCount) |
| `usedFetchSlots` | Số lượt đã fetch |
| `remainingFetchSlots` | Số lượt còn lại |
| `fullyFetchedIds` | Số IDs đã fetch đủ maxFetchCount |
| `pendingIds` | Số IDs đang chờ xử lý |
| `completedIds` | Số IDs đã hoàn thành |
| `completionRate` | Tỷ lệ hoàn thành (%) |
| `activeDevices` | Số device đang hoạt động |
| `todayFetched` | Số lượt fetch hôm nay |

---

## 8. DANH SÁCH TẤT CẢ API ENDPOINTS

| Endpoint | Method | Mô tả | API v2 |
|----------|--------|-------|--------|
| `/api/auth/register` | POST | Đăng ký device | Không yêu cầu |
| `/api/ids/fetch` | POST | Lấy ID để xử lý | **BẮT BUỘC** |
| `/api/ids/complete` | POST | Đánh dấu thành công | **BẮT BUỘC** |
| `/api/ids/failed` | POST | Đánh dấu thất bại | **BẮT BUỘC** |
| `/api/stats` | GET | Lấy thống kê | Không yêu cầu |
| `/api/ids/assigned` | GET | **ĐÃ VÔ HIỆU HÓA** | - |
| `/api/ids/update` | POST | **ĐÃ VÔ HIỆU HÓA** | - |

---

## 9. Checklist cập nhật

- [ ] Thêm header `X-API-Version: 2` vào tất cả request
- [ ] Thêm `apiVersion: '2'` vào body của tất cả request
- [ ] Thêm `deviceId` vào body của tất cả request
- [ ] Cập nhật xử lý response mới (chỉ có `pending` và `completed`)
- [ ] Kiểm tra trường hợp `ids` rỗng (không còn ID khả dụng)
- [ ] Xử lý lỗi `DEPRECATED_API` để thông báo cần cập nhật tool

---

## 10. Lưu ý quan trọng

1. **Tool cũ bị CHẶN HOÀN TOÀN**: Không có `apiVersion: '2'` → Lỗi `DEPRECATED_API`
2. **Auto retry**: Fetch sẽ trả lại ID đang assigned/failed của device thay vì ID mới
3. **BẮT BUỘC gọi complete/failed**: Sau mỗi lần xử lý ID, PHẢI gọi `/api/ids/complete` hoặc `/api/ids/failed`
4. **ID completed**: Khi đủ `maxFetchCount` lượt thành công → `completed`
5. **Thống kê**: Chờ (assigned), OK (completed), Lỗi (failed) được tính từ `fetchedBy`

### ⚠️ QUAN TRỌNG - PHẢI GỌI COMPLETE/FAILED

```dart
// SAU KHI FOLLOW THÀNH CÔNG - BẮT BUỘC:
await markComplete(tiktokId);

// SAU KHI FOLLOW THẤT BẠI - BẮT BUỘC:
await markFailed(tiktokId, 'Lý do lỗi');
```

**Nếu không gọi:**
- Device sẽ nhận lại ID cũ khi fetch (vì status vẫn là `assigned`)
- Thống kê sẽ không chính xác
- ID không bao giờ chuyển sang `completed`

---

*Cập nhật: 04/02/2026 - API Version 2 + Auto Retry*
