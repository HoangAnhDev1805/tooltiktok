# Hướng dẫn tích hợp tính năng Fetch Giới Hạn cho Android Tool

## Tổng quan

Tính năng **Fetch Giới Hạn** cho phép mỗi TikTok ID được phân phối cho nhiều thiết bị khác nhau với số lượng có giới hạn. Điều này giúp:
- Mỗi ID có thể được N máy khác nhau follow
- Máy nào đã fetch ID đó rồi thì không được fetch lại
- Phân phối theo thứ tự FIFO (upload trước → fetch trước)

---

## Cấu trúc dữ liệu TikTok ID

```json
{
  "_id": "MongoDB ObjectID",
  "id": "user123456789",
  "tiktokId": "user123456789",
  "status": "pending | assigned | processing | completed | failed | skipped",
  "batchId": "batch_id",
  "maxFetchCount": 100,
  "fetchCount": 5,
  "fetchedBy": ["device_1", "device_2", "device_3", "device_4", "device_5"],
  "assignedTo": "device_5",
  "retryCount": 0,
  "createdAt": "2026-02-04T00:00:00.000Z",
  "updatedAt": "2026-02-04T00:00:00.000Z"
}
```

### Giải thích các trường mới:
| Trường | Kiểu | Mô tả |
|--------|------|-------|
| `maxFetchCount` | Number | Số lượng máy tối đa được phép fetch ID này |
| `fetchCount` | Number | Số lượng máy đã fetch ID này |
| `fetchedBy` | Array[String] | Danh sách deviceId đã fetch ID này |

---

## API Endpoints

### 1. Fetch IDs

**POST** `/api/ids/fetch`

#### Headers
```
Authorization: Bearer <device_token>
Content-Type: application/json
```

#### Request Body
```json
{
  "deviceId": "your_device_id",
  "limit": 10
}
```

#### Response - Thành công
```json
{
  "success": true,
  "data": {
    "ids": [
      {
        "_id": "6981cc6ddeca7dd368db95c9",
        "id": "user123456789",
        "tiktokId": "user123456789",
        "status": "assigned",
        "assignedTo": "your_device_id",
        "fetchCount": 6,
        "maxFetchCount": 100
      }
    ],
    "stats": {
      "total": 1000,
      "pending": 500,
      "processing": 10,
      "completed": 400,
      "failed": 90,
      "available": 450
    }
  }
}
```

#### Response - Không còn ID khả dụng
```json
{
  "success": true,
  "data": {
    "ids": [],
    "stats": { ... },
    "message": "Không có ID nào khả dụng cho thiết bị này"
  }
}
```

### Logic xử lý phía Server

1. **Điều kiện lọc ID khả dụng:**
   - Device chưa có trong `fetchedBy` (chưa từng fetch)
   - `fetchCount < maxFetchCount` (còn quota)
   - Status là `pending` hoặc `failed`

2. **Sắp xếp:**
   - Theo `createdAt` tăng dần (FIFO - upload trước được fetch trước)

3. **Cập nhật khi fetch:**
   - Thêm deviceId vào `fetchedBy`
   - Tăng `fetchCount` lên 1
   - Đặt `status` = `assigned`
   - Đặt `assignedTo` = deviceId

---

## Xử lý trong Android Tool

### Kotlin Example

```kotlin
data class TikTokId(
    val _id: String,
    val id: String,
    val tiktokId: String,
    val status: String,
    val assignedTo: String,
    val fetchCount: Int,
    val maxFetchCount: Int
)

data class FetchResponse(
    val success: Boolean,
    val data: FetchData?
)

data class FetchData(
    val ids: List<TikTokId>,
    val stats: Stats,
    val message: String?
)

suspend fun fetchIds(deviceId: String, limit: Int = 10): List<TikTokId> {
    val response = apiService.fetchIds(
        body = mapOf(
            "deviceId" to deviceId,
            "limit" to limit
        )
    )
    
    if (response.success && response.data != null) {
        val ids = response.data.ids
        
        if (ids.isEmpty()) {
            // Không còn ID nào khả dụng cho thiết bị này
            Log.d("Fetch", response.data.message ?: "No IDs available")
            return emptyList()
        }
        
        // Log thông tin fetch
        ids.forEach { id ->
            Log.d("Fetch", "ID: ${id.tiktokId}, Fetch: ${id.fetchCount}/${id.maxFetchCount}")
        }
        
        return ids
    }
    
    return emptyList()
}
```

### Flow xử lý đề xuất

```
┌─────────────────────────────────────────────────────┐
│                    START                            │
└─────────────────────────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────┐
│         Gọi API /api/ids/fetch                      │
│         Body: { deviceId, limit: 10 }               │
└─────────────────────────────────────────────────────┘
                        │
                        ▼
              ┌─────────────────┐
              │  ids.isEmpty()? │
              └─────────────────┘
                   │         │
                  Yes        No
                   │         │
                   ▼         ▼
    ┌──────────────────┐  ┌──────────────────────────┐
    │ Đợi 30s rồi      │  │ Xử lý từng ID:           │
    │ fetch lại        │  │ 1. Mở TikTok app         │
    └──────────────────┘  │ 2. Tìm user              │
                          │ 3. Follow                │
                          │ 4. Gọi API cập nhật      │
                          └──────────────────────────┘
                                      │
                                      ▼
                          ┌──────────────────────────┐
                          │    Follow thành công?    │
                          └──────────────────────────┘
                                 │         │
                                Yes        No
                                 │         │
                                 ▼         ▼
                    ┌────────────────┐  ┌────────────────┐
                    │ POST           │  │ POST           │
                    │ /api/ids/      │  │ /api/ids/      │
                    │ complete       │  │ failed         │
                    └────────────────┘  └────────────────┘
                                 │         │
                                 └────┬────┘
                                      │
                                      ▼
                          ┌──────────────────────────┐
                          │     Tiếp tục fetch       │
                          └──────────────────────────┘
```

---

## Các API liên quan khác

### 2. Đánh dấu hoàn thành

**POST** `/api/ids/complete`

```json
{
  "tiktokId": "user123456789",
  "deviceId": "your_device_id"
}
```

### 3. Đánh dấu thất bại

**POST** `/api/ids/failed`

```json
{
  "tiktokId": "user123456789",
  "deviceId": "your_device_id",
  "error": "Timeout or User not found"
}
```

---

## Lưu ý quan trọng

### 1. Xử lý khi không còn ID
Khi response trả về `ids: []`, có 2 khả năng:
- **Hết ID hoàn toàn**: Tất cả ID đã được xử lý xong
- **Hết quota cho device này**: Device đã fetch tất cả ID có thể fetch

Nên đợi một khoảng thời gian (30s - 60s) rồi thử lại.

### 2. Legacy IDs
Các ID được upload trước khi có tính năng này sẽ có:
- `maxFetchCount`: không tồn tại hoặc = 1
- `fetchedBy`: không tồn tại hoặc = []
- `fetchCount`: không tồn tại hoặc = 0

Server sẽ xử lý đúng cho cả legacy IDs.

### 3. Retry Failed IDs
Khi một ID có status `failed`, nó vẫn có thể được fetch lại bởi:
- Cùng device đó (nếu device đã có trong fetchedBy)
- Device khác (nếu chưa có trong fetchedBy và còn quota)

---

## Ví dụ thực tế

### Trường hợp 1: maxFetchCount = 100

Upload 10 IDs với `maxFetchCount = 100`:
- Mỗi ID có thể được 100 máy khác nhau fetch
- Máy A fetch ID_1 → ID_1.fetchCount = 1, ID_1.fetchedBy = ["A"]
- Máy B fetch ID_1 → ID_1.fetchCount = 2, ID_1.fetchedBy = ["A", "B"]
- Máy A fetch lại → **Không được** (đã có trong fetchedBy)
- Khi fetchCount = 100 → ID không còn khả dụng cho bất kỳ máy mới nào

### Trường hợp 2: maxFetchCount = 1 (mặc định)

Mỗi ID chỉ được 1 máy fetch (giống như trước đây):
- Máy A fetch ID_1 → ID_1.fetchCount = 1
- Không máy nào khác có thể fetch ID_1

---

## Thống kê mới

Response từ API fetch bao gồm thêm trường `available` trong stats:

```json
{
  "stats": {
    "total": 1000,
    "pending": 500,
    "processing": 10,
    "completed": 400,
    "failed": 90,
    "available": 450
  }
}
```

`available` = Số ID mà device hiện tại có thể fetch (chưa fetch + còn quota)

---

---

## API Cleanup - Tự động reset ID quá hạn

### POST `/api/ids/cleanup`

API này sẽ reset tất cả ID đã gán (assigned) quá 30 phút mà chưa hoàn thành về trạng thái pending.

**Response:**
```json
{
  "success": true,
  "data": {
    "resetCount": 15,
    "message": "Đã reset 15 ID quá hạn"
  }
}
```

### GET `/api/ids/cleanup`

Kiểm tra số lượng ID đang bị "treo" (assigned quá 30 phút):
```json
{
  "success": true,
  "data": {
    "staleCount": 15,
    "message": "Có 15 ID đã gán quá 30 phút chưa hoàn thành"
  }
}
```

### Thiết lập Cron Job (khuyến nghị)

Chạy cleanup mỗi 5 phút:
```bash
*/5 * * * * curl -X POST https://devitmous.site/api/ids/cleanup
```

---

## API Reset Fetch Count

### POST `/api/ids/reset-fetch`

Reset fetch count về 0 cho các ID.

**Reset ID đã chọn:**
```json
{
  "ids": ["id1", "id2", "id3"]
}
```

**Reset tất cả (có thể lọc theo status):**
```json
{
  "resetAll": true,
  "currentStatus": "pending"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "modifiedCount": 100,
    "message": "Đã reset fetch count cho 100 ID"
  }
}
```

---

## API Export/Download

### GET `/api/ids/export`

Tải xuống danh sách ID theo định dạng.

**Parameters:**
| Param | Mô tả |
|-------|-------|
| `format` | `txt`, `csv`, hoặc `json` |
| `status` | Lọc theo status (optional) |
| `device` | Lọc theo deviceId (optional) |

**Ví dụ:**
```
/api/ids/export?format=txt&status=completed
/api/ids/export?format=csv&device=device123
/api/ids/export?format=json
```

---

## Hỗ trợ

Liên hệ admin nếu gặp vấn đề với API:
- Base URL: `https://devitmous.site/api`
- Dashboard: `https://devitmous.site/dashboard`
