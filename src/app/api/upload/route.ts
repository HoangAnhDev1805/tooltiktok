import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const batchName = formData.get('batchName') as string;
    const maxFetchCountStr = formData.get('maxFetchCount') as string;
    const maxFetchCount = parseInt(maxFetchCountStr) || 1;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'Không tìm thấy file' },
        { status: 400 }
      );
    }

    if (!file.name.endsWith('.txt')) {
      return NextResponse.json(
        { success: false, error: 'Chỉ chấp nhận file .txt' },
        { status: 400 }
      );
    }

    // Read file content
    const text = await file.text();
    const lines = text.split('\n').filter(line => line.trim());
    
    if (lines.length === 0) {
      return NextResponse.json(
        { success: false, error: 'File trống hoặc không có ID hợp lệ' },
        { status: 400 }
      );
    }

    // Extract TikTok IDs (remove @ symbol if present)
    const allIds = lines
      .map(line => line.trim().replace('@', ''))
      .filter(line => line.length > 0);

    // Lọc ID trùng trong file
    const uniqueIdsInFile: string[] = [];
    const duplicatesInFile: string[] = [];
    const seenInFile = new Set<string>();
    
    for (const id of allIds) {
      if (seenInFile.has(id)) {
        if (!duplicatesInFile.includes(id)) {
          duplicatesInFile.push(id);
        }
      } else {
        seenInFile.add(id);
        uniqueIdsInFile.push(id);
      }
    }

    if (uniqueIdsInFile.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Không tìm thấy TikTok ID hợp lệ' },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const idsCollection = db.collection('tiktok_ids');
    const batchesCollection = db.collection('batches');

    // Kiểm tra ID đã tồn tại trong database
    const existingIds = await idsCollection
      .find({ id: { $in: uniqueIdsInFile } })
      .project({ id: 1 })
      .toArray();
    
    const existingIdSet = new Set(existingIds.map(doc => doc.id));
    const duplicatesInDb: string[] = [];
    const newIds: string[] = [];

    for (const id of uniqueIdsInFile) {
      if (existingIdSet.has(id)) {
        duplicatesInDb.push(id);
      } else {
        newIds.push(id);
      }
    }

    // Nếu không có ID mới nào
    if (newIds.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          uploaded: 0,
          duplicatesInFile: duplicatesInFile.length,
          duplicatesInDb: duplicatesInDb.length,
          duplicatesList: {
            inFile: duplicatesInFile.slice(0, 20),
            inDb: duplicatesInDb.slice(0, 20)
          },
          message: `Không có ID mới. Tất cả ${uniqueIdsInFile.length} ID đã tồn tại trong database.`
        }
      });
    }

    // Create batch
    const batchObjectId = new ObjectId();
    const batchId = batchObjectId.toString();
    const batch = {
      _id: batchObjectId,
      name: batchName || `Batch ${new Date().toLocaleString('vi-VN')}`,
      totalIds: newIds.length,
      completedIds: 0,
      status: 'pending',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await batchesCollection.insertOne(batch);

    // Insert TikTok IDs mới
    const documents = newIds.map(id => ({
      id: id,
      tiktokId: id,
      status: 'pending',
      batchId: batchId,
      retryCount: 0,
      maxFetchCount: maxFetchCount,
      fetchedBy: [],
      fetchCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    await idsCollection.insertMany(documents);

    return NextResponse.json({
      success: true,
      data: {
        batchId,
        batchName: batch.name,
        uploaded: newIds.length,
        duplicatesInFile: duplicatesInFile.length,
        duplicatesInDb: duplicatesInDb.length,
        duplicatesList: {
          inFile: duplicatesInFile.slice(0, 20),
          inDb: duplicatesInDb.slice(0, 20)
        },
        message: `Đã tải lên ${newIds.length} ID mới. Bỏ qua ${duplicatesInFile.length} ID trùng trong file, ${duplicatesInDb.length} ID đã tồn tại.`
      }
    });

  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi server nội bộ' },
      { status: 500 }
    );
  }
}
