export interface TikTokId {
  _id: string;
  id: string;
  status: 'pending' | 'assigned' | 'completed' | 'failed' | 'processing' | 'skipped';
  assignedDevice?: string;
  assignedTo?: string;
  assignedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  batchId: string;
  retryCount?: number;
  error?: string;
  maxFetchCount: number;
  fetchedBy: string[];
  fetchCount: number;
}

export interface Device {
  _id: string;
  deviceId: string;
  deviceName: string;
  status: 'online' | 'offline' | 'busy';
  lastSeen: Date;
  totalFollowed: number;
  currentBatchId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Batch {
  _id: string;
  name: string;
  totalIds: number;
  completedIds: number;
  status: 'pending' | 'processing' | 'completed';
  createdAt: Date;
  updatedAt: Date;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface AuthToken {
  token: string;
  device: Device;
}

export interface FollowStats {
  totalIds: number;
  completedIds: number;
  failedIds: number;
  pendingIds: number;
  activeDevices: number;
}
