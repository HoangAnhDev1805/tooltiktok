'use client';

import { useState, useEffect } from 'react';
import { Upload, BarChart3, Users, CheckCircle, Clock, AlertCircle } from 'lucide-react';

interface Stats {
  totalIds: number;
  completedIds: number;
  failedIds: number;
  pendingIds: number;
  activeDevices: number;
  completionRate: number;
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [uploading, setUploading] = useState(false);
  const [batchName, setBatchName] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await fetch('/api/stats');
      const data = await response.json();
      if (data.success) {
        setStats(data.data);
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setMessage('');

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('batchName', batchName || `Batch ${new Date().toLocaleString('vi-VN')}`);

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      
      if (data.success) {
        setMessage(data.data.message);
        setBatchName('');
        fetchStats();
      } else {
        setMessage(data.error || 'Tải lên thất bại');
      }
    } catch (error) {
      setMessage('Lỗi khi tải lên file');
    } finally {
      setUploading(false);
    }
  };

  const StatCard = ({ title, value, icon: Icon, color }: any) => (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <p className="text-2xl font-bold text-gray-900">{value}</p>
        </div>
        <Icon className={`w-8 h-8 ${color}`} />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            TikTok Follow Tool Dashboard
          </h1>
          <p className="text-gray-600">
            Quản lý và theo dõi hoạt động follow TikTok tự động
          </p>
        </div>

        {/* Statistics */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
            <StatCard
              title="Tổng số ID"
              value={stats.totalIds}
              icon={Users}
              color="text-blue-500"
            />
            <StatCard
              title="Đã follow thành công"
              value={stats.completedIds}
              icon={CheckCircle}
              color="text-green-500"
            />
            <StatCard
              title="Đang chờ"
              value={stats.pendingIds}
              icon={Clock}
              color="text-yellow-500"
            />
            <StatCard
              title="Thất bại"
              value={stats.failedIds}
              icon={AlertCircle}
              color="text-red-500"
            />
            <StatCard
              title="Device đang hoạt động"
              value={stats.activeDevices}
              icon={BarChart3}
              color="text-purple-500"
            />
            <StatCard
              title="Tỷ lệ hoàn thành"
              value={`${stats.completionRate}%`}
              icon={CheckCircle}
              color="text-indigo-500"
            />
          </div>
        )}

        {/* Upload Section */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            Tải lên file TikTok IDs
          </h2>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tên batch (tùy chọn)
              </label>
              <input
                type="text"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder="Nhập tên batch..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Chọn file .txt chứa TikTok IDs
              </label>
              <div className="flex items-center justify-center w-full">
                <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer bg-gray-50 hover:bg-gray-100">
                  <div className="flex flex-col items-center justify-center pt-5 pb-6">
                    <Upload className="w-8 h-8 mb-2 text-gray-400" />
                    <p className="mb-2 text-sm text-gray-500">
                      <span className="font-semibold">Nhấp để tải lên</span> hoặc kéo thả file
                    </p>
                    <p className="text-xs text-gray-500">Chỉ chấp nhận file .txt</p>
                  </div>
                  <input
                    type="file"
                    className="hidden"
                    accept=".txt"
                    onChange={handleFileUpload}
                    disabled={uploading}
                  />
                </label>
              </div>
            </div>

            {message && (
              <div className={`p-3 rounded-md ${
                message.includes('thành công') 
                  ? 'bg-green-100 text-green-700' 
                  : 'bg-red-100 text-red-700'
              }`}>
                {message}
              </div>
            )}

            {uploading && (
              <div className="text-center text-blue-600">
                Đang tải lên...
              </div>
            )}
          </div>
        </div>

        {/* Instructions */}
        <div className="bg-white rounded-lg shadow p-6 mt-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            Hướng dẫn sử dụng
          </h2>
          <div className="space-y-2 text-gray-600">
            <p>• File .txt chứa các TikTok IDs, mỗi dòng một ID</p>
            <p>• Có thể bao gồm dấu @ đầu mỗi dòng hoặc không</p>
            <p>• Hệ thống sẽ tự động lọc các ID trùng lặp</p>
            <p>• Tool Android sẽ tự động lấy IDs và thực hiện follow</p>
            <p>• Theo dõi tiến độ trên dashboard này</p>
          </div>
        </div>
      </div>
    </div>
  );
}
