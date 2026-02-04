# Hướng Dẫn Tích Hợp Flutter Android App với DevItMous API

## Thông Tin Server

- **Base URL**: `https://devitmous.site`
- **API Base**: `https://devitmous.site/api`
- **API Info**: `GET https://devitmous.site/api` - Xem danh sách endpoints
- **Socket.IO**: `https://devitmous.site` (port 3000)

---

## API Đã Test Thành Công (03/02/2026)

### 1. Upload IDs
```bash
curl -X POST https://devitmous.site/api/upload \
  -F "file=@ids.txt" \
  -F "batchName=Test Batch"
# Response: {"success":true,"data":{"batchId":"...","totalIds":5}}
```

### 2. Register Device
```bash
curl -X POST https://devitmous.site/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"deviceId":"unique-id","deviceName":"My Device"}'
# Response: {"success":true,"data":{"token":"eyJ..."}}
```

### 3. Fetch IDs
```bash
curl -X POST https://devitmous.site/api/ids/fetch \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"limit":5}'
# Response: {"success":true,"data":{"ids":[{"id":"user1","batchId":"..."}]}}
```

### 4. Update Status
```bash
curl -X POST https://devitmous.site/api/ids/update \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"tiktokId":"user1","status":"completed"}'
# Response: {"success":true,"message":"Cập nhật thành công"}
```

### 5. Get Stats
```bash
curl -X GET https://devitmous.site/api/stats \
  -H "Authorization: Bearer YOUR_TOKEN"
# Response: {"success":true,"data":{"totalIds":5,"completedIds":1,...}}
```

---

## 1. Cài Đặt Dependencies (pubspec.yaml)

```yaml
dependencies:
  flutter:
    sdk: flutter
  http: ^1.1.0
  socket_io_client: ^2.0.3+1
  shared_preferences: ^2.2.2
  uuid: ^4.2.1
```

Chạy: `flutter pub get`

---

## 2. Tạo API Service Class

```dart
// lib/services/api_service.dart
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

class ApiService {
  static const String baseUrl = 'https://devitmous.site/api';
  String? _token;
  String? _deviceId;

  // Singleton pattern
  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;
  ApiService._internal();

  // Khởi tạo device ID
  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _deviceId = prefs.getString('device_id');
    _token = prefs.getString('auth_token');
    
    if (_deviceId == null) {
      _deviceId = const Uuid().v4();
      await prefs.setString('device_id', _deviceId!);
    }
  }

  // Headers với token
  Map<String, String> get _headers => {
    'Content-Type': 'application/json',
    if (_token != null) 'Authorization': 'Bearer $_token',
  };

  String? get deviceId => _deviceId;
  String? get token => _token;
  bool get isAuthenticated => _token != null;

  // ============================================
  // 1. ĐĂNG KÝ DEVICE (Bắt buộc gọi đầu tiên)
  // ============================================
  Future<Map<String, dynamic>> registerDevice(String deviceName) async {
    try {
      final response = await http.post(
        Uri.parse('$baseUrl/auth/register'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'deviceId': _deviceId,
          'deviceName': deviceName,
        }),
      );

      final data = jsonDecode(response.body);
      
      if (response.statusCode == 200 && data['success'] == true) {
        _token = data['data']['token'];
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString('auth_token', _token!);
        return {'success': true, 'message': 'Đăng ký thành công'};
      } else {
        return {'success': false, 'error': data['error'] ?? 'Đăng ký thất bại'};
      }
    } catch (e) {
      return {'success': false, 'error': 'Lỗi kết nối: $e'};
    }
  }

  // ============================================
  // 2. LẤY DANH SÁCH IDS CẦN FOLLOW
  // ============================================
  Future<Map<String, dynamic>> fetchIds({int limit = 10}) async {
    if (!isAuthenticated) {
      return {'success': false, 'error': 'Chưa đăng ký device', 'code': 401};
    }

    try {
      final response = await http.post(
        Uri.parse('$baseUrl/ids/fetch'),
        headers: _headers,
        body: jsonEncode({'limit': limit}),
      );

      final data = jsonDecode(response.body);
      
      if (response.statusCode == 401) {
        // Token hết hạn - cần đăng ký lại
        _token = null;
        final prefs = await SharedPreferences.getInstance();
        await prefs.remove('auth_token');
        return {'success': false, 'error': 'Token hết hạn', 'code': 401};
      }

      return data;
    } catch (e) {
      return {'success': false, 'error': 'Lỗi kết nối: $e'};
    }
  }

  // ============================================
  // 3. CẬP NHẬT TRẠNG THÁI ID
  // ============================================
  Future<Map<String, dynamic>> updateIdStatus({
    required String tiktokId,
    required String status, // 'completed' hoặc 'failed'
    String? error,
  }) async {
    if (!isAuthenticated) {
      return {'success': false, 'error': 'Chưa đăng ký device', 'code': 401};
    }

    try {
      final response = await http.post(
        Uri.parse('$baseUrl/ids/update'),
        headers: _headers,
        body: jsonEncode({
          'tiktokId': tiktokId,
          'status': status,
          if (error != null) 'error': error,
        }),
      );

      final data = jsonDecode(response.body);
      
      if (response.statusCode == 401) {
        _token = null;
        final prefs = await SharedPreferences.getInstance();
        await prefs.remove('auth_token');
        return {'success': false, 'error': 'Token hết hạn', 'code': 401};
      }

      return data;
    } catch (e) {
      return {'success': false, 'error': 'Lỗi kết nối: $e'};
    }
  }

  // ============================================
  // 4. LẤY THỐNG KÊ
  // ============================================
  Future<Map<String, dynamic>> getStats() async {
    if (!isAuthenticated) {
      return {'success': false, 'error': 'Chưa đăng ký device', 'code': 401};
    }

    try {
      final response = await http.get(
        Uri.parse('$baseUrl/stats'),
        headers: _headers,
      );

      return jsonDecode(response.body);
    } catch (e) {
      return {'success': false, 'error': 'Lỗi kết nối: $e'};
    }
  }

  // Xóa token (đăng xuất)
  Future<void> logout() async {
    _token = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('auth_token');
  }
}
```

---

## 3. Tạo Socket Service cho Realtime

```dart
// lib/services/socket_service.dart
import 'package:socket_io_client/socket_io_client.dart' as IO;
import 'api_service.dart';

class SocketService {
  static const String socketUrl = 'https://devitmous.site';
  IO.Socket? _socket;
  final ApiService _apiService = ApiService();

  // Callbacks
  Function(Map<String, dynamic>)? onStatsUpdate;
  Function(Map<String, dynamic>)? onDeviceCommand;
  Function()? onDevicesUpdate;
  Function(String)? onDeviceOffline;

  // Singleton
  static final SocketService _instance = SocketService._internal();
  factory SocketService() => _instance;
  SocketService._internal();

  bool get isConnected => _socket?.connected ?? false;

  // Kết nối Socket
  void connect() {
    if (_socket != null && _socket!.connected) return;

    _socket = IO.io(socketUrl, <String, dynamic>{
      'transports': ['websocket'],
      'autoConnect': true,
      'reconnection': true,
      'reconnectionAttempts': 10,
      'reconnectionDelay': 1000,
    });

    _socket!.onConnect((_) {
      print('Socket connected');
      // Đăng ký device với socket server
      if (_apiService.deviceId != null) {
        _socket!.emit('device:register', {
          'deviceId': _apiService.deviceId,
        });
      }
    });

    _socket!.onDisconnect((_) {
      print('Socket disconnected');
    });

    _socket!.onConnectError((error) {
      print('Socket connection error: $error');
    });

    // Lắng nghe các events
    _socket!.on('stats:update', (data) {
      if (onStatsUpdate != null && data != null) {
        onStatsUpdate!(Map<String, dynamic>.from(data));
      }
    });

    _socket!.on('device:command', (data) {
      if (onDeviceCommand != null && data != null) {
        onDeviceCommand!(Map<String, dynamic>.from(data));
      }
    });

    _socket!.on('devices:update', (_) {
      if (onDevicesUpdate != null) {
        onDevicesUpdate!();
      }
    });

    _socket!.on('device:offline', (data) {
      if (onDeviceOffline != null && data != null) {
        onDeviceOffline!(data['deviceId']);
      }
    });

    _socket!.connect();
  }

  // Gửi trạng thái device
  void sendDeviceStatus(String status, {int? totalFollowed}) {
    if (_socket?.connected == true) {
      _socket!.emit('device:status', {
        'deviceId': _apiService.deviceId,
        'status': status,
        if (totalFollowed != null) 'totalFollowed': totalFollowed,
      });
    }
  }

  // Yêu cầu cập nhật stats
  void requestStats() {
    if (_socket?.connected == true) {
      _socket!.emit('stats:request');
    }
  }

  // Ngắt kết nối
  void disconnect() {
    _socket?.disconnect();
    _socket?.dispose();
    _socket = null;
  }
}
```

---

## 4. Ví Dụ Sử Dụng Trong Flutter App

```dart
// lib/main.dart
import 'package:flutter/material.dart';
import 'services/api_service.dart';
import 'services/socket_service.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  
  // Khởi tạo API Service
  await ApiService().init();
  
  runApp(const MyApp());
}

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'TikTok Follow Tool',
      home: const HomePage(),
    );
  }
}

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final ApiService _api = ApiService();
  final SocketService _socket = SocketService();
  
  List<dynamic> _ids = [];
  Map<String, dynamic>? _stats;
  bool _isRunning = false;
  String _status = 'Chưa đăng ký';

  @override
  void initState() {
    super.initState();
    _initApp();
  }

  Future<void> _initApp() async {
    // Kiểm tra đã đăng ký chưa
    if (_api.isAuthenticated) {
      setState(() => _status = 'Đã đăng ký');
      _connectSocket();
    }
  }

  void _connectSocket() {
    _socket.onStatsUpdate = (stats) {
      setState(() => _stats = stats);
    };

    _socket.onDeviceCommand = (data) {
      final command = data['command'];
      if (command == 'start') {
        _startFollowing();
      } else if (command == 'stop') {
        _stopFollowing();
      }
    };

    _socket.connect();
  }

  // Đăng ký device
  Future<void> _registerDevice() async {
    final result = await _api.registerDevice('Flutter Device');
    
    if (result['success'] == true) {
      setState(() => _status = 'Đã đăng ký');
      _connectSocket();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Đăng ký thành công!')),
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Lỗi: ${result['error']}')),
      );
    }
  }

  // Lấy IDs và bắt đầu follow
  Future<void> _startFollowing() async {
    setState(() => _isRunning = true);
    _socket.sendDeviceStatus('busy');

    while (_isRunning) {
      // Lấy IDs
      final result = await _api.fetchIds(limit: 5);
      
      if (result['success'] != true) {
        if (result['code'] == 401) {
          // Token hết hạn - đăng ký lại
          setState(() {
            _status = 'Token hết hạn - cần đăng ký lại';
            _isRunning = false;
          });
          break;
        }
        await Future.delayed(const Duration(seconds: 5));
        continue;
      }

      final ids = result['data']?['ids'] ?? [];
      if (ids.isEmpty) {
        // Không còn ID nào
        await Future.delayed(const Duration(seconds: 10));
        continue;
      }

      setState(() => _ids = ids);

      // Xử lý từng ID
      for (var idData in ids) {
        if (!_isRunning) break;
        
        final tiktokId = idData['id'];
        
        // TODO: Thực hiện follow TikTok ID ở đây
        // Giả lập delay
        await Future.delayed(const Duration(seconds: 2));

        // Cập nhật trạng thái
        await _api.updateIdStatus(
          tiktokId: tiktokId,
          status: 'completed', // hoặc 'failed'
        );
      }
    }

    _socket.sendDeviceStatus('online');
  }

  void _stopFollowing() {
    setState(() => _isRunning = false);
  }

  @override
  void dispose() {
    _socket.disconnect();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('TikTok Follow Tool')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Trạng thái: $_status'),
            const SizedBox(height: 8),
            Text('Device ID: ${_api.deviceId ?? "N/A"}'),
            const SizedBox(height: 16),
            
            if (!_api.isAuthenticated)
              ElevatedButton(
                onPressed: _registerDevice,
                child: const Text('Đăng ký Device'),
              ),
            
            if (_api.isAuthenticated) ...[
              Row(
                children: [
                  ElevatedButton(
                    onPressed: _isRunning ? null : _startFollowing,
                    child: const Text('Bắt đầu'),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: _isRunning ? _stopFollowing : null,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.red,
                    ),
                    child: const Text('Dừng'),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Text('IDs đang xử lý: ${_ids.length}'),
              if (_stats != null) ...[
                const SizedBox(height: 8),
                Text('Tổng: ${_stats!['totalIds']}'),
                Text('Hoàn thành: ${_stats!['completedIds']}'),
                Text('Thất bại: ${_stats!['failedIds']}'),
              ],
            ],
          ],
        ),
      ),
    );
  }
}
```

---

## 5. Xử Lý Lỗi 401 (Unauthorized)

Lỗi 401 xảy ra khi:
1. **Chưa đăng ký device** - Gọi `registerDevice()` trước
2. **Token hết hạn** - Token có thời hạn 24h, cần đăng ký lại
3. **Token không hợp lệ** - Xóa token cũ và đăng ký lại

```dart
// Xử lý tự động khi gặp lỗi 401
Future<Map<String, dynamic>> safeApiCall(
  Future<Map<String, dynamic>> Function() apiCall,
) async {
  final result = await apiCall();
  
  if (result['code'] == 401) {
    // Thử đăng ký lại
    final registerResult = await ApiService().registerDevice('Flutter Device');
    if (registerResult['success'] == true) {
      // Thử lại API call
      return await apiCall();
    }
  }
  
  return result;
}
```

---

## 6. Flow Hoạt Động

```
┌─────────────────┐
│   App Start     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐     ┌─────────────────┐
│ Check Token     │──No─▶│ Register Device │
│ (SharedPrefs)   │     │ POST /auth/reg  │
└────────┬────────┘     └────────┬────────┘
         │Yes                    │
         ▼                       ▼
┌─────────────────┐     ┌─────────────────┐
│ Connect Socket  │◀────│ Save Token      │
└────────┬────────┘     └─────────────────┘
         │
         ▼
┌─────────────────┐
│ Fetch IDs       │
│ POST /ids/fetch │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Process Each ID │
│ (Follow TikTok) │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Update Status   │
│ POST /ids/update│
└────────┬────────┘
         │
         ▼
    (Lặp lại)
```

---

## 7. Socket Events Reference

### Emit (App gửi lên server):
| Event | Data | Mô tả |
|-------|------|-------|
| `device:register` | `{deviceId}` | Đăng ký device với socket |
| `device:status` | `{deviceId, status, totalFollowed}` | Cập nhật trạng thái |
| `stats:request` | - | Yêu cầu cập nhật thống kê |

### Listen (Server gửi xuống app):
| Event | Data | Mô tả |
|-------|------|-------|
| `stats:update` | Stats object | Cập nhật thống kê realtime |
| `device:command` | `{command, config}` | Lệnh từ admin (start/stop) |
| `devices:update` | - | Thông báo có thay đổi devices |
| `device:offline` | `{deviceId}` | Device khác offline |

---

## 8. Tài Khoản Admin Web

- **URL**: https://devitmous.site/login
- **Username**: `admin`
- **Password**: `admin123@`

---

## Lưu Ý Quan Trọng

1. **Luôn gọi `ApiService().init()`** trước khi sử dụng
2. **Đăng ký device trước** khi gọi các API khác
3. **Xử lý lỗi 401** bằng cách đăng ký lại device
4. **Kết nối Socket** sau khi có token để nhận realtime updates
5. **Token hết hạn sau 24h** - App nên tự động đăng ký lại

---

## Liên Hệ Hỗ Trợ

Nếu gặp vấn đề, kiểm tra:
1. Kết nối internet
2. Server status tại https://devitmous.site
3. Console logs trong app
4. PM2 logs: `pm2 logs devitmous`
