'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Users, CheckCircle, Clock, AlertCircle, Upload, 
  Smartphone, BarChart3, Settings, LogOut, RefreshCw,
  Play, Pause, Trash2, Menu, Activity, BookOpen,
  Calendar, Database, Copy, Check, List, Search,
  ChevronLeft, ChevronRight, Square, CheckSquare, XCircle, X,
  StopCircle, RotateCcw, Zap, Download, ArrowUpDown, Filter
} from 'lucide-react';

interface Stats {
  totalIds: number;
  completedIds: number;
  failedIds: number;
  pendingIds: number;
  activeDevices: number;
  completionRate: number;
  todayCompleted?: number;
  todayFailed?: number;
  assignedIds?: number;
  // Fetch-based stats
  totalFetchSlots?: number;
  usedFetchSlots?: number;
  remainingFetchSlots?: number;
  fullyFetchedIds?: number;
  todayFetched?: number;
  // Chi tiết theo trạng thái fetch
  fetchStats?: {
    assigned: number;   // Đang chờ xử lý
    completed: number;  // Follow thành công
    failed: number;     // Follow thất bại
  };
}

interface Device {
  deviceId: string;
  deviceName: string;
  status: 'online' | 'offline' | 'busy' | 'idle';
  lastSeen: string;
  totalFollowed: number;
  failedCount?: number;
  fetchCount?: number;
  successCount?: number;
  assignedCount?: number; // Số lần đang chờ xử lý
  currentTask?: string;
  currentId?: string;
  currentStep?: string;
  isRunning?: boolean;
}

interface FetchedByEntry {
  deviceId: string;
  status: 'assigned' | 'completed' | 'failed';
  fetchedAt?: string;
  completedAt?: string;
  failedAt?: string;
  error?: string;
}

interface TikTokId {
  _id: string;
  id: string;
  tiktokId: string;
  status: string;
  batchId: string;
  retryCount: number;
  error?: string;
  assignedTo?: string;
  maxFetchCount: number;
  fetchCount: number;
  fetchedBy: (FetchedByEntry | string)[];
  createdAt: string;
}

interface IdsCounts {
  total: number;
  pending: number;
  assigned: number;
  processing: number;
  completed: number;
  failed: number;
  skipped: number;
}

interface ModalState {
  isOpen: boolean;
  title: string;
  message: string;
  type: 'confirm' | 'alert';
  onConfirm?: () => void;
}

export default function DashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<Stats | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [uploading, setUploading] = useState(false);
  const [batchName, setBatchName] = useState('');
  const [maxFetchCount, setMaxFetchCount] = useState(100);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [copiedEndpoint, setCopiedEndpoint] = useState('');
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [countdown, setCountdown] = useState(60);

  // IDs Management State
  const [ids, setIds] = useState<TikTokId[]>([]);
  const [idsCounts, setIdsCounts] = useState<IdsCounts | null>(null);
  const [idsPage, setIdsPage] = useState(1);
  const [idsTotalPages, setIdsTotalPages] = useState(1);
  const [idsFilter, setIdsFilter] = useState('all');
  const [idsSearch, setIdsSearch] = useState('');
  const [idsSortBy, setIdsSortBy] = useState('createdAt');
  const [idsSortOrder, setIdsSortOrder] = useState('asc');
  const [idsDeviceFilter, setIdsDeviceFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [idsLoading, setIdsLoading] = useState(false);
  const [idsMessage, setIdsMessage] = useState({ type: '', text: '' });
  const [uniqueDeviceIds, setUniqueDeviceIds] = useState<string[]>([]);

  // Devices Pagination State
  const [devicesPage, setDevicesPage] = useState(1);
  const devicesPerPage = 100;
  
  // Sắp xếp devices: busy -> online -> offline
  const sortedDevices = [...devices].sort((a, b) => {
    const order = { busy: 0, online: 1, offline: 2 };
    return (order[a.status as keyof typeof order] || 2) - (order[b.status as keyof typeof order] || 2);
  });

  // Device Modal State - hiển thị danh sách thiết bị đã fetch
  const [deviceModal, setDeviceModal] = useState<{
    isOpen: boolean;
    title: string;
    devices: FetchedByEntry[];
  }>({ isOpen: false, title: '', devices: [] });

  // Modal State
  const [modal, setModal] = useState<ModalState>({
    isOpen: false,
    title: '',
    message: '',
    type: 'alert'
  });

  const showModal = (title: string, message: string, type: 'confirm' | 'alert' = 'alert', onConfirm?: () => void) => {
    setModal({ isOpen: true, title, message, type, onConfirm });
  };

  const closeModal = () => {
    setModal({ ...modal, isOpen: false });
  };

  const confirmModal = () => {
    if (modal.onConfirm) modal.onConfirm();
    closeModal();
  };

  // Refresh all data
  const refreshAll = () => {
    fetchStats();
    fetchDevices();
    if (activeTab === 'ids-management') {
      fetchIds();
    }
    setLastUpdate(new Date());
    setCountdown(60);
  };

  // Polling 60s với countdown
  useEffect(() => {
    fetchStats();
    fetchDevices();
    
    // Countdown timer - cập nhật mỗi giây
    const countdownInterval = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          // Refresh khi countdown về 0
          fetchStats();
          fetchDevices();
          if (activeTab === 'ids-management') {
            fetchIds();
          }
          setLastUpdate(new Date());
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    
    return () => clearInterval(countdownInterval);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'ids-management') {
      fetchIds();
    }
  }, [activeTab, idsPage, idsFilter, idsSortBy, idsSortOrder, idsDeviceFilter]);

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/stats');
      const data = await res.json();
      if (data.success) setStats(data.data);
    } catch (error) {
      console.error('Lỗi tải thống kê:', error);
    }
  };

  const fetchDevices = async () => {
    try {
      const res = await fetch('/api/device/list');
      const data = await res.json();
      if (data.success) setDevices(data.data || []);
    } catch (error) {
      console.error('Lỗi tải danh sách thiết bị:', error);
    }
  };

  const fetchIds = async () => {
    setIdsLoading(true);
    try {
      const params = new URLSearchParams({
        page: idsPage.toString(),
        limit: '20',
        status: idsFilter,
        search: idsSearch,
        sortBy: idsSortBy,
        sortOrder: idsSortOrder,
        device: idsDeviceFilter
      });
      const res = await fetch(`/api/ids/list?${params}`);
      const data = await res.json();
      if (data.success) {
        setIds(data.data.ids);
        setIdsCounts(data.data.counts);
        setIdsTotalPages(data.data.pagination.totalPages);
        if (data.data.uniqueDeviceIds) {
          setUniqueDeviceIds(data.data.uniqueDeviceIds);
        }
      }
    } catch (error) {
      console.error('Lỗi tải danh sách IDs:', error);
    } finally {
      setIdsLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setMessage({ type: '', text: '' });

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('batchName', batchName || `Batch ${new Date().toLocaleString('vi-VN')}`);
      formData.append('maxFetchCount', maxFetchCount.toString());

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      
      if (data.success) {
        let msg = data.data.message;
        if (data.data.duplicatesList?.inFile?.length > 0) {
          msg += `\n\nID trùng trong file: ${data.data.duplicatesList.inFile.slice(0,5).join(', ')}${data.data.duplicatesList.inFile.length > 5 ? '...' : ''}`;
        }
        if (data.data.duplicatesList?.inDb?.length > 0) {
          msg += `\n\nID đã tồn tại: ${data.data.duplicatesList.inDb.slice(0,5).join(', ')}${data.data.duplicatesList.inDb.length > 5 ? '...' : ''}`;
        }
        setMessage({ type: 'success', text: msg });
        setBatchName('');
        fetchStats();
        if (activeTab === 'ids-management') fetchIds();
      } else {
        setMessage({ type: 'error', text: data.error || 'Tải lên thất bại' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Lỗi khi tải lên file' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeviceCommand = async (deviceId: string, command: string) => {
    try {
      await fetch('/api/device/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, command })
      });
      fetchDevices();
    } catch (error) {
      console.error('Lỗi gửi lệnh:', error);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/login', { method: 'DELETE' });
    router.push('/login');
  };

  const copyToClipboard = (text: string, endpoint: string) => {
    navigator.clipboard.writeText(text);
    setCopiedEndpoint(endpoint);
    setTimeout(() => setCopiedEndpoint(''), 2000);
  };

  // IDs Management Functions
  const toggleSelectId = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === ids.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(ids.map(item => item._id)));
    }
  };

  const handleDeleteSelected = () => {
    if (selectedIds.size === 0) return;
    showModal(
      'Xác nhận xóa',
      `Bạn có chắc chắn muốn xóa ${selectedIds.size} ID đã chọn?`,
      'confirm',
      async () => {
        setIdsLoading(true);
        try {
          const res = await fetch('/api/ids/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids: Array.from(selectedIds) })
          });
          const data = await res.json();
          if (data.success) {
            setIdsMessage({ type: 'success', text: data.data.message });
            setSelectedIds(new Set());
            fetchIds();
            fetchStats();
          } else {
            setIdsMessage({ type: 'error', text: data.error });
          }
        } catch (error) {
          setIdsMessage({ type: 'error', text: 'Lỗi khi xóa' });
        } finally {
          setIdsLoading(false);
        }
      }
    );
  };

  const handleDeleteAll = (status?: string) => {
    const statusText = status && status !== 'all' ? ` trạng thái "${getStatusText(status)}"` : '';
    showModal(
      'Xác nhận xóa tất cả',
      `Bạn có chắc chắn muốn xóa TẤT CẢ ID${statusText}? Hành động này không thể hoàn tác!`,
      'confirm',
      async () => {
        setIdsLoading(true);
        try {
          const res = await fetch('/api/ids/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deleteAll: true, status: status || undefined })
          });
          const data = await res.json();
          if (data.success) {
            setIdsMessage({ type: 'success', text: data.data.message });
            setSelectedIds(new Set());
            fetchIds();
            fetchStats();
          } else {
            setIdsMessage({ type: 'error', text: data.error });
          }
        } catch (error) {
          setIdsMessage({ type: 'error', text: 'Lỗi khi xóa' });
        } finally {
          setIdsLoading(false);
        }
      }
    );
  };

  const handleSetStatus = (newStatus: string, forSelected: boolean) => {
    if (forSelected && selectedIds.size === 0) return;
    const count = forSelected ? selectedIds.size : (idsCounts?.total || 0);
    const resetNote = newStatus === 'pending' ? '\n\n(Trạng thái sẽ được reset hoàn toàn: xóa thiết bị gán, retry=0, xóa lỗi)' : '';
    
    showModal(
      'Xác nhận đổi trạng thái',
      `Bạn có chắc chắn muốn đổi ${count} ID sang trạng thái "${getStatusText(newStatus)}"?${resetNote}`,
      'confirm',
      async () => {
        setIdsLoading(true);
        try {
          const body = forSelected 
            ? { ids: Array.from(selectedIds), newStatus }
            : { updateAll: true, newStatus, currentStatus: idsFilter !== 'all' ? idsFilter : undefined };

          const res = await fetch('/api/ids/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          const data = await res.json();
          if (data.success) {
            setIdsMessage({ type: 'success', text: data.data.message });
            setSelectedIds(new Set());
            fetchIds();
            fetchStats();
          } else {
            setIdsMessage({ type: 'error', text: data.error });
          }
        } catch (error) {
          setIdsMessage({ type: 'error', text: 'Lỗi khi cập nhật' });
        } finally {
          setIdsLoading(false);
        }
      }
    );
  };

  const getDeviceName = (deviceId?: string) => {
    if (!deviceId) return '-';
    const device = devices.find(d => d.deviceId === deviceId);
    return device ? device.deviceName : deviceId.slice(0, 10) + '...';
  };

  const StatCard = ({ title, value, icon: Icon, color, subtext }: any) => (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{title}</p>
          <p className={`text-3xl font-bold mt-2 ${color}`}>{value}</p>
          {subtext && <p className="text-xs text-gray-400 mt-1">{subtext}</p>}
        </div>
        <div className={`p-3 rounded-lg ${color.replace('text-', 'bg-').replace('-600', '-100')}`}>
          <Icon className={`w-6 h-6 ${color}`} />
        </div>
      </div>
    </div>
  );

  const ApiEndpoint = ({ method, path, description, body }: { method: string; path: string; description: string; body?: string }) => (
    <div className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 bg-white">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className={`px-2 py-1 text-xs font-bold rounded ${
            method === 'GET' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
          }`}>{method}</span>
          <code className="text-sm font-mono text-gray-800">{path}</code>
        </div>
        <button
          onClick={() => copyToClipboard(`${window.location.origin}${path}`, path)}
          className="p-1 hover:bg-gray-200 rounded"
        >
          {copiedEndpoint === path ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-gray-400" />}
        </button>
      </div>
      <p className="text-sm text-gray-700">{description}</p>
      {body && (
        <pre className="mt-2 p-3 bg-gray-800 text-gray-100 rounded text-xs overflow-x-auto">
          {body}
        </pre>
      )}
    </div>
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-700';
      case 'completed': return 'bg-green-100 text-green-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending': return 'Chờ xử lý';
      case 'completed': return 'Hoàn thành';
      default: return status;
    }
  };

  // Modal Component
  const Modal = () => {
    if (!modal.isOpen) return null;
    
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div className="fixed inset-0 bg-black/50" onClick={closeModal} />
        <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200">
          <button onClick={closeModal} className="absolute top-4 right-4 p-1 hover:bg-gray-100 rounded-full">
            <X className="w-5 h-5 text-gray-500" />
          </button>
          
          <div className="flex items-center gap-3 mb-4">
            {modal.type === 'confirm' ? (
              <div className="p-2 bg-yellow-100 rounded-full">
                <AlertCircle className="w-6 h-6 text-yellow-600" />
              </div>
            ) : (
              <div className="p-2 bg-blue-100 rounded-full">
                <CheckCircle className="w-6 h-6 text-blue-600" />
              </div>
            )}
            <h3 className="text-lg font-semibold text-gray-800">{modal.title}</h3>
          </div>
          
          <p className="text-gray-600 mb-6 whitespace-pre-wrap">{modal.message}</p>
          
          <div className="flex gap-3 justify-end">
            {modal.type === 'confirm' ? (
              <>
                <button onClick={closeModal} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium">
                  Hủy bỏ
                </button>
                <button onClick={confirmModal} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg font-medium">
                  Xác nhận
                </button>
              </>
            ) : (
              <button onClick={closeModal} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg font-medium">
                Đóng
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Modal />
      
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={`fixed top-0 left-0 z-50 h-full w-64 bg-white shadow-lg transform transition-transform lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-6 border-b">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
              <Activity className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-gray-800">TikTok Tool</h1>
              <p className="text-xs text-gray-500">Quản lý hệ thống</p>
            </div>
          </div>
        </div>

        <nav className="p-4 space-y-2">
          {[
            { id: 'overview', label: 'Tổng quan', icon: BarChart3 },
            { id: 'ids-management', label: 'Quản lý ID', icon: List },
            { id: 'devices', label: 'Thiết bị', icon: Smartphone },
            { id: 'upload', label: 'Tải lên', icon: Upload },
            { id: 'api-docs', label: 'Hướng dẫn API', icon: BookOpen },
            { id: 'settings', label: 'Cài đặt', icon: Settings },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition ${
                activeTab === item.id ? 'bg-blue-50 text-blue-600' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-4 border-t">
          <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-3 text-red-600 hover:bg-red-50 rounded-lg transition">
            <LogOut className="w-5 h-5" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="lg:ml-64">
        {/* Header */}
        <header className="bg-white shadow-sm border-b sticky top-0 z-30">
          <div className="flex items-center justify-between px-4 py-4 lg:px-8">
            <div className="flex items-center gap-4">
              <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 hover:bg-gray-100 rounded-lg">
                <Menu className="w-6 h-6" />
              </button>
              <h2 className="text-xl font-semibold text-gray-800">
                {activeTab === 'overview' && 'Tổng quan & Thống kê'}
                {activeTab === 'ids-management' && 'Quản lý TikTok IDs'}
                {activeTab === 'devices' && 'Quản lý thiết bị'}
                {activeTab === 'upload' && 'Tải lên TikTok IDs'}
                {activeTab === 'api-docs' && 'Hướng dẫn sử dụng API'}
                {activeTab === 'settings' && 'Cài đặt'}
              </h2>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={refreshAll}
                className="flex items-center gap-2 px-3 py-2 bg-blue-50 hover:bg-blue-100 rounded-lg text-blue-600 transition"
                title="Làm mới dữ liệu"
              >
                <RefreshCw className="w-4 h-4" />
                <span className="text-sm font-medium">Làm mới</span>
                <span className="text-xs bg-blue-200 text-blue-700 px-2 py-0.5 rounded-full font-mono">
                  {countdown}s
                </span>
              </button>
            </div>
          </div>
        </header>

        <div className="p-4 lg:p-8">
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Thống kê theo lượt fetch */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard 
                  title="Tổng lượt Fetch" 
                  value={stats?.totalFetchSlots || 0} 
                  icon={Database} 
                  color="text-blue-600" 
                  subtext={`${stats?.totalIds || 0} ID x max fetch`} 
                />
                <StatCard 
                  title="Đã Fetch" 
                  value={stats?.usedFetchSlots || 0} 
                  icon={CheckCircle} 
                  color="text-green-600" 
                  subtext={`${stats?.completionRate || 0}% hoàn thành`} 
                />
                <StatCard 
                  title="Còn lại" 
                  value={stats?.remainingFetchSlots || 0} 
                  icon={Clock} 
                  color="text-yellow-600" 
                  subtext="Lượt fetch chờ xử lý" 
                />
                <StatCard 
                  title="Thiết bị" 
                  value={stats?.activeDevices || 0} 
                  icon={Smartphone} 
                  color="text-purple-600" 
                  subtext="Đang kết nối" 
                />
              </div>

              {/* Tiến độ theo lượt fetch */}
              <div className="bg-white rounded-xl shadow-sm border p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-gray-800">Tiến độ Fetch</h3>
                  <span className="text-sm text-gray-500">
                    {stats?.usedFetchSlots?.toLocaleString() || 0} / {stats?.totalFetchSlots?.toLocaleString() || 0} lượt
                  </span>
                </div>
                <div className="w-full h-4 bg-gray-100 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-blue-500 to-green-500 rounded-full transition-all duration-500" 
                    style={{ width: `${stats?.completionRate || 0}%` }} 
                  />
                </div>
                <div className="flex justify-between mt-2 text-sm">
                  <span className="text-green-600">Đã fetch: {stats?.usedFetchSlots?.toLocaleString() || 0}</span>
                  <span className="text-yellow-600">Còn lại: {stats?.remainingFetchSlots?.toLocaleString() || 0}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Thống kê theo lượt fetch */}
                <div className="bg-white rounded-xl shadow-sm border p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Database className="w-5 h-5 text-blue-600" />
                    <h3 className="font-semibold text-gray-800">Thống kê theo Lượt Fetch</h3>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-blue-50 rounded-lg text-center">
                      <p className="text-xl font-bold text-blue-600">{stats?.totalFetchSlots?.toLocaleString() || 0}</p>
                      <p className="text-xs text-gray-600">Tổng lượt fetch</p>
                    </div>
                    <div className="p-3 bg-green-50 rounded-lg text-center">
                      <p className="text-xl font-bold text-green-600">{stats?.usedFetchSlots?.toLocaleString() || 0}</p>
                      <p className="text-xs text-gray-600">Đã fetch</p>
                    </div>
                    <div className="p-3 bg-yellow-50 rounded-lg text-center">
                      <p className="text-xl font-bold text-yellow-600">{stats?.remainingFetchSlots?.toLocaleString() || 0}</p>
                      <p className="text-xs text-gray-600">Còn lại</p>
                    </div>
                    <div className="p-3 bg-purple-50 rounded-lg text-center">
                      <p className="text-xl font-bold text-purple-600">{stats?.fullyFetchedIds || 0}</p>
                      <p className="text-xs text-gray-600">ID đạt max</p>
                    </div>
                  </div>
                </div>

                {/* Thống kê chi tiết theo trạng thái fetch */}
                <div className="bg-white rounded-xl shadow-sm border p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <BarChart3 className="w-5 h-5 text-purple-600" />
                    <h3 className="font-semibold text-gray-800">Chi tiết trạng thái Fetch</h3>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 bg-yellow-50 rounded-lg text-center">
                      <p className="text-xl font-bold text-yellow-600">{stats?.fetchStats?.assigned || 0}</p>
                      <p className="text-xs text-gray-600">Chờ xử lý</p>
                      <p className="text-[10px] text-gray-400">Đã fetch, chưa hoàn thành</p>
                    </div>
                    <div className="p-3 bg-green-50 rounded-lg text-center">
                      <p className="text-xl font-bold text-green-600">{stats?.fetchStats?.completed || 0}</p>
                      <p className="text-xs text-gray-600">Follow thành công</p>
                      <p className="text-[10px] text-gray-400">Đã follow xong</p>
                    </div>
                    <div className="p-3 bg-red-50 rounded-lg text-center">
                      <p className="text-xl font-bold text-red-600">{stats?.fetchStats?.failed || 0}</p>
                      <p className="text-xs text-gray-600">Follow lỗi</p>
                      <p className="text-[10px] text-gray-400">Thất bại khi follow</p>
                    </div>
                  </div>
                  <p className="text-xs text-gray-400 mt-3 text-center">Cập nhật: {lastUpdate.toLocaleTimeString('vi-VN')}</p>
                </div>
              </div>

              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-4">Thiết bị đang hoạt động</h3>
                {devices.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">Chưa có thiết bị nào kết nối</p>
                ) : (
                  <div className="space-y-3">
                    {devices.slice(0, 5).map((device) => (
                      <div key={device.deviceId} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className={`w-3 h-3 rounded-full ${device.status === 'online' ? 'bg-green-500' : device.status === 'busy' ? 'bg-yellow-500' : 'bg-gray-400'}`} />
                          <div>
                            <p className="font-medium text-gray-800">{device.deviceName}</p>
                            <p className="text-xs text-gray-500">Đã follow: {device.totalFollowed}</p>
                          </div>
                        </div>
                        <span className={`text-xs px-2 py-1 rounded-full ${device.status === 'online' ? 'bg-green-100 text-green-600' : device.status === 'busy' ? 'bg-yellow-100 text-yellow-600' : 'bg-gray-100 text-gray-600'}`}>
                          {device.status === 'online' ? 'Trực tuyến' : device.status === 'busy' ? 'Đang chạy' : 'Ngoại tuyến'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* IDs Management Tab */}
          {activeTab === 'ids-management' && (
            <div className="space-y-6">
              {/* Stats Cards - Chỉ 2 trạng thái: Chờ xử lý và Hoàn thành */}
              <div className="grid grid-cols-3 gap-4">
                <button onClick={() => { setIdsFilter('all'); setIdsPage(1); }} className={`p-4 rounded-lg text-center transition ${idsFilter === 'all' ? 'bg-blue-600 text-white' : 'bg-white border text-gray-800 hover:bg-gray-50'}`}>
                  <p className="text-2xl font-bold">{idsCounts?.total || 0}</p>
                  <p className="text-sm">Tất cả</p>
                </button>
                <button onClick={() => { setIdsFilter('pending'); setIdsPage(1); }} className={`p-4 rounded-lg text-center transition ${idsFilter === 'pending' ? 'bg-yellow-500 text-white' : 'bg-white border text-gray-800 hover:bg-gray-50'}`}>
                  <p className="text-2xl font-bold">{idsCounts?.pending || 0}</p>
                  <p className="text-sm">Chờ xử lý</p>
                </button>
                <button onClick={() => { setIdsFilter('completed'); setIdsPage(1); }} className={`p-4 rounded-lg text-center transition ${idsFilter === 'completed' ? 'bg-green-500 text-white' : 'bg-white border text-gray-800 hover:bg-gray-50'}`}>
                  <p className="text-2xl font-bold">{idsCounts?.completed || 0}</p>
                  <p className="text-sm">Hoàn thành</p>
                </button>
              </div>

              {/* Actions Bar */}
              <div className="bg-white rounded-xl shadow-sm border p-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex-1 min-w-[200px]">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Tìm kiếm ID..."
                        value={idsSearch}
                        onChange={(e) => setIdsSearch(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && fetchIds()}
                        className="w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white text-gray-900"
                      />
                    </div>
                  </div>

                  {selectedIds.size > 0 && (
                    <div className="flex items-center gap-2 px-3 py-1 bg-blue-50 rounded-lg">
                      <span className="text-sm text-blue-700 font-medium">Đã chọn: {selectedIds.size}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <div className="relative group">
                      <button className="px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-medium">
                        Đổi trạng thái
                      </button>
                      <div className="absolute right-0 mt-1 w-48 bg-white rounded-lg shadow-lg border opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                        <div className="p-2 border-b">
                          <p className="text-xs text-gray-500 font-medium">Cho {selectedIds.size > 0 ? selectedIds.size + ' ID đã chọn' : 'tất cả'}</p>
                        </div>
                        {['pending', 'completed'].map(status => (
                          <button
                            key={status}
                            onClick={() => handleSetStatus(status, selectedIds.size > 0)}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 text-gray-700"
                          >
                            → {getStatusText(status)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="relative group">
                      <button className="px-3 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium">
                        Xóa
                      </button>
                      <div className="absolute right-0 mt-1 w-56 bg-white rounded-lg shadow-lg border opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                        {selectedIds.size > 0 && (
                          <button onClick={handleDeleteSelected} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 text-red-600">
                            Xóa {selectedIds.size} ID đã chọn
                          </button>
                        )}
                        <button onClick={() => handleDeleteAll(idsFilter)} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 text-red-600">
                          Xóa tất cả {idsFilter !== 'all' ? getStatusText(idsFilter) : ''}
                        </button>
                      </div>
                    </div>

                    {/* Reset Fetch Count */}
                    <div className="relative group">
                      <button className="px-3 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm font-medium flex items-center gap-1">
                        <RotateCcw className="w-4 h-4" />
                        Reset Fetch
                      </button>
                      <div className="absolute right-0 mt-1 w-56 bg-white rounded-lg shadow-lg border opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                        {selectedIds.size > 0 && (
                          <button 
                            onClick={async () => {
                              const res = await fetch('/api/ids/reset-fetch', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ ids: Array.from(selectedIds) })
                              });
                              const data = await res.json();
                              if (data.success) {
                                setIdsMessage({ type: 'success', text: data.data.message });
                                fetchIds();
                              }
                            }}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 text-purple-600"
                          >
                            Reset {selectedIds.size} ID đã chọn
                          </button>
                        )}
                        <button 
                          onClick={async () => {
                            showModal('Xác nhận', `Reset fetch count cho tất cả ID ${idsFilter !== 'all' ? getStatusText(idsFilter) : ''}?`, 'confirm', async () => {
                              const res = await fetch('/api/ids/reset-fetch', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ resetAll: true, currentStatus: idsFilter })
                              });
                              const data = await res.json();
                              if (data.success) {
                                setIdsMessage({ type: 'success', text: data.data.message });
                                fetchIds();
                              }
                              closeModal();
                            });
                          }}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 text-purple-600"
                        >
                          Reset tất cả {idsFilter !== 'all' ? getStatusText(idsFilter) : ''}
                        </button>
                      </div>
                    </div>

                    {/* Download */}
                    <div className="relative group">
                      <button className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium flex items-center gap-1">
                        <Download className="w-4 h-4" />
                        Tải xuống
                      </button>
                      <div className="absolute right-0 mt-1 w-48 bg-white rounded-lg shadow-lg border opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                        <a 
                          href={`/api/ids/export?format=txt&status=${idsFilter}&device=${idsDeviceFilter}`}
                          className="block px-3 py-2 text-sm hover:bg-gray-50 text-gray-700"
                        >
                          📄 File TXT (chỉ ID)
                        </a>
                        <a 
                          href={`/api/ids/export?format=csv&status=${idsFilter}&device=${idsDeviceFilter}`}
                          className="block px-3 py-2 text-sm hover:bg-gray-50 text-gray-700"
                        >
                          📊 File CSV (Excel)
                        </a>
                        <a 
                          href={`/api/ids/export?format=json&status=${idsFilter}&device=${idsDeviceFilter}`}
                          className="block px-3 py-2 text-sm hover:bg-gray-50 text-gray-700"
                        >
                          🔧 File JSON
                        </a>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Filter theo Device và Trạng thái */}
                <div className="flex flex-wrap items-center gap-4 mt-4">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-gray-500" />
                    <select
                      value={idsFilter}
                      onChange={(e) => { setIdsFilter(e.target.value); setIdsPage(1); }}
                      className="px-3 py-2 border rounded-lg text-sm bg-white text-gray-700"
                    >
                      <option value="all">Tất cả trạng thái</option>
                      <option value="pending">Chờ xử lý</option>
                      <option value="completed">Hoàn thành</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={idsDeviceFilter}
                      onChange={(e) => { setIdsDeviceFilter(e.target.value); setIdsPage(1); }}
                      className="px-3 py-2 border rounded-lg text-sm bg-white text-gray-700"
                    >
                      <option value="">Tất cả thiết bị</option>
                      {/* Hiển thị devices đã đăng ký */}
                      {devices.map(device => (
                        <option key={device.deviceId} value={device.deviceId}>{device.deviceName}</option>
                      ))}
                      {/* Hiển thị deviceIds từ fetchedBy mà chưa có trong devices */}
                      {uniqueDeviceIds
                        .filter(id => !devices.find(d => d.deviceId === id))
                        .map(deviceId => (
                          <option key={deviceId} value={deviceId}>{deviceId.slice(0, 12)}... (chưa đăng ký)</option>
                        ))
                      }
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <ArrowUpDown className="w-4 h-4 text-gray-500" />
                    <select
                      value={`${idsSortBy}-${idsSortOrder}`}
                      onChange={(e) => {
                        const [field, order] = e.target.value.split('-');
                        setIdsSortBy(field);
                        setIdsSortOrder(order);
                        setIdsPage(1);
                      }}
                      className="px-3 py-2 border rounded-lg text-sm bg-white text-gray-700"
                    >
                      <option value="createdAt-asc">Cũ nhất trước (FIFO)</option>
                      <option value="createdAt-desc">Mới nhất trước</option>
                      <option value="fetchCount-desc">Fetch nhiều nhất</option>
                      <option value="fetchCount-asc">Fetch ít nhất</option>
                      <option value="updatedAt-desc">Cập nhật gần đây</option>
                    </select>
                  </div>
                </div>

                {idsMessage.text && (
                  <div className={`mt-4 p-3 rounded-lg ${idsMessage.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                    {idsMessage.text}
                  </div>
                )}
              </div>

              {/* IDs Table - Added device column */}
              <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="p-3 text-left">
                          <button onClick={toggleSelectAll} className="p-1 hover:bg-gray-200 rounded">
                            {selectedIds.size === ids.length && ids.length > 0 ? (
                              <CheckSquare className="w-5 h-5 text-blue-600" />
                            ) : (
                              <Square className="w-5 h-5 text-gray-400" />
                            )}
                          </button>
                        </th>
                        <th className="p-3 text-left text-sm font-medium text-gray-600">TikTok ID</th>
                        <th className="p-3 text-left text-sm font-medium text-gray-600">Trạng thái</th>
                        <th className="p-3 text-left text-sm font-medium text-gray-600">Thiết bị</th>
                        <th className="p-3 text-left text-sm font-medium text-gray-600 cursor-pointer hover:text-blue-600" onClick={() => { setIdsSortBy('fetchCount'); setIdsSortOrder(idsSortOrder === 'asc' ? 'desc' : 'asc'); }}>
                          Fetch {idsSortBy === 'fetchCount' && (idsSortOrder === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="p-3 text-left text-sm font-medium text-gray-600">Lỗi</th>
                        <th className="p-3 text-left text-sm font-medium text-gray-600 cursor-pointer hover:text-blue-600" onClick={() => { setIdsSortBy('createdAt'); setIdsSortOrder(idsSortOrder === 'asc' ? 'desc' : 'asc'); }}>
                          Ngày tạo {idsSortBy === 'createdAt' && (idsSortOrder === 'asc' ? '↑' : '↓')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {idsLoading ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-gray-500">
                            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                            Đang tải...
                          </td>
                        </tr>
                      ) : ids.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-gray-500">
                            Không có dữ liệu
                          </td>
                        </tr>
                      ) : (
                        ids.map((item) => (
                          <tr key={item._id} className="hover:bg-gray-50">
                            <td className="p-3">
                              <button onClick={() => toggleSelectId(item._id)} className="p-1 hover:bg-gray-200 rounded">
                                {selectedIds.has(item._id) ? (
                                  <CheckSquare className="w-5 h-5 text-blue-600" />
                                ) : (
                                  <Square className="w-5 h-5 text-gray-400" />
                                )}
                              </button>
                            </td>
                            <td className="p-3 font-mono text-sm text-gray-800">{item.tiktokId || item.id}</td>
                            <td className="p-3">
                              <span className={`px-2 py-1 text-xs font-medium rounded-full ${getStatusColor(item.status)}`}>
                                {getStatusText(item.status)}
                              </span>
                            </td>
                            <td className="p-3 text-sm">
                              {(() => {
                                const fetchedBy = item.fetchedBy || [];
                                const normalizedFetched = fetchedBy.map((f: any) => 
                                  typeof f === 'object' ? f : { deviceId: f, status: 'assigned' }
                                );
                                const completed = normalizedFetched.filter((f: any) => f.status === 'completed').length;
                                const failed = normalizedFetched.filter((f: any) => f.status === 'failed').length;
                                const assigned = normalizedFetched.filter((f: any) => f.status === 'assigned').length;
                                const displayDevices = normalizedFetched.slice(0, 3);
                                const hasMore = normalizedFetched.length > 3;
                                
                                if (normalizedFetched.length === 0) {
                                  return <span className="text-gray-400">-</span>;
                                }
                                
                                return (
                                  <div className="flex flex-wrap items-center gap-1">
                                    {displayDevices.map((f: any, idx: number) => (
                                      <span 
                                        key={idx} 
                                        className={`px-1.5 py-0.5 rounded text-xs cursor-help ${
                                          f.status === 'completed' ? 'bg-green-100 text-green-700' :
                                          f.status === 'failed' ? 'bg-red-100 text-red-700' :
                                          'bg-yellow-100 text-yellow-700'
                                        }`}
                                        title={`ID: ${f.deviceId}`}
                                      >
                                        {getDeviceName(f.deviceId)}
                                      </span>
                                    ))}
                                    {hasMore && (
                                      <button
                                        onClick={() => setDeviceModal({
                                          isOpen: true,
                                          title: `Thiết bị đã fetch ID: ${item.tiktokId || item.id}`,
                                          devices: normalizedFetched
                                        })}
                                        className="px-1.5 py-0.5 bg-gray-200 text-gray-600 rounded text-xs hover:bg-gray-300"
                                      >
                                        +{normalizedFetched.length - 3}
                                      </button>
                                    )}
                                    {/* Badge counts */}
                                    {(completed > 0 || failed > 0 || assigned > 0) && normalizedFetched.length <= 3 && (
                                      <button
                                        onClick={() => setDeviceModal({
                                          isOpen: true,
                                          title: `Thiết bị đã fetch ID: ${item.tiktokId || item.id}`,
                                          devices: normalizedFetched
                                        })}
                                        className="ml-1 text-gray-400 hover:text-blue-600 text-xs"
                                      >
                                        Chi tiết
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="p-3 text-sm">
                              {(() => {
                                const fetchedBy = item.fetchedBy || [];
                                const normalizedFetched = fetchedBy.map((f: any) => 
                                  typeof f === 'object' ? f : { deviceId: f, status: 'assigned' }
                                );
                                const completed = normalizedFetched.filter((f: any) => f.status === 'completed').length;
                                const failed = normalizedFetched.filter((f: any) => f.status === 'failed').length;
                                const assigned = normalizedFetched.filter((f: any) => f.status === 'assigned').length;
                                const maxFetch = item.maxFetchCount || 100;
                                
                                return (
                                  <button
                                    onClick={() => setDeviceModal({
                                      isOpen: true,
                                      title: `Chi tiết Fetch ID: ${item.tiktokId || item.id}`,
                                      devices: normalizedFetched
                                    })}
                                    className="flex items-center gap-1 hover:bg-gray-100 px-2 py-1 rounded"
                                  >
                                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                      completed >= maxFetch ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                                    }`}>
                                      {item.fetchCount || 0}/{maxFetch}
                                    </span>
                                    {/* Badges for pending status */}
                                    {completed >= maxFetch ? null : (
                                      <div className="flex gap-0.5">
                                        {completed > 0 && <span className="w-5 h-5 flex items-center justify-center bg-green-500 text-white rounded-full text-xs">{completed}</span>}
                                        {failed > 0 && <span className="w-5 h-5 flex items-center justify-center bg-red-500 text-white rounded-full text-xs">{failed}</span>}
                                        {assigned > 0 && <span className="w-5 h-5 flex items-center justify-center bg-yellow-500 text-white rounded-full text-xs">{assigned}</span>}
                                      </div>
                                    )}
                                  </button>
                                );
                              })()}
                            </td>
                            <td className="p-3 text-sm text-red-600 max-w-[150px] truncate" title={item.error}>
                              {item.error || '-'}
                            </td>
                            <td className="p-3 text-sm text-gray-500">
                              {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border-t bg-gray-50">
                  <p className="text-sm text-gray-600">Trang {idsPage} / {idsTotalPages} ({idsCounts?.total || 0} ID)</p>
                  <div className="flex items-center gap-1 flex-wrap justify-center">
                    {/* << First */}
                    <button
                      onClick={() => setIdsPage(1)}
                      disabled={idsPage === 1}
                      className="px-2 py-1 text-sm font-bold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      «
                    </button>
                    {/* < Prev */}
                    <button
                      onClick={() => setIdsPage(p => Math.max(1, p - 1))}
                      disabled={idsPage === 1}
                      className="px-2 py-1 text-sm font-bold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      ‹
                    </button>
                    
                    {/* Page numbers: 1, 2, 3, ..., last */}
                    {(() => {
                      const pages: JSX.Element[] = [];
                      const maxVisible = 5;
                      
                      // Always show page 1
                      if (idsTotalPages > 0) {
                        pages.push(
                          <button
                            key={1}
                            onClick={() => setIdsPage(1)}
                            className={`w-8 h-8 text-sm rounded-lg border ${1 === idsPage ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-300 hover:bg-gray-100 text-gray-700'}`}
                          >
                            1
                          </button>
                        );
                      }
                      
                      // Show ... if needed
                      if (idsPage > 3) {
                        pages.push(<span key="dots1" className="px-1 text-gray-400">...</span>);
                      }
                      
                      // Show pages around current
                      const start = Math.max(2, idsPage - 1);
                      const end = Math.min(idsTotalPages - 1, idsPage + 1);
                      
                      for (let i = start; i <= end; i++) {
                        if (i > 1 && i < idsTotalPages) {
                          pages.push(
                            <button
                              key={i}
                              onClick={() => setIdsPage(i)}
                              className={`w-8 h-8 text-sm rounded-lg border ${i === idsPage ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-300 hover:bg-gray-100 text-gray-700'}`}
                            >
                              {i}
                            </button>
                          );
                        }
                      }
                      
                      // Show ... if needed
                      if (idsPage < idsTotalPages - 2) {
                        pages.push(<span key="dots2" className="px-1 text-gray-400">...</span>);
                      }
                      
                      // Always show last page
                      if (idsTotalPages > 1) {
                        pages.push(
                          <button
                            key={idsTotalPages}
                            onClick={() => setIdsPage(idsTotalPages)}
                            className={`w-8 h-8 text-sm rounded-lg border ${idsTotalPages === idsPage ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-300 hover:bg-gray-100 text-gray-700'}`}
                          >
                            {idsTotalPages}
                          </button>
                        );
                      }
                      
                      return pages;
                    })()}
                    
                    {/* > Next */}
                    <button
                      onClick={() => setIdsPage(p => Math.min(idsTotalPages, p + 1))}
                      disabled={idsPage === idsTotalPages || idsTotalPages === 0}
                      className="px-2 py-1 text-sm font-bold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      ›
                    </button>
                    {/* >> Last */}
                    <button
                      onClick={() => setIdsPage(idsTotalPages)}
                      disabled={idsPage === idsTotalPages || idsTotalPages === 0}
                      className="px-2 py-1 text-sm font-bold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      »
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Devices Tab */}
          {activeTab === 'devices' && (
            <div className="space-y-4">
              {/* Action Buttons */}
              <div className="bg-white rounded-xl shadow-sm border p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h3 className="font-semibold text-gray-800">Danh sách thiết bị ({devices.length})</h3>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => showModal(
                        'Xác nhận',
                        `Bạn có chắc muốn CHẠY tất cả ${devices.filter(d => d.status !== 'busy').length} thiết bị không đang chạy?`,
                        'confirm',
                        async () => {
                          for (const device of devices.filter(d => d.status !== 'busy')) {
                            await handleDeviceCommand(device.deviceId, 'start');
                          }
                          closeModal();
                        }
                      )}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-medium flex items-center gap-2"
                    >
                      <Play className="w-4 h-4" />
                      Chạy tất cả ({devices.filter(d => d.status !== 'busy').length})
                    </button>
                    <button
                      onClick={() => showModal(
                        'Xác nhận',
                        `Bạn có chắc muốn DỪNG tất cả ${devices.filter(d => d.status === 'busy').length} thiết bị đang chạy?`,
                        'confirm',
                        async () => {
                          for (const device of devices.filter(d => d.status === 'busy')) {
                            await handleDeviceCommand(device.deviceId, 'stop');
                          }
                          closeModal();
                        }
                      )}
                      className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 text-sm font-medium flex items-center gap-2"
                    >
                      <StopCircle className="w-4 h-4" />
                      Dừng tất cả ({devices.filter(d => d.status === 'busy').length})
                    </button>
                    <button
                      onClick={() => showModal(
                        'Xác nhận xóa',
                        `Bạn có chắc muốn XÓA tất cả ${devices.length} thiết bị? Hành động này không thể hoàn tác!`,
                        'confirm',
                        async () => {
                          for (const device of devices) {
                            await handleDeviceCommand(device.deviceId, 'remove');
                          }
                          closeModal();
                        }
                      )}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium flex items-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" />
                      Xóa tất cả ({devices.length})
                    </button>
                  </div>
                </div>
              </div>

              {/* Devices Grid */}
              {sortedDevices.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border p-12 text-center">
                  <Smartphone className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500">Chưa có thiết bị nào kết nối</p>
                  <p className="text-sm text-gray-400 mt-2">Cài đặt app Android/Flutter và đăng ký thiết bị</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
                    {sortedDevices
                      .slice((devicesPage - 1) * devicesPerPage, devicesPage * devicesPerPage)
                      .map((device) => (
                      <div 
                        key={device.deviceId} 
                        className={`relative rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all ${
                          device.status === 'busy' ? 'ring-2 ring-yellow-400' : 
                          device.status === 'online' ? 'ring-2 ring-green-400' : 'ring-1 ring-gray-200'
                        }`}
                      >
                        {/* Card Content */}
                        <div className={`p-3 ${
                          device.status === 'busy' ? 'bg-gradient-to-b from-yellow-50 to-yellow-100' : 
                          device.status === 'online' ? 'bg-gradient-to-b from-green-50 to-green-100' : 
                          'bg-gradient-to-b from-gray-50 to-gray-100'
                        }`}>
                          {/* Header: Icon + Name */}
                          <div className="flex items-center gap-2 mb-2">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                              device.status === 'busy' ? 'bg-yellow-200' : 
                              device.status === 'online' ? 'bg-green-200' : 'bg-gray-200'
                            }`}>
                              <Smartphone className={`w-4 h-4 ${
                                device.status === 'busy' ? 'text-yellow-600' : 
                                device.status === 'online' ? 'text-green-600' : 'text-gray-500'
                              }`} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-gray-800 truncate">{device.deviceName}</p>
                              <p className="text-xs text-gray-500 truncate">{device.deviceId.slice(0, 10)}...</p>
                            </div>
                          </div>
                          
                          {/* Status Badge */}
                          <div className="mb-2">
                            <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                              device.status === 'busy' ? 'bg-yellow-200 text-yellow-700' : 
                              device.status === 'online' ? 'bg-green-200 text-green-700' : 'bg-gray-200 text-gray-600'
                            }`}>
                              {device.status === 'busy' ? 'Đang chạy' : device.status === 'online' ? 'Trực tuyến' : 'Ngoại tuyến'}
                            </span>
                          </div>

                          {/* Stats: Chờ, OK, Lỗi */}
                          <div className="grid grid-cols-3 gap-1 mb-2 text-center">
                            <div className="bg-yellow-100 rounded-lg p-1">
                              <p className="text-xs text-yellow-600 font-bold">{device.assignedCount || 0}</p>
                              <p className="text-[10px] text-yellow-500">Chờ</p>
                            </div>
                            <div className="bg-green-100 rounded-lg p-1">
                              <p className="text-xs text-green-600 font-bold">{device.successCount || 0}</p>
                              <p className="text-[10px] text-green-500">OK</p>
                            </div>
                            <div className="bg-red-100 rounded-lg p-1">
                              <p className="text-xs text-red-600 font-bold">{device.failedCount || 0}</p>
                              <p className="text-[10px] text-red-500">Lỗi</p>
                            </div>
                          </div>

                          {/* Current Task */}
                          {device.currentStep && device.status === 'busy' && (
                            <div className="mb-2 p-1.5 bg-blue-100 rounded-lg">
                              <div className="flex items-center gap-1">
                                <Zap className="w-3 h-3 text-blue-600 animate-pulse flex-shrink-0" />
                                <span className="text-xs text-blue-700 font-medium truncate">{device.currentStep}</span>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Action Buttons - Bottom */}
                        <div className={`flex items-center justify-center gap-1.5 p-2 ${
                          device.status === 'busy' ? 'bg-yellow-100' : 
                          device.status === 'online' ? 'bg-green-100' : 'bg-gray-100'
                        }`}>
                          {device.status !== 'busy' ? (
                            <button onClick={() => handleDeviceCommand(device.deviceId, 'start')} className="p-2 bg-green-500 text-white rounded-lg hover:bg-green-600" title="Bắt đầu">
                              <Play className="w-4 h-4" />
                            </button>
                          ) : (
                            <>
                              <button onClick={() => handleDeviceCommand(device.deviceId, 'pause')} className="p-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600" title="Tạm dừng">
                                <Pause className="w-4 h-4" />
                              </button>
                              <button onClick={() => handleDeviceCommand(device.deviceId, 'stop')} className="p-2 bg-red-500 text-white rounded-lg hover:bg-red-600" title="Dừng">
                                <StopCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          {device.currentStep === 'Tạm dừng' && (
                            <button onClick={() => handleDeviceCommand(device.deviceId, 'resume')} className="p-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600" title="Tiếp tục">
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                          <button 
                            onClick={() => showModal(
                              'Xác nhận xóa',
                              `Bạn có chắc muốn xóa thiết bị "${device.deviceName}"?`,
                              'confirm',
                              () => { handleDeviceCommand(device.deviceId, 'remove'); closeModal(); }
                            )} 
                            className="p-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600" 
                            title="Xóa"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Pagination */}
                  {sortedDevices.length > devicesPerPage && (
                    <div className="bg-white rounded-xl shadow-sm border p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                      <p className="text-sm text-gray-600">
                        Trang {devicesPage} / {Math.ceil(sortedDevices.length / devicesPerPage)} ({sortedDevices.length} thiết bị)
                      </p>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setDevicesPage(1)}
                          disabled={devicesPage === 1}
                          className="px-2 py-1 text-sm font-bold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          «
                        </button>
                        <button
                          onClick={() => setDevicesPage(p => Math.max(1, p - 1))}
                          disabled={devicesPage === 1}
                          className="px-2 py-1 text-sm font-bold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          ‹
                        </button>
                        <span className="px-3 py-1 text-sm font-medium text-gray-700">{devicesPage}</span>
                        <button
                          onClick={() => setDevicesPage(p => Math.min(Math.ceil(sortedDevices.length / devicesPerPage), p + 1))}
                          disabled={devicesPage >= Math.ceil(sortedDevices.length / devicesPerPage)}
                          className="px-2 py-1 text-sm font-bold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          ›
                        </button>
                        <button
                          onClick={() => setDevicesPage(Math.ceil(sortedDevices.length / devicesPerPage))}
                          disabled={devicesPage >= Math.ceil(sortedDevices.length / devicesPerPage)}
                          className="px-2 py-1 text-sm font-bold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          »
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Upload Tab */}
          {activeTab === 'upload' && (
            <div className="max-w-2xl mx-auto">
              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-6">Tải lên file TikTok IDs</h3>
                
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Tên batch (tùy chọn)</label>
                      <input
                        type="text"
                        value={batchName}
                        onChange={(e) => setBatchName(e.target.value)}
                        placeholder="Nhập tên batch..."
                        className="w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white text-gray-900"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Số lượng máy được fetch mỗi ID</label>
                      <input
                        type="number"
                        min="1"
                        max="1000"
                        value={maxFetchCount}
                        onChange={(e) => setMaxFetchCount(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white text-gray-900"
                      />
                      <p className="mt-1 text-xs text-gray-500">Mỗi ID sẽ được tối đa N máy khác nhau fetch</p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Chọn file .txt chứa TikTok IDs</label>
                    <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer bg-gray-50 hover:bg-gray-100 transition">
                      <div className="flex flex-col items-center justify-center py-6">
                        <Upload className="w-10 h-10 text-gray-400 mb-3" />
                        <p className="mb-2 text-sm text-gray-500">
                          <span className="font-semibold text-blue-600">Nhấp để tải lên</span> hoặc kéo thả
                        </p>
                        <p className="text-xs text-gray-400">Chỉ chấp nhận file .txt</p>
                      </div>
                      <input type="file" className="hidden" accept=".txt" onChange={handleFileUpload} disabled={uploading} />
                    </label>
                  </div>

                  {message.text && (
                    <div className={`p-4 rounded-lg whitespace-pre-wrap ${message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                      {message.text}
                    </div>
                  )}

                  {uploading && (
                    <div className="flex items-center justify-center gap-2 text-blue-600">
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      Đang tải lên...
                    </div>
                  )}
                </div>

                <div className="mt-8 p-4 bg-gray-50 rounded-lg">
                  <h4 className="font-medium text-gray-800 mb-2">Hướng dẫn</h4>
                  <ul className="text-sm text-gray-600 space-y-1">
                    <li>• File .txt chứa các TikTok IDs, mỗi dòng một ID</li>
                    <li>• Có thể bao gồm dấu @ đầu mỗi dòng hoặc không</li>
                    <li>• Hệ thống tự động lọc các ID trùng trong file và database</li>
                    <li>• Hiển thị chi tiết số lượng ID mới và ID trùng</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* API Docs Tab */}
          {activeTab === 'api-docs' && (
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-2">Thông tin kết nối</h3>
                <p className="text-sm text-gray-600 mb-4">Sử dụng các endpoint dưới đây để tích hợp với app Flutter/Android</p>
                <div className="p-4 bg-blue-50 rounded-lg mb-4">
                  <p className="text-sm font-medium text-blue-800">Base URL</p>
                  <code className="text-lg font-mono text-blue-700">{typeof window !== 'undefined' ? window.location.origin : ''}/api</code>
                </div>
              </div>

              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-4">1. Đăng ký thiết bị</h3>
                <ApiEndpoint method="POST" path="/api/auth/register" description="Đăng ký thiết bị mới và nhận token xác thực." body={`{"deviceId": "unique-id", "deviceName": "Tên thiết bị"}`} />
              </div>

              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-4">2. Heartbeat & Lấy lệnh</h3>
                <ApiEndpoint method="POST" path="/api/device/heartbeat" description="Gửi heartbeat và nhận lệnh từ server (nếu có)." body={`{"deviceId": "...", "isRunning": true, "currentId": "..."}`} />
              </div>

              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-4">3. Lấy IDs đã gán</h3>
                <ApiEndpoint method="GET" path="/api/ids/assigned?deviceId=xxx" description="Lấy danh sách IDs đã được gán cho thiết bị (chờ xử lý, thất bại với retry < 3)." />
              </div>

              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-4">4. Lấy IDs mới</h3>
                <ApiEndpoint method="POST" path="/api/ids/fetch" description="Lấy IDs mới cần follow. Header: Authorization: Bearer token" body={`{"deviceId": "...", "limit": 1}`} />
              </div>

              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-4">5. Đánh dấu hoàn thành</h3>
                <ApiEndpoint method="POST" path="/api/ids/complete" description="Đánh dấu ID đã follow thành công." body={`{"tiktokId": "user123", "deviceId": "...", "status": "completed"}`} />
              </div>

              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-4">6. Đánh dấu thất bại</h3>
                <ApiEndpoint method="POST" path="/api/ids/failed" description="Đánh dấu ID follow thất bại (sẽ thử lại tối đa 3 lần)." body={`{"tiktokId": "user123", "deviceId": "...", "error": "Timeout"}`} />
              </div>

              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-4">7. Cập nhật tiến độ</h3>
                <ApiEndpoint method="POST" path="/api/device/progress" description="Gửi tiến độ realtime." body={`{"deviceId": "...", "status": "following", "currentId": "user123", "completedCount": 5, "failedCount": 1}`} />
              </div>
            </div>
          )}

          {/* Settings Tab */}
          {activeTab === 'settings' && (
            <div className="max-w-2xl mx-auto">
              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="font-semibold text-gray-800 mb-6">Cài đặt hệ thống</h3>
                
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">API Endpoint</label>
                    <input type="text" value={typeof window !== 'undefined' ? window.location.origin : ''} disabled className="w-full px-4 py-3 border rounded-lg bg-gray-50 text-gray-600" />
                    <p className="text-xs text-gray-500 mt-1">URL này được sử dụng cho app Android/Flutter</p>
                  </div>

                  <div className="pt-4 border-t">
                    <h4 className="font-medium text-gray-800 mb-4">Thông tin hệ thống</h4>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div className="p-3 bg-gray-50 rounded-lg">
                        <p className="text-gray-500">Tổng thiết bị</p>
                        <p className="font-semibold text-gray-800">{devices.length}</p>
                      </div>
                      <div className="p-3 bg-gray-50 rounded-lg">
                        <p className="text-gray-500">Thiết bị hoạt động</p>
                        <p className="font-semibold text-gray-800">{stats?.activeDevices || 0}</p>
                      </div>
                      <div className="p-3 bg-gray-50 rounded-lg">
                        <p className="text-gray-500">Tổng ID</p>
                        <p className="font-semibold text-gray-800">{stats?.totalIds || 0}</p>
                      </div>
                      <div className="p-3 bg-gray-50 rounded-lg">
                        <p className="text-gray-500">Tỷ lệ thành công</p>
                        <p className="font-semibold text-gray-800">{stats?.completionRate || 0}%</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Device Modal - Hiển thị danh sách thiết bị đã fetch dạng tags */}
      {deviceModal.isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
            <div className="p-4 border-b flex items-center justify-between">
              <h3 className="font-semibold text-gray-800">{deviceModal.title}</h3>
              <button 
                onClick={() => setDeviceModal({ isOpen: false, title: '', devices: [] })}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto max-h-[60vh]">
              {deviceModal.devices.length === 0 ? (
                <p className="text-center text-gray-500 py-4">Chưa có thiết bị nào fetch</p>
              ) : (
                <div className="space-y-2">
                  {deviceModal.devices.map((device, idx) => (
                    <div 
                      key={idx} 
                      className={`flex items-center justify-between p-3 rounded-lg border ${
                        device.status === 'completed' ? 'bg-green-50 border-green-200' :
                        device.status === 'failed' ? 'bg-red-50 border-red-200' :
                        'bg-yellow-50 border-yellow-200'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className={`w-3 h-3 rounded-full ${
                          device.status === 'completed' ? 'bg-green-500' :
                          device.status === 'failed' ? 'bg-red-500' :
                          'bg-yellow-500'
                        }`} />
                        <div>
                          <span className={`text-sm font-medium ${
                            device.status === 'completed' ? 'text-green-700' :
                            device.status === 'failed' ? 'text-red-700' :
                            'text-yellow-700'
                          }`}>
                            {getDeviceName(device.deviceId)}
                          </span>
                          <p className="text-[10px] text-gray-400 font-mono">{device.deviceId}</p>
                          {device.error && (
                            <p className="text-xs text-red-500 mt-0.5">{device.error}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right text-xs text-gray-500">
                        {device.fetchedAt && (
                          <p>Fetch: {new Date(device.fetchedAt).toLocaleString('vi-VN')}</p>
                        )}
                        {device.completedAt && (
                          <p className="text-green-600">Xong: {new Date(device.completedAt).toLocaleString('vi-VN')}</p>
                        )}
                        {device.failedAt && (
                          <p className="text-red-600">Lỗi: {new Date(device.failedAt).toLocaleString('vi-VN')}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="p-4 border-t bg-gray-50">
              <div className="flex justify-center gap-6 text-sm">
                <span className="flex items-center gap-1 text-green-600">
                  <span className="w-3 h-3 rounded-full bg-green-500"></span>
                  Hoàn thành: {deviceModal.devices.filter(d => d.status === 'completed').length}
                </span>
                <span className="flex items-center gap-1 text-red-600">
                  <span className="w-3 h-3 rounded-full bg-red-500"></span>
                  Thất bại: {deviceModal.devices.filter(d => d.status === 'failed').length}
                </span>
                <span className="flex items-center gap-1 text-yellow-600">
                  <span className="w-3 h-3 rounded-full bg-yellow-500"></span>
                  Đang xử lý: {deviceModal.devices.filter(d => d.status === 'assigned').length}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
