const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');
const {
  dbPath,
  attachmentsDir,
  getHotelBusinessDate,
  initDatabase,
  saveDatabase,
  runQuery,
  getOne,
  getAll,
  checkRoomOverlap,
  lockAndGetDocNumber,
  getCurrentShiftSummary,
  getShiftReportHistory,
  recordDrawerHandover,
  upsertCustomer,
  recordLedgerEntry,
  recordAuditEvent,
  enqueueSyncEvent,
  isModuleEnabled,
  getProfitAndLossSummary
} = require('./database/db');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1200,
    minHeight: 700,
    title: 'Wn-stay-App V1.0 (Enterprise Core Edition)',
    icon: path.join(__dirname, 'Wn-icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.maximize();
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}
const crypto = require('crypto');
const os = require('os');
const { execSync } = require('child_process');

app.whenReady().then(async () => {
  await initDatabase();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  saveDatabase();
  if (process.platform !== 'darwin') app.quit();
});

// ================= IPC HANDLERS =================

ipcMain.handle('app:get-system-info', () => {
  const settingsRows = getAll('SELECT key, value FROM settings');
  const settings = {};
  settingsRows.forEach(r => { settings[r.key] = r.value; });
  const modules = getAll('SELECT * FROM app_licenses ORDER BY module_code ASC');
  return { dbPath, attachmentsDir, settings, modules };
});

ipcMain.handle('app:get-style-files', () => {
  const rendererDir = path.join(__dirname, 'renderer');
  const files = fs.readdirSync(rendererDir).filter(f => /^style.*\.css$/i.test(f)).sort();

  const defaultLabels = {
    'style.css': '1. มาตรฐาน (Default)',
    'style002.css': '2. Apple MacBook',
    'style003.css': '3. ผลึกแก้วโค้งมน 3D'
  };

  return files.map((fileName, idx) => {
    let label = defaultLabels[fileName] || `${idx + 1}. ${fileName.replace(/\.css$/i, '')}`;
    try {
      const firstLine = fs.readFileSync(path.join(rendererDir, fileName), 'utf8').split(/\r?\n/)[0] || '';
      const match = firstLine.match(/Theme Name:\s*(.+?)\s*\*\//i);
      if (match && match[1]) label = match[1].trim();
    } catch (e) {}
    return { fileName, label };
  });
});

ipcMain.handle('settings:update', (event, updates) => {
  for (const [key, value] of Object.entries(updates)) {
    runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, String(value)]);
  }
  return { success: true };
});

ipcMain.handle('auth:login', (event, { username, password }) => {
  const user = getOne(
    'SELECT id, branch_id, username, full_name, role, is_active FROM users WHERE username = ? AND password = ?',
    [username, password]
  );

  if (!user) return { success: false, message: 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง' };
  if (user.is_active !== 1) return { success: false, message: 'บัญชีผู้ใช้งานนี้ถูกระงับการใช้งาน' };

  const now = new Date();
  const curMins = now.getHours() * 60 + now.getMinutes();
  const shiftCode = (curMins >= 450 && curMins < 1020) ? 'DAY' : 'NIGHT';
  const hotelBusinessDate = getHotelBusinessDate(now);

  runQuery(
    `UPDATE shifts
     SET status = 'CLOSED', closed_at = datetime('now', 'localtime')
     WHERE status = 'OPEN' AND COALESCE(business_date, date(opened_at, '-6 hours')) < ?`,
    [hotelBusinessDate]
  );

  let activeShift = getOne(
    "SELECT *, id as local_id FROM shifts WHERE branch_id = ? AND business_date = ? AND shift_code = ? AND status = 'OPEN' ORDER BY id DESC LIMIT 1",
    [user.branch_id || 'BR01', hotelBusinessDate, shiftCode]
  );

  let handoverRequired = null;

  if (!activeShift) {
    const floatRow = getOne("SELECT value FROM settings WHERE key = 'default_opening_cash'");
    const defaultFloat = floatRow ? Number(floatRow.value || 1000) : 1000;

    runQuery(
      `INSERT INTO shifts (branch_id, shift_code, business_date, staff_id, active_holder_id, active_holder_name, opening_cash)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [user.branch_id || 'BR01', shiftCode, hotelBusinessDate, user.id, user.id, user.full_name, defaultFloat]
    );
    activeShift = getOne(
      "SELECT *, id as local_id FROM shifts WHERE branch_id = ? AND status = 'OPEN' ORDER BY id DESC LIMIT 1",
      [user.branch_id || 'BR01']
    );
  } else {
    const prevHolderId = activeShift.active_holder_id || activeShift.staff_id;
    if (prevHolderId !== user.id) {
      const shiftSum = getCurrentShiftSummary(activeShift.id);
      handoverRequired = {
        shiftId: activeShift.id,
        localId: activeShift.local_id || activeShift.id,
        shiftCode: activeShift.shift_code,
        fromStaffName: activeShift.active_holder_name || (shiftSum.shift ? shiftSum.shift.staff_name : 'ผู้ถือลิ้นชักก่อนหน้า'),
        expectedDrawerCash: shiftSum.expectedDrawerCash
      };
    }
  }

  return { success: true, user, activeShift, handoverRequired };
});

ipcMain.handle('shifts:drawer-handover', (event, payload) => {
  return recordDrawerHandover(payload);
});

ipcMain.handle('rooms:get-all', () => {
  return getAll(`
    SELECT r.*,
      b.id as active_bill_id,
      b.group_id as active_group_id,
      b.doc_number as active_doc_number,
      b.doc_type as active_doc_type,
      b.stay_mode as active_stay_mode,
      b.customer_name as active_customer_name,
      b.customer_phone as active_customer_phone,
      b.check_in_date as active_check_in,
      b.check_out_date as active_check_out,
      b.expected_checkout_at as active_expected_checkout_at,
      b.grand_total as active_grand_total,
      b.paid_amount as active_paid_amount,
      COALESCE(b.key_deposit_amount, 0) as active_key_deposit,
      nb.id as next_booking_id,
      nb.customer_name as next_booking_customer,
      nb.check_in_date as next_booking_checkin
    FROM rooms r
    LEFT JOIN bookings_bills b ON b.id = (
      SELECT id FROM bookings_bills
      WHERE room_id = r.id AND status = 'ACTIVE'
      ORDER BY CASE WHEN doc_type = 'RECEIPT' THEN 0 ELSE 1 END ASC, id DESC
      LIMIT 1
    )
    LEFT JOIN bookings_bills nb ON nb.id = (
      SELECT id FROM bookings_bills
      WHERE room_id = r.id AND status = 'ACTIVE' AND doc_type = 'BOOKING' AND id != COALESCE(b.id, 0)
      ORDER BY check_in_date ASC, id ASC
      LIMIT 1
    )
    ORDER BY r.id ASC
  `);
});

ipcMain.handle('bookings:get-upcoming', () => {
  return getAll(`
    SELECT b.*, r.room_code, r.zone
    FROM bookings_bills b
    JOIN rooms r ON b.room_id = r.id
    WHERE b.status = 'ACTIVE' AND b.doc_type = 'BOOKING'
    ORDER BY b.check_in_date ASC, b.id ASC
  `);
});

ipcMain.handle('rooms:save', (event, room) => {
  if (room.id) {
    runQuery(
      'UPDATE rooms SET room_code = ?, zone = ?, room_type = ?, price_per_night = ?, price_weekend = ?, price_short_time = ?, status = ? WHERE id = ?',
      [
        room.room_code, room.zone, room.room_type,
        room.price_per_night, room.price_weekend || room.price_per_night,
        room.price_short_time || 250, room.status || 'AVAILABLE', room.id
      ]
    );
  } else {
    runQuery(
      'INSERT INTO rooms (room_code, zone, room_type, price_per_night, price_weekend, price_short_time, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        room.room_code, room.zone, room.room_type,
        room.price_per_night, room.price_weekend || room.price_per_night,
        room.price_short_time || 250, 'AVAILABLE'
      ]
    );
  }
  return { success: true };
});

ipcMain.handle('rooms:delete', (event, roomId) => {
  const activeBill = getOne("SELECT id FROM bookings_bills WHERE room_id = ? AND status = 'ACTIVE'", [roomId]);
  if (activeBill) {
    return { success: false, message: 'ไม่สามารถลบห้องนี้ได้ เนื่องจากมีลูกค้าเข้าพักหรือจองค้างอยู่' };
  }
  runQuery('DELETE FROM rooms WHERE id = ?', [roomId]);
  return { success: true };
});

ipcMain.handle('rooms:update-status', (event, { roomId, status }) => {
  let finalStatus = status;

  if (status === 'AVAILABLE') {
    runQuery(
      `UPDATE bookings_bills
       SET status = 'CHECKED_OUT',
           actual_checkout_at = COALESCE(actual_checkout_at, datetime('now', 'localtime'))
       WHERE room_id = ? AND status = 'ACTIVE' AND doc_type = 'RECEIPT'`,
      [roomId]
    );

    const pendingBooking = getOne(
      `SELECT id FROM bookings_bills WHERE room_id = ? AND status = 'ACTIVE' AND doc_type = 'BOOKING' LIMIT 1`,
      [roomId]
    );
    if (pendingBooking) {
      finalStatus = 'RESERVED';
    }
  } else if (status === 'CLEANING') {
    runQuery(
      `UPDATE bookings_bills
       SET status = 'CHECKED_OUT',
           actual_checkout_at = COALESCE(actual_checkout_at, datetime('now', 'localtime'))
       WHERE room_id = ? AND status = 'ACTIVE' AND doc_type = 'RECEIPT'`,
      [roomId]
    );
  }

  runQuery('UPDATE rooms SET status = ? WHERE id = ?', [finalStatus, roomId]);
  enqueueSyncEvent('ROOM', roomId, { room_id: roomId, status: finalStatus });
  saveDatabase();
  return { success: true, status: finalStatus };
});

ipcMain.handle('addons:get-all', () => {
  return getAll('SELECT * FROM addons WHERE is_active = 1 ORDER BY id ASC');
});

ipcMain.handle('addons:save', (event, addon) => {
  const unitVal = (addon.unit || 'ชุด').trim();
  if (addon.id) {
    runQuery(
      'UPDATE addons SET name = ?, price = ?, unit = ?, account_code = ? WHERE id = ?',
      [addon.name, addon.price, unitVal, addon.account_code || '4103', addon.id]
    );
  } else {
    runQuery(
      'INSERT INTO addons (name, price, unit, account_code, is_active) VALUES (?, ?, ?, ?, 1)',
      [addon.name, addon.price, unitVal, addon.account_code || '4103']
    );
  }
  return { success: true };
});


ipcMain.handle('addons:delete', (event, addonId) => {
  runQuery('UPDATE addons SET is_active = 0 WHERE id = ?', [addonId]);
  return { success: true };
});

ipcMain.handle('users:get-all', () => {
  return getAll('SELECT id, branch_id, username, full_name, role, is_active, created_at FROM users ORDER BY id ASC');
});

ipcMain.handle('users:save', (event, data) => {
  const actorRole = String(data.actorRole || '').trim().toUpperCase();
  const targetRole = String(data.role || 'STAFF').trim().toUpperCase();

  if (actorRole === 'MANAGER') {
    if (targetRole !== 'STAFF') {
      return { success: false, message: 'ผู้จัดการ (MANAGER) สามารถสร้างหรือแก้ไขได้เฉพาะบัญชีระดับพนักงาน (STAFF) เท่านั้น' };
    }
    if (data.id) {
      const existingUser = getOne('SELECT id, role FROM users WHERE id = ?', [data.id]);
      if (existingUser && String(existingUser.role || '').trim().toUpperCase() !== 'STAFF') {
        return { success: false, message: 'ผู้จัดการ (MANAGER) ไม่สามารถแก้ไขหรือเปลี่ยนสถานะบัญชีระดับ MANAGER, CEO หรือ SYSADMIN ได้' };
      }
    }
  }

  const isActive = data.is_active !== undefined ? Number(data.is_active) : 1;
  if (data.id) {
    if (data.password) {
      runQuery(
        'UPDATE users SET username = ?, password = ?, full_name = ?, role = ?, is_active = ? WHERE id = ?',
        [data.username, data.password, data.full_name, targetRole, isActive, data.id]
      );
    } else {
      runQuery(
        'UPDATE users SET username = ?, full_name = ?, role = ?, is_active = ? WHERE id = ?',
        [data.username, data.full_name, targetRole, isActive, data.id]
      );
    }
  } else {
    runQuery(
      'INSERT INTO users (username, password, full_name, role, is_active) VALUES (?, ?, ?, ?, ?)',
      [data.username, data.password || '1234', data.full_name, targetRole, isActive]
    );
  }
  return { success: true };
});

ipcMain.handle('slip:select-and-copy', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'เลือกรูปภาพสลิปโอนเงินหรือหลักฐานการชำระเงิน',
    filters: [{ name: 'รูปภาพ (JPG, PNG)', extensions: ['jpg', 'jpeg', 'png', 'webp'] }],
    properties: ['openFile']
  });

  if (result.canceled || result.filePaths.length === 0) return { canceled: true };

  const sourcePath = result.filePaths[0];
  const ext = path.extname(sourcePath);
  const newFileName = `slip_${Date.now()}${ext}`;
  const destPath = path.join(attachmentsDir, newFileName);

  fs.copyFileSync(sourcePath, destPath);
  return { canceled: false, fileName: newFileName, fullPath: destPath };
});

ipcMain.handle('bills:create-multi', (event, data) => {
  const roomsList = data.rooms || [];
  if (roomsList.length === 0) {
    return { success: false, message: 'กรุณาเลือกห้องพักอย่างน้อย 1 ห้อง' };
  }

  const stayMode = data.stay_mode || 'OVERNIGHT';
  const forceOverride = Boolean(data.force_override);

  for (const rm of roomsList) {
    const overlap = checkRoomOverlap(rm.room_id, data.check_in_date, data.check_out_date, null, {
      stayMode,
      expectedCheckoutAt: data.expected_checkout_at,
      standardCheckinHour: 13
    });
    if (overlap) {
      if (overlap.canOverride && !forceOverride) {
        return {
          success: false,
          requireConfirm: true,
          message: `⚠️ แจ้งเตือนห้อง ${rm.room_code}: ${overlap.conflict_reason}\n\nยืนยันที่จะเปิดห้องให้ลูกค้าชั่วคราวรอบนี้ใช่หรือไม่? (บิลจองช่วงบ่ายจะยังคงอยู่ในระบบตามเดิม)`
        };
      }
      if (!overlap.canOverride) {
        return {
          success: false,
          message: `ห้อง ${rm.room_code} ถูกจอง/เข้าพักซ้อนในช่วงวันที่ดังกล่าวแล้ว (คุณ${overlap.customer_name} : ${overlap.check_in_date} ถึง ${overlap.check_out_date})`
        };
      }
    }
  }

  const groupId = 'GRP_' + Date.now();
  const insertedIds = [];
  const staffRow = getOne('SELECT full_name FROM users WHERE id = ?', [data.created_by_user_id]);
  const staffName = staffRow ? staffRow.full_name : '';

  roomsList.forEach((rm, idx) => {
    const isFirst = idx === 0;
    const roomLineTotal = Number(rm.room_rate) * Number(data.nights);
    const addonTotal = isFirst ? (Number(data.addon_total) || 0) : 0;
    const discountAmt = isFirst ? (Number(data.discount_amount) || 0) : 0;
    const lineGrandTotal = Math.max(0, roomLineTotal + addonTotal - discountAmt);
    const linePaidAmount = isFirst ? (Number(data.paid_amount) || 0) : 0;
    const lineKeyDeposit = isFirst ? (Number(data.key_deposit_amount) || 0) : 0;

    runQuery(`
      INSERT INTO bookings_bills (
        doc_type, stay_mode, group_id, customer_name, customer_phone, customer_tax_id, customer_address, nationality,
        occupation, coming_from, going_to, vehicle_plate,
        room_id, check_in_date, check_out_date, expected_checkout_at, nights, room_rate,
        addon_details, addon_total, discount_amount, grand_total,
        payment_method, paid_amount, key_deposit_amount, slip_image_path,
        shift_id, created_by_user_id, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
    `, [
      data.doc_type,
      stayMode,
      groupId,
      data.customer_name,
      data.customer_phone || '',
      data.customer_tax_id || '',
      data.customer_address || '',
      data.nationality || 'ไทย',
      data.occupation || '',
      data.coming_from || '',
      data.going_to || '',
      data.vehicle_plate || '',
      rm.room_id,
      data.check_in_date,
      data.check_out_date,
      data.expected_checkout_at || null,
      data.nights,
      rm.room_rate,
      isFirst ? (data.addon_details || '') : '',
      addonTotal,
      discountAmt,
      lineGrandTotal,
      data.payment_method,
      linePaidAmount,
      lineKeyDeposit,
      isFirst ? (data.slip_image_path || '') : '',
      data.shift_id,
      data.created_by_user_id
    ]);

    const newRoomStatus = data.doc_type === 'RECEIPT' ? 'OCCUPIED' : 'RESERVED';
    runQuery('UPDATE rooms SET status = ? WHERE id = ?', [newRoomStatus, rm.room_id]);

    const inserted = getOne('SELECT last_insert_rowid() as id');
    const newBillId = inserted.id;
    insertedIds.push(newBillId);

    if (linePaidAmount > 0 && data.payment_method !== 'UNPAID') {
      const accountCode = data.doc_type === 'BOOKING'
        ? '2101'
        : (stayMode === 'SHORT_TIME' ? '4102' : '4101');
      const category = data.doc_type === 'BOOKING'
        ? 'DEPOSIT'
        : (stayMode === 'SHORT_TIME' ? 'SHORT_TIME' : 'ROOM_PAYMENT');

      let parsedAddons = [];
      if (isFirst && data.addon_details) {
        try {
          parsedAddons = Array.isArray(data.addon_details)
            ? data.addon_details
            : JSON.parse(data.addon_details);
        } catch (e) {
          parsedAddons = [];
        }
      }

      const sumParsedAddons = parsedAddons.reduce((sum, it) => sum + (Number(it.price || 0) * Number(it.qty || 1)), 0);
      const canSplitAddons = parsedAddons.length > 0 && sumParsedAddons > 0 && linePaidAmount >= sumParsedAddons;
      const roomPaidOnly = canSplitAddons ? Math.max(0, linePaidAmount - sumParsedAddons) : linePaidAmount;

      if (roomPaidOnly > 0) {
        recordLedgerEntry({
          shift_id: data.shift_id,
          direction: 'IN',
          account_code: accountCode,
          category,
          payment_channel: data.payment_method,
          amount: roomPaidOnly,
          bill_id: newBillId,
          room_code: roomsList.map(r => r.room_code).join(', '),
          counterparty_name: data.customer_name,
          note: data.doc_type === 'BOOKING' ? 'รับมัดจำจองล่วงหน้า' : (stayMode === 'SHORT_TIME' ? 'พักชั่วคราว' : 'ค่าบริการห้องพัก'),
          staff_id: data.created_by_user_id,
          staff_name: staffName
        });
      }

      if (canSplitAddons) {
        for (const item of parsedAddons) {
          const itemAmt = Number(item.price || 0) * Number(item.qty || 1);
          if (itemAmt > 0) {
            const qtyLabel = Number(item.qty || 1) > 1 ? ` (x${item.qty})` : '';
            recordLedgerEntry({
              shift_id: data.shift_id,
              direction: 'IN',
              account_code: '4103',
              category: 'EXTRA_FEE',
              payment_channel: data.payment_method,
              amount: itemAmt,
              bill_id: newBillId,
              room_code: rm.room_code,
              counterparty_name: data.customer_name,
              note: `${item.name}${qtyLabel}`,
              staff_id: data.created_by_user_id,
              staff_name: staffName
            });
          }
        }
      }
    }

    if (lineKeyDeposit > 0) {
      recordLedgerEntry({
        shift_id: data.shift_id,
        direction: 'IN',
        account_code: '2102',
        category: 'KEY_DEPOSIT_IN',
        payment_channel: data.payment_method === 'UNPAID' ? 'CASH' : data.payment_method,
        amount: lineKeyDeposit,
        bill_id: newBillId,
        room_code: roomsList.map(r => r.room_code).join(', '),
        counterparty_name: data.customer_name,
        note: 'รับเงินประกันกุญแจตอนเข้าพัก',
        staff_id: data.created_by_user_id,
        staff_name: staffName
      });
    }

    enqueueSyncEvent('BOOKING', newBillId, {
      bill_id: newBillId,
      group_id: groupId,
      doc_type: data.doc_type,
      stay_mode: stayMode,
      customer_name: data.customer_name,
      room_id: rm.room_id,
      room_code: rm.room_code,
      check_in_date: data.check_in_date,
      check_out_date: data.check_out_date,
      grand_total: lineGrandTotal,
      paid_amount: linePaidAmount
    });
  });

  saveDatabase();
  return { success: true, billIds: insertedIds, groupId };
});

ipcMain.handle('bills:lock-and-print-group', async (event, billIds) => {
  const ids = Array.isArray(billIds) ? billIds : [billIds];
  const primaryId = ids[0];
  const docNumber = lockAndGetDocNumber(primaryId);

  for (let i = 1; i < ids.length; i++) {
    runQuery('UPDATE bookings_bills SET doc_number = ?, is_printed = 1 WHERE id = ?', [docNumber, ids[i]]);
  }

  for (const id of ids) {
    runQuery('UPDATE cashflow_ledger SET doc_number = ? WHERE bill_id = ? AND (doc_number IS NULL OR doc_number = "")', [docNumber, id]);
  }

  const placeholders = ids.map(() => '?').join(',');
  const bills = getAll(`
    SELECT b.*, r.room_code, r.zone, r.room_type, u.full_name as staff_name
    FROM bookings_bills b
    JOIN rooms r ON b.room_id = r.id
    JOIN users u ON b.created_by_user_id = u.id
    WHERE b.id IN (${placeholders})
    ORDER BY b.id ASC
  `, ids);

  return { success: true, docNumber, bills };
});

ipcMain.handle('reports:rr3-list', (event, { startDate, endDate }) => {
  return getAll(`
    SELECT b.*, r.room_code, r.zone, r.room_type, u.full_name as staff_name
    FROM bookings_bills b
    JOIN rooms r ON b.room_id = r.id
    LEFT JOIN users u ON b.created_by_user_id = u.id
    WHERE b.status != 'CANCELLED'
      AND date(b.check_in_date) BETWEEN ? AND ?
    ORDER BY b.check_in_date ASC, b.id ASC
  `, [startDate, endDate]);
});

ipcMain.handle('reports:all-documents', (event, { startDate, endDate }) => {
  const inSystem = getAll(`
    SELECT b.*, r.room_code, r.zone, r.room_type, u.full_name as staff_name
    FROM bookings_bills b
    LEFT JOIN rooms r ON b.room_id = r.id
    LEFT JOIN users u ON b.created_by_user_id = u.id
    WHERE (date(b.check_in_date) BETWEEN ? AND ?)
       OR (date(b.created_at, '-6 hours') BETWEEN ? AND ?)
    ORDER BY b.id DESC
  `, [startDate, endDate, startDate, endDate]);

  const customDocs = getAll(`
    SELECT * FROM custom_documents
    WHERE date(doc_date) BETWEEN ? AND ?
    ORDER BY id DESC
  `, [startDate, endDate]);

  return { inSystem, customDocs };
});

ipcMain.handle('bills:checkin', (event, { billId, roomId, paidAmount, paymentMethod }) => {
  const oldBill = getOne(`
    SELECT b.*, r.room_code, u.full_name as staff_name
    FROM bookings_bills b
    JOIN rooms r ON b.room_id = r.id
    LEFT JOIN users u ON b.created_by_user_id = u.id
    WHERE b.id = ?
  `, [billId]);

  const prevPaid = oldBill ? Number(oldBill.paid_amount || 0) : 0;
  const newPaid = Number(paidAmount || 0);
  const additionalPaid = Math.max(0, newPaid - prevPaid);

  runQuery(
    "UPDATE bookings_bills SET doc_type = 'RECEIPT', paid_amount = ?, payment_method = ? WHERE id = ?",
    [newPaid, paymentMethod, billId]
  );
  runQuery("UPDATE rooms SET status = 'OCCUPIED' WHERE id = ?", [roomId]);

  if (additionalPaid > 0 && paymentMethod !== 'UNPAID') {
    const accountCode = (oldBill && oldBill.stay_mode === 'SHORT_TIME') ? '4102' : '4101';
    recordLedgerEntry({
      shift_id: oldBill ? oldBill.shift_id : null,
      direction: 'IN',
      account_code: accountCode,
      category: 'ROOM_PAYMENT',
      payment_channel: paymentMethod,
      amount: additionalPaid,
      bill_id: billId,
      doc_number: oldBill ? oldBill.doc_number : null,
      room_code: oldBill ? oldBill.room_code : null,
      counterparty_name: oldBill ? oldBill.customer_name : '',
      note: 'รับชำระค่าห้องวันเช็กอิน',
      staff_id: oldBill ? oldBill.created_by_user_id : null,
      staff_name: oldBill ? oldBill.staff_name : ''
    });
  }
  return { success: true };
});

ipcMain.handle('bills:cancel-booking', (event, { billId, roomId, reason, staffId, staffName }) => {
  const bill = getOne('SELECT * FROM bookings_bills WHERE id = ?', [billId]);
  if (!bill) return { success: false, message: 'ไม่พบบิลจองนี้ในระบบ' };

  runQuery("UPDATE bookings_bills SET status = 'CANCELLED' WHERE id = ?", [billId]);

  const otherActive = getOne(
    "SELECT id, doc_type FROM bookings_bills WHERE room_id = ? AND status = 'ACTIVE' ORDER BY id DESC LIMIT 1",
    [roomId]
  );
  const nextRoomStatus = otherActive
    ? (otherActive.doc_type === 'RECEIPT' ? 'OCCUPIED' : 'RESERVED')
    : 'AVAILABLE';

  runQuery('UPDATE rooms SET status = ? WHERE id = ?', [nextRoomStatus, roomId]);

  recordAuditEvent({
    event_type: 'BOOKING_CANCELLED',
    target_table: 'bookings_bills',
    target_id: billId,
    reason: reason || `ยกเลิกการจองห้อง (คุณ${bill.customer_name || '-'})`,
    payload: { bill_id: billId, room_id: roomId, customer_name: bill.customer_name },
    staff_id: staffId || null,
    staff_name: staffName || ''
  });

  saveDatabase();
  return { success: true, status: nextRoomStatus };
});

ipcMain.handle('bills:pay-remaining', (event, { billId, roomId, amount, paymentMethod, shiftId, staffId, staffName }) => {
  const bill = getOne(`
    SELECT b.*, r.room_code
    FROM bookings_bills b
    JOIN rooms r ON b.room_id = r.id
    WHERE b.id = ?
  `, [billId]);
  if (!bill) return { success: false, message: 'ไม่พบบิลเข้าพัก' };

  const payAmt = Number(amount || 0);
  if (payAmt <= 0) return { success: false, message: 'กรุณาระบุจำนวนเงินที่รับชำระ' };

  const newPaid = Number(bill.paid_amount || 0) + payAmt;
  const payMethod = paymentMethod || 'CASH';

  runQuery(
    'UPDATE bookings_bills SET paid_amount = ?, payment_method = ? WHERE id = ?',
    [newPaid, payMethod, billId]
  );

  const accountCode = bill.doc_type === 'BOOKING'
    ? '2101'
    : (bill.stay_mode === 'SHORT_TIME' ? '4102' : '4101');

  recordLedgerEntry({
    shift_id: shiftId || bill.shift_id,
    direction: 'IN',
    account_code: accountCode,
    category: bill.doc_type === 'BOOKING' ? 'DEPOSIT' : 'ROOM_PAYMENT',
    payment_channel: payMethod,
    amount: payAmt,
    bill_id: billId,
    doc_number: bill.doc_number,
    room_code: bill.room_code,
    counterparty_name: bill.customer_name,
    note: `รับชำระยอดค้าง (ห้อง ${bill.room_code})`,
    staff_id: staffId || null,
    staff_name: staffName || ''
  });

  saveDatabase();
  return { success: true, paid_amount: newPaid };
});

ipcMain.handle('bills:checkout', (event, { billId, roomId }) => {
  runQuery("UPDATE bookings_bills SET status = 'CHECKED_OUT' WHERE id = ?", [billId]);
  runQuery("UPDATE rooms SET status = 'CLEANING' WHERE id = ?", [roomId]);
  enqueueSyncEvent('ROOM', roomId, { room_id: roomId, status: 'CLEANING', bill_id: billId });
  saveDatabase();
  return { success: true };
});

ipcMain.handle('bills:lock-and-print', async (event, billId) => {
  const docNumber = lockAndGetDocNumber(billId);
  runQuery('UPDATE cashflow_ledger SET doc_number = ? WHERE bill_id = ? AND (doc_number IS NULL OR doc_number = "")', [docNumber, billId]);

  const bill = getOne(`
    SELECT b.*, r.room_code, r.zone, r.room_type, u.full_name as staff_name
    FROM bookings_bills b
    JOIN rooms r ON b.room_id = r.id
    JOIN users u ON b.created_by_user_id = u.id
    WHERE b.id = ?
  `, [billId]);

  return { success: true, docNumber, bill };
});

ipcMain.handle('shifts:get-current-summary', (event, shiftId) => {
  const summary = getCurrentShiftSummary(shiftId);
  const bills = getAll(`
    SELECT b.*, r.room_code 
    FROM bookings_bills b 
    JOIN rooms r ON b.room_id = r.id 
    WHERE b.shift_id = ? 
    ORDER BY b.id DESC
  `, [shiftId]);
  return { ...summary, bills };
});

ipcMain.handle('shifts:get-report-history', (event, payload) => {
  return getShiftReportHistory(payload);
});

ipcMain.handle('reports:ceo-summary', (event, { startDate, endDate }) => {
  const summary = getOne(`
    SELECT 
      COALESCE(SUM(CASE WHEN payment_method = 'CASH' AND status != 'CANCELLED' THEN paid_amount ELSE 0 END), 0) AS total_cash,
      COALESCE(SUM(CASE WHEN payment_method = 'TRANSFER' AND status != 'CANCELLED' THEN paid_amount ELSE 0 END), 0) AS total_transfer,
      COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN paid_amount ELSE 0 END), 0) AS total_revenue,
      COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN COALESCE(discount_amount, 0) ELSE 0 END), 0) AS total_discount,
      COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN COALESCE(nights, 1) ELSE 0 END), 0) AS sold_room_nights,
      COUNT(CASE WHEN status != 'CANCELLED' THEN 1 END) AS total_bills,
      COUNT(CASE WHEN status = 'CANCELLED' THEN 1 END) AS cancelled_count
    FROM bookings_bills
    WHERE date(created_at, '-6 hours') BETWEEN ? AND ?
  `, [startDate, endDate]);

  const totalRoomsRow = getOne('SELECT COUNT(*) as cnt FROM rooms');
  const totalRooms = Number(totalRoomsRow ? totalRoomsRow.cnt : 0);
  const d1 = new Date(`${startDate}T00:00:00`);
  const d2 = new Date(`${endDate}T00:00:00`);
  const daysSpan = Math.max(1, Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1);
  const maxCapacityNights = totalRooms * daysSpan;
  const soldNights = Number(summary.sold_room_nights || 0);
  const occupancyRate = maxCapacityNights > 0 ? Math.min(100, (soldNights / maxCapacityNights) * 100) : 0;
  const adr = soldNights > 0 ? (Number(summary.total_revenue || 0) / soldNights) : 0;

  const byRoom = getAll(`
    SELECT r.room_code, r.zone,
      COUNT(b.id) as stay_count,
      SUM(CASE WHEN b.stay_mode = 'SHORT_TIME' THEN 1 ELSE 0 END) as short_count,
      SUM(CASE WHEN b.stay_mode != 'SHORT_TIME' OR b.stay_mode IS NULL THEN 1 ELSE 0 END) as overnight_count,
      COALESCE(SUM(b.paid_amount), 0) as room_revenue
    FROM rooms r
    LEFT JOIN bookings_bills b ON b.room_id = r.id AND b.status != 'CANCELLED' AND date(b.created_at, '-6 hours') BETWEEN ? AND ?
    GROUP BY r.id
    ORDER BY room_revenue DESC
  `, [startDate, endDate]);

  const discountAndCancelled = getAll(`
    SELECT b.id, b.doc_number, b.doc_type, b.customer_name, b.discount_amount, b.grand_total, b.paid_amount, b.status, b.created_at,
           r.room_code, u.full_name as staff_name
    FROM bookings_bills b
    LEFT JOIN rooms r ON b.room_id = r.id
    LEFT JOIN users u ON b.created_by_user_id = u.id
    WHERE date(b.created_at, '-6 hours') BETWEEN ? AND ?
      AND (COALESCE(b.discount_amount, 0) > 0 OR b.status = 'CANCELLED')
    ORDER BY b.id DESC
  `, [startDate, endDate]);

  const unpaidList = getAll(`
    SELECT b.id, b.doc_number, b.doc_type, b.customer_name, b.customer_phone, b.check_in_date, b.check_out_date,
           b.grand_total, b.paid_amount, (b.grand_total - b.paid_amount) as balance_due,
           r.room_code, u.full_name as staff_name
    FROM bookings_bills b
    LEFT JOIN rooms r ON b.room_id = r.id
    LEFT JOIN users u ON b.created_by_user_id = u.id
    WHERE b.status = 'ACTIVE' AND (b.grand_total - b.paid_amount) > 0
    ORDER BY b.check_in_date ASC, b.id ASC
  `);

  const totalUnpaidSum = unpaidList.reduce((sum, item) => sum + Number(item.balance_due || 0), 0);

  return {
    summary: {
      ...summary,
      total_rooms: totalRooms,
      days_span: daysSpan,
      occupancy_rate: occupancyRate,
      adr,
      total_unpaid_sum: totalUnpaidSum
    },
    byRoom,
    discountAndCancelled,
    unpaidList
  };
});

ipcMain.handle('reports:ceo-analytics', (event, { mode = 'MONTHLY', year, month, day, compareYears = 3 }) => {
  const targetYear = Number(year || new Date().getFullYear());
  const targetMonth = Number(month || (new Date().getMonth() + 1));
  const targetDay = day || getHotelBusinessDate();

  const rooms = getAll('SELECT id, room_code, zone FROM rooms ORDER BY id ASC');
  let stackedSeries = [];
  let topRoomObj = null;

  if (mode === 'DAY') {
    const rows = getAll(`
      SELECT CAST(strftime('%H', b.created_at) AS INTEGER) AS hr,
             COALESCE(SUM(b.paid_amount), 0) AS amount
      FROM bookings_bills b
      WHERE b.status != 'CANCELLED'
        AND date(b.created_at, '-6 hours') = ?
      GROUP BY hr
    `, [targetDay]);

    for (let h = 0; h < 24; h++) {
      const found = rows.find(x => Number(x.hr) === h);
      const amt = found ? Number(found.amount || 0) : 0;
      stackedSeries.push({ label: `${String(h).padStart(2, '0')}:00`, byRoom: {}, total: amt });
    }

    topRoomObj = getOne(`
      SELECT r.room_code, r.zone, COALESCE(SUM(b.paid_amount), 0) AS revenue
      FROM bookings_bills b
      JOIN rooms r ON b.room_id = r.id
      WHERE b.status != 'CANCELLED' AND date(b.created_at, '-6 hours') = ?
      GROUP BY r.id
      ORDER BY revenue DESC LIMIT 1
    `, [targetDay]);
  } else if (mode === 'MONTHLY') {
    const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
    const ymStr = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
    const rows = getAll(`
      SELECT CAST(strftime('%d', date(b.created_at, '-6 hours')) AS INTEGER) AS bucket,
             r.room_code,
             COALESCE(SUM(b.paid_amount), 0) AS amount
      FROM bookings_bills b
      JOIN rooms r ON b.room_id = r.id
      WHERE b.status != 'CANCELLED'
        AND strftime('%Y-%m', date(b.created_at, '-6 hours')) = ?
      GROUP BY bucket, r.room_code
    `, [ymStr]);

    for (let d = 1; d <= daysInMonth; d++) {
      const byRoom = {};
      let total = 0;
      rows.filter(x => Number(x.bucket) === d).forEach(x => {
        const amt = Number(x.amount || 0);
        if (amt > 0) {
          byRoom[x.room_code] = (byRoom[x.room_code] || 0) + amt;
          total += amt;
        }
      });
      stackedSeries.push({ label: String(d), byRoom, total });
    }

    topRoomObj = getOne(`
      SELECT r.room_code, r.zone, COALESCE(SUM(b.paid_amount), 0) AS revenue
      FROM bookings_bills b
      JOIN rooms r ON b.room_id = r.id
      WHERE b.status != 'CANCELLED' AND strftime('%Y-%m', date(b.created_at, '-6 hours')) = ?
      GROUP BY r.id
      ORDER BY revenue DESC LIMIT 1
    `, [ymStr]);
  } else if (mode === 'YEARLY') {
    const monthNames = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const rows = getAll(`
      SELECT CAST(strftime('%m', date(b.created_at, '-6 hours')) AS INTEGER) AS bucket,
             r.room_code,
             COALESCE(SUM(b.paid_amount), 0) AS amount
      FROM bookings_bills b
      JOIN rooms r ON b.room_id = r.id
      WHERE b.status != 'CANCELLED'
        AND strftime('%Y', date(b.created_at, '-6 hours')) = ?
      GROUP BY bucket, r.room_code
    `, [String(targetYear)]);

    for (let m = 1; m <= 12; m++) {
      const byRoom = {};
      let total = 0;
      rows.filter(x => Number(x.bucket) === m).forEach(x => {
        const amt = Number(x.amount || 0);
        if (amt > 0) {
          byRoom[x.room_code] = (byRoom[x.room_code] || 0) + amt;
          total += amt;
        }
      });
      stackedSeries.push({ label: monthNames[m - 1], byRoom, total });
    }

    topRoomObj = getOne(`
      SELECT r.room_code, r.zone, COALESCE(SUM(b.paid_amount), 0) AS revenue
      FROM bookings_bills b
      JOIN rooms r ON b.room_id = r.id
      WHERE b.status != 'CANCELLED' AND strftime('%Y', date(b.created_at, '-6 hours')) = ?
      GROUP BY r.id
      ORDER BY revenue DESC LIMIT 1
    `, [String(targetYear)]);
  }

  const yearsCount = Math.min(5, Math.max(2, Number(compareYears || 3)));
  const yearsList = [];
  for (let i = yearsCount - 1; i >= 0; i--) {
    yearsList.push(targetYear - i);
  }
  const yearlyCompare = yearsList.map(y => {
    const rows = getAll(`
      SELECT CAST(strftime('%m', date(created_at, '-6 hours')) AS INTEGER) AS m,
             COALESCE(SUM(paid_amount), 0) AS total
      FROM bookings_bills
      WHERE status != 'CANCELLED'
        AND strftime('%Y', date(created_at, '-6 hours')) = ?
      GROUP BY m
    `, [String(y)]);
    const months = Array(12).fill(0);
    rows.forEach(r => {
      if (r.m >= 1 && r.m <= 12) months[r.m - 1] = Number(r.total || 0);
    });
    const yearTotal = months.reduce((s, v) => s + v, 0);
    return { year: y, yearBE: y + 543, months, yearTotal };
  });

  let dateFilterSql = `strftime('%Y', date(occurred_at, '-6 hours')) = ?`;
  let dateFilterParam = String(targetYear);
  if (mode === 'DAY') {
    dateFilterSql = `date(occurred_at, '-6 hours') = ?`;
    dateFilterParam = targetDay;
  } else if (mode === 'MONTHLY') {
    dateFilterSql = `strftime('%Y-%m', date(occurred_at, '-6 hours')) = ?`;
    dateFilterParam = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
  }

  const addonRows = getAll(`
    SELECT COALESCE(NULLIF(TRIM(note), ''), 'บริการเสริมอื่นๆ') AS item_name,
           COUNT(*) AS tx_count,
           COALESCE(SUM(amount), 0) AS total_amount
    FROM cashflow_ledger
    WHERE ledger_status != 'VOIDED'
      AND direction = 'IN'
      AND (account_code = '4103' OR category IN ('EXTRA_FEE', 'EXTEND_TIME'))
      AND ${dateFilterSql}
    GROUP BY item_name
    ORDER BY total_amount DESC
  `, [dateFilterParam]);

  return { rooms, stackedSeries, yearlyCompare, addonRows, topRoom: topRoomObj };
});

ipcMain.handle('shifts:close', (event, { shiftId, closingCashActual }) => {
  const { shift, expectedDrawerCash } = getCurrentShiftSummary(shiftId);
  const expected = Number(expectedDrawerCash || 0);
  const actual = Number(closingCashActual || 0);
  const diff = actual - expected;

  runQuery(
    `UPDATE shifts
     SET status = 'CLOSED',
         closed_at = datetime('now', 'localtime'),
         closing_cash_expected = ?,
         closing_cash_actual = ?,
         cash_diff = ?
     WHERE id = ?`,
    [expected, actual, diff, shiftId]
  );

  recordAuditEvent({
    event_type: 'SHIFT_CLOSED',
    target_table: 'shifts',
    target_id: shiftId,
    reason: 'ปิดรอบปฏิบัติงานและเคลียร์เงินส่งมอบ',
    payload: { shift_id: shiftId, expected, actual, diff },
    staff_id: shift ? shift.staff_id : null,
    staff_name: shift ? shift.staff_name : ''
  });

  return { success: true, expected, actual, diff };
});

ipcMain.handle('bills:extend-stay', (event, { billId, mode, extraHours, extraNights, extraCharge, paymentMethod, shiftId, staffId, staffName }) => {
  const bill = getOne(`
    SELECT b.*, r.room_code
    FROM bookings_bills b
    JOIN rooms r ON b.room_id = r.id
    WHERE b.id = ?
  `, [billId]);
  if (!bill) return { success: false, message: 'ไม่พบบิลเข้าพัก' };

  const charge = Number(extraCharge || 0);
  let newCheckoutDate = bill.check_out_date;
  let newExpectedAt = bill.expected_checkout_at;
  let newNights = Number(bill.nights || 1);
  let noteText = '';

  if (mode === 'HOURS') {
    const hrs = Number(extraHours || 1);
    const baseTime = bill.expected_checkout_at ? new Date(bill.expected_checkout_at) : new Date();
    baseTime.setHours(baseTime.getHours() + hrs);
    const pad = (n) => String(n).padStart(2, '0');
    newExpectedAt = `${baseTime.getFullYear()}-${pad(baseTime.getMonth() + 1)}-${pad(baseTime.getDate())} ${pad(baseTime.getHours())}:${pad(baseTime.getMinutes())}:00`;
    noteText = `ต่อเวลาพักเพิ่ม +${hrs} ชม. (ห้อง ${bill.room_code})`;
  } else {
    const addNights = Number(extraNights || 1);
    newNights += addNights;
    const baseDate = new Date(bill.check_out_date + 'T12:00:00');
    baseDate.setDate(baseDate.getDate() + addNights);
    newCheckoutDate = baseDate.toISOString().split('T')[0];
    if (newExpectedAt) {
      const timePart = newExpectedAt.split(' ')[1] || '12:00:00';
      newExpectedAt = `${newCheckoutDate} ${timePart}`;
    }
    noteText = `ต่อเวลาพักเพิ่ม +${addNights} คืน (ห้อง ${bill.room_code})`;
  }

  const newGrandTotal = Number(bill.grand_total || 0) + charge;
  const newPaidAmount = paymentMethod !== 'UNPAID' ? (Number(bill.paid_amount || 0) + charge) : Number(bill.paid_amount || 0);
  const newAddonTotal = Number(bill.addon_total || 0) + charge;

  runQuery(
    `UPDATE bookings_bills
     SET check_out_date = ?, expected_checkout_at = ?, nights = ?,
         addon_total = ?, grand_total = ?, paid_amount = ?
     WHERE id = ?`,
    [newCheckoutDate, newExpectedAt, newNights, newAddonTotal, newGrandTotal, newPaidAmount, billId]
  );

  if (charge > 0 && paymentMethod !== 'UNPAID') {
    recordLedgerEntry({
      shift_id: shiftId || bill.shift_id,
      direction: 'IN',
      account_code: mode === 'HOURS' ? '4103' : '4101',
      category: mode === 'HOURS' ? 'EXTRA_FEE' : 'ROOM_PAYMENT',
      payment_channel: paymentMethod,
      amount: charge,
      bill_id: billId,
      doc_number: bill.doc_number,
      room_code: bill.room_code,
      counterparty_name: bill.customer_name,
      note: noteText,
      staff_id: staffId || null,
      staff_name: staffName || ''
    });
  }

  recordAuditEvent({
    event_type: 'STAY_EXTENDED',
    target_table: 'bookings_bills',
    target_id: billId,
    reason: noteText,
    payload: { billId, mode, charge, newCheckoutDate, newExpectedAt },
    staff_id: staffId || null,
    staff_name: staffName || ''
  });

  return { success: true, newCheckoutDate, newExpectedAt };
});

ipcMain.handle('bills:checkout-detailed', (event, { billId, roomId, overtimeFee, overtimePayMethod, keyDepositRefund, shiftId, staffId, staffName }) => {
  const bill = getOne(`
    SELECT b.*, r.room_code
    FROM bookings_bills b
    JOIN rooms r ON b.room_id = r.id
    WHERE b.id = ?
  `, [billId]);

  const fee = Number(overtimeFee || 0);
  const refund = Number(keyDepositRefund || 0);

  if (fee > 0 && overtimePayMethod !== 'UNPAID') {
    runQuery(
      'UPDATE bookings_bills SET addon_total = addon_total + ?, grand_total = grand_total + ?, paid_amount = paid_amount + ? WHERE id = ?',
      [fee, fee, fee, billId]
    );
    recordLedgerEntry({
      shift_id: shiftId || (bill ? bill.shift_id : null),
      direction: 'IN',
      account_code: '4103',
      category: 'EXTRA_FEE',
      payment_channel: overtimePayMethod || 'CASH',
      amount: fee,
      bill_id: billId,
      doc_number: bill ? bill.doc_number : null,
      room_code: bill ? bill.room_code : null,
      counterparty_name: bill ? bill.customer_name : '',
      note: 'ค่าปรับเช็กเอาต์เกินเวลา',
      staff_id: staffId || null,
      staff_name: staffName || ''
    });
  }

  if (refund > 0) {
    recordLedgerEntry({
      shift_id: shiftId || (bill ? bill.shift_id : null),
      direction: 'OUT',
      account_code: '2102',
      category: 'KEY_DEPOSIT_OUT',
      payment_channel: 'CASH',
      amount: refund,
      bill_id: billId,
      doc_number: bill ? bill.doc_number : null,
      room_code: bill ? bill.room_code : null,
      counterparty_name: bill ? bill.customer_name : '',
      note: 'คืนเงินประกันกุญแจตอนเช็กเอาต์',
      staff_id: staffId || null,
      staff_name: staffName || ''
    });
  }

  runQuery(
    `UPDATE bookings_bills
     SET status = 'CHECKED_OUT',
         actual_checkout_at = datetime('now', 'localtime')
     WHERE id = ?`,
    [billId]
  );
  runQuery("UPDATE rooms SET status = 'CLEANING' WHERE id = ?", [roomId]);
  enqueueSyncEvent('ROOM', roomId, { room_id: roomId, status: 'CLEANING', bill_id: billId });
  saveDatabase();
  return { success: true };
});

ipcMain.handle('bills:add-key-deposit', (event, { billId, amount, paymentMethod, shiftId, staffId, staffName }) => {
  const bill = getOne(`
    SELECT b.*, r.room_code
    FROM bookings_bills b
    JOIN rooms r ON b.room_id = r.id
    WHERE b.id = ?
  `, [billId]);
  if (!bill) return { success: false, message: 'ไม่พบบิลเข้าพัก' };

  const depAmount = Number(amount || 0);
  if (depAmount <= 0) return { success: false, message: 'กรุณาระบุจำนวนเงินมัดจำกุญแจ' };

  runQuery(
    'UPDATE bookings_bills SET key_deposit_amount = COALESCE(key_deposit_amount, 0) + ? WHERE id = ?',
    [depAmount, billId]
  );

  recordLedgerEntry({
    shift_id: shiftId || bill.shift_id,
    direction: 'IN',
    account_code: '2102',
    category: 'KEY_DEPOSIT_IN',
    payment_channel: paymentMethod || 'CASH',
    amount: depAmount,
    bill_id: billId,
    doc_number: bill.doc_number,
    room_code: bill.room_code,
    counterparty_name: bill.customer_name,
    note: `รับเงินประกันกุญแจเพิ่ม (ห้อง ${bill.room_code})`,
    staff_id: staffId || null,
    staff_name: staffName || ''
  });

  return { success: true };
});
// ================= ACCOUNTING & P&L HANDLERS =================

ipcMain.handle('accounts:get-all', () => {
  return getAll('SELECT * FROM chart_of_accounts WHERE is_active = 1 ORDER BY account_code ASC');
});

ipcMain.handle('ledger:get-list', (event, { startDate, endDate, accountCode } = {}) => {
  let sql = `
    SELECT l.*, coa.account_name_th, coa.account_type
    FROM cashflow_ledger l
    LEFT JOIN chart_of_accounts coa ON l.account_code = coa.account_code
    WHERE 1=1
  `;
  const params = [];
  if (startDate && endDate) {
    sql += ' AND l.business_date BETWEEN ? AND ?';
    params.push(startDate, endDate);
  }
  if (accountCode) {
    sql += ' AND l.account_code = ?';
    params.push(accountCode);
  }
  sql += ' ORDER BY l.occurred_at DESC';
  return getAll(sql, params);
});

ipcMain.handle('ledger:add-expense', (event, data) => {
  const txId = recordLedgerEntry({
    business_date: data.business_date,
    shift_id: data.shift_id || null,
    direction: 'OUT',
    account_code: data.account_code || '5203',
    category: data.category || 'EXPENSE',
    payment_channel: data.payment_channel || 'CASH',
    amount: Number(data.amount || 0),
    counterparty_name: data.counterparty_name || '',
    note: data.note || '',
    staff_id: data.staff_id || null,
    staff_name: data.staff_name || ''
  });
  return { success: true, tx_id: txId };
});

ipcMain.handle('ledger:void', (event, { txId, reason, staffId, staffName, staffRole }) => {
  const orig = getOne('SELECT * FROM cashflow_ledger WHERE tx_id = ?', [txId]);
  if (!orig) return { success: false, message: 'ไม่พบรายการบัญชีนี้' };
  if (orig.ledger_status === 'VOIDED') return { success: false, message: 'รายการนี้ถูกยกเลิกไปแล้ว' };

  const actorName = String(staffName || 'ไม่ระบุชื่อ').trim();
  const actorRole = String(staffRole || '').trim().toUpperCase();
  const actorLabel = actorRole ? `${actorName} (${actorRole})` : actorName;
  const reasonText = String(reason || '').trim();

  runQuery("UPDATE cashflow_ledger SET ledger_status = 'VOIDED' WHERE tx_id = ?", [txId]);
  if (orig.category === 'KEY_DEPOSIT_IN' && orig.bill_id) {
    runQuery(
      'UPDATE bookings_bills SET key_deposit_amount = MAX(0, COALESCE(key_deposit_amount, 0) - ?) WHERE id = ?',
      [Number(orig.amount || 0), orig.bill_id]
    );
  }

  const reverseTxId = recordLedgerEntry({
    business_date: orig.business_date,
    shift_id: orig.shift_id,
    direction: orig.direction === 'IN' ? 'OUT' : 'IN',
    account_code: orig.account_code,
    category: 'VOID_REVERSAL',
    payment_channel: orig.payment_channel,
    amount: orig.amount,
    bill_id: orig.bill_id,
    doc_number: orig.doc_number,
    room_code: orig.room_code,
    counterparty_name: orig.counterparty_name,
    note: `ยกเลิกรายการ ${txId} โดย ${actorLabel}${reasonText ? `: ${reasonText}` : ''}`,
    staff_id: staffId || null,
    staff_name: actorLabel,
    ref_tx_id: txId
  });

  recordAuditEvent({
    event_type: 'LEDGER_VOIDED',
    target_table: 'cashflow_ledger',
    target_id: txId,
    reason: `ยกเลิกรายการบัญชี ${txId} โดย ${actorLabel}${reasonText ? `: ${reasonText}` : ''}`,
    payload: { orig_tx_id: txId, reverse_tx_id: reverseTxId, amount: orig.amount, staff_name: actorName, staff_role: actorRole, actor_label: actorLabel },
    staff_id: staffId || null,
    staff_name: actorLabel
  });

  return { success: true, reverse_tx_id: reverseTxId };
});

ipcMain.handle('reports:profit-loss', (event, { startDate, endDate, branchId }) => {
  return getProfitAndLossSummary(startDate, endDate, branchId || 'BR01');
});

// ================= ADD-ON MODULES & SUPABASE CLOUD SYNC =================

ipcMain.handle('addons-modules:get-all', () => {
  return getAll('SELECT * FROM app_licenses ORDER BY module_code ASC');
});

ipcMain.handle('addons-modules:toggle', (event, { moduleCode, isEnabled, licenseKey, configJson }) => {
  runQuery(
    `UPDATE app_licenses
     SET is_enabled = ?,
         license_key = COALESCE(?, license_key),
         config_json = COALESCE(?, config_json),
         updated_at = datetime('now', 'localtime')
     WHERE module_code = ?`,
    [isEnabled ? 1 : 0, licenseKey ?? null, configJson ?? null, moduleCode]
  );
  return { success: true, enabled: isModuleEnabled(moduleCode) };
});

ipcMain.handle('sync:get-pending', () => {
  const rows = getAll("SELECT * FROM sync_outbox WHERE status = 'PENDING' ORDER BY created_at ASC LIMIT 100");
  return { count: rows.length, rows };
});

async function pushSyncToSupabase() {
  try {
    if (!isModuleEnabled('ADDON_ONLINE_SYNC')) return { status: 'disabled' };

    const urlRow = getOne("SELECT value FROM settings WHERE key = 'supabase_url'");
    const keyRow = getOne("SELECT value FROM settings WHERE key = 'supabase_anon_key'");
    const resortRow = getOne("SELECT value FROM settings WHERE key = 'resort_id'");

    const sbUrl = (urlRow?.value || '').trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
    const sbKey = (keyRow?.value || '').trim();
    const resortId = (resortRow?.value || 'WN_SUKHOTHAI').trim();

    if (!sbUrl || !sbKey) {
      return { status: 'missing_keys', message: 'กรุณากรอก Project URL และ Publishable Key แล้วกดบันทึกก่อนครับ' };
    }

    const headers = {
      'apikey': sbKey,
      'Authorization': `Bearer ${sbKey}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates'
    };

    const chk = await fetch(`${sbUrl}/rest/v1/tablet_actions?resort_id=eq.${encodeURIComponent(resortId)}&status=eq.PENDING&select=id`, { method: 'GET', headers });
    const pendingItems = chk.ok ? await chk.json() : [];
    if (pendingItems.length > 0) {
      const retryPull = await pullSyncFromSupabase();
      if (retryPull && retryPull.status === 'error') {
        return { status: 'error', message: `ดึงข้อมูลแท็บเล็ตไม่สำเร็จ: ${retryPull.message}` };
      }
    }

    const rooms = getAll('SELECT rowid as row_id, * FROM rooms');
    if (rooms.length > 0) {
      const roomPayload = rooms.map(r => ({
        resort_id: resortId,
        room_code: r.room_code,
        zone: r.zone || '',
        room_type: r.room_type || '',
        base_price: Number(r.price_per_night || 0),
        status: r.status || 'AVAILABLE',
        updated_at: new Date().toISOString()
      }));
      const resRoom = await fetch(`${sbUrl}/rest/v1/rooms?on_conflict=resort_id,room_code`, {
        method: 'POST', headers, body: JSON.stringify(roomPayload)
      });
      if (!resRoom.ok) return { status: 'error', message: `Rooms Error: ${await resRoom.text()}` };
    }

    const shifts = getAll('SELECT s.rowid as row_id, s.*, u.full_name as staff_full_name FROM shifts s LEFT JOIN users u ON s.staff_id = u.id ORDER BY s.rowid DESC LIMIT 15');
    if (shifts.length > 0) {
      const shiftPayload = shifts.map(s => ({
        resort_id: resortId,
        local_id: s.row_id,
        shift_code: s.shift_code || 'DAY',
        business_date: s.business_date || '',
        staff_name: s.staff_full_name || s.staff_name || '',
        active_holder_name: s.active_holder_name || '',
        opening_cash: Number(s.opening_cash || 1000),
        closing_cash_actual: Number(s.closing_cash_actual || 0),
        status: s.status || 'OPEN',
        opened_at: s.opened_at || '',
        closed_at: s.closed_at || ''
      }));
      await fetch(`${sbUrl}/rest/v1/shifts?on_conflict=resort_id,local_id`, {
        method: 'POST', headers, body: JSON.stringify(shiftPayload)
      });
    }

    const bills = getAll('SELECT b.rowid as row_id, b.*, r.room_code FROM bookings_bills b LEFT JOIN rooms r ON b.room_id = r.rowid ORDER BY b.rowid DESC LIMIT 40');
    if (bills.length > 0) {
      const billPayload = bills.map(b => ({
        doc_type: b.doc_type || 'RECEIPT',
        resort_id: resortId,
        local_id: b.row_id,
        doc_number: b.doc_number || '',
        room_code: b.room_code || '',
        customer_name: b.customer_name || '',
        customer_phone: b.customer_phone || '',
        checkin_date: b.check_in_date || '',
        checkout_date: b.check_out_date || '',
        stay_mode: b.stay_mode || 'OVERNIGHT',
        expected_checkout_at: b.expected_checkout_at || '',
        total_amount: Number(b.grand_total || 0),
        paid_amount: Number(b.paid_amount || 0),
        deposit_amount: Number(b.key_deposit_amount || 0),
        payment_method: b.payment_method || '',
        status: b.status || '',
        shift_id: b.shift_id || null,
        updated_at: new Date().toISOString()
      }));
      await fetch(`${sbUrl}/rest/v1/bookings_bills?on_conflict=resort_id,local_id`, {
        method: 'POST', headers, body: JSON.stringify(billPayload)
      });
    }

    const ledger = getAll('SELECT rowid as row_id, * FROM cashflow_ledger ORDER BY rowid DESC LIMIT 60');
    if (ledger.length > 0) {
      const ledgerPayload = ledger.map(l => ({
        resort_id: resortId,
        local_id: l.row_id,
        shift_id: l.shift_id || null,
        doc_number: l.doc_number || '',
        room_code: l.room_code || '',
        counterparty_name: l.counterparty_name || '',
        direction: l.direction || 'IN',
        payment_channel: l.payment_channel || 'CASH',
        amount: Number(l.amount || 0),
        note: l.note || '',
        staff_name: l.staff_name || '',
        ledger_status: l.ledger_status || 'POSTED',
        occurred_at: l.occurred_at || ''
      }));
      await fetch(`${sbUrl}/rest/v1/cashflow_ledger?on_conflict=resort_id,local_id`, {
        method: 'POST', headers, body: JSON.stringify(ledgerPayload)
      });
    }

    const custs = getAll('SELECT * FROM customers ORDER BY visit_count DESC LIMIT 5000');
    if (custs.length > 0) {
      const custPayload = custs.map(c => ({
        resort_id: resortId,
        cus_id: c.cus_id || '',
        cust_name: c.cust_name || '',
        cust_phone: c.cust_phone || '',
        cust_tax_id: c.cust_tax_id || '',
        cust_address: c.cust_address || '',
        nationality: c.nationality || 'ไทย',
        occupation: c.occupation || '',
        visit_count: Number(c.visit_count || 1),
        updated_at: new Date().toISOString()
      }));
      await fetch(`${sbUrl}/rest/v1/customers?on_conflict=resort_id,cust_name`, {
        method: 'POST', headers, body: JSON.stringify(custPayload)
      });
    }

    const usersList = getAll('SELECT * FROM users');
    if (usersList.length > 0) {
      const userPayload = usersList.map(u => ({
        resort_id: resortId,
        username: u.username,
        password_hash: u.password || '1234',
        full_name: u.full_name,
        role: u.role,
        is_active: Number(u.is_active),
        updated_at: new Date().toISOString()
      }));
      const resUser = await fetch(`${sbUrl}/rest/v1/users?on_conflict=resort_id,username`, {
        method: 'POST', headers, body: JSON.stringify(userPayload)
      });
      if (!resUser.ok) return { status: 'error', message: `Users Error: ${await resUser.text()}` };
    }

    const allSettings = getAll('SELECT key, value FROM settings');
    if (allSettings.length > 0) {
      const settingsObj = {};
      allSettings.forEach(s => { settingsObj[s.key] = s.value; });
      await fetch(`${sbUrl}/rest/v1/resort_settings?on_conflict=resort_id`, {
        method: 'POST',
        headers,
        body: JSON.stringify([{
          resort_id: resortId,
          settings_json: settingsObj,
          updated_at: new Date().toISOString()
        }])
      });
    }

    const customDocsList = getAll('SELECT rowid as row_id, * FROM custom_documents ORDER BY rowid DESC LIMIT 200');
    if (customDocsList.length > 0) {
      const customPayload = customDocsList.map(c => ({
        resort_id: resortId,
        local_id: Number(c.id || c.row_id),
        doc_number: String(c.doc_number || ''),
        doc_title: String(c.doc_title || ''),
        doc_date: String(c.doc_date || ''),
        customer_name: String(c.customer_name || ''),
        customer_phone: String(c.customer_phone || ''),
        customer_tax_id: String(c.customer_tax_id || ''),
        customer_address: String(c.customer_address || ''),
        check_in_date: String(c.check_in_date || ''),
        check_out_date: String(c.check_out_date || ''),
        nights: Number(c.nights || 1),
        items_json: typeof c.items_json === 'string' ? c.items_json : JSON.stringify(c.items_json || []),
        discount_amount: Number(c.discount_amount || 0),
        grand_total: Number(c.grand_total || 0),
        extra_remark: String(c.extra_remark || ''),
        staff_name: String(c.staff_name || ''),
        updated_at: new Date().toISOString()
      }));
      const resCustom = await fetch(`${sbUrl}/rest/v1/custom_documents?on_conflict=resort_id,local_id`, {
        method: 'POST',
        headers,
        body: JSON.stringify(customPayload)
      });
      if (!resCustom.ok) {
        const errTxt = await resCustom.text();
        console.error('Custom Docs Sync Error:', errTxt);
        return { status: 'error', message: `Custom Docs Error: ${errTxt}` };
      }
    }

    runQuery("UPDATE sync_outbox SET status = 'ACKED' WHERE status = 'PENDING'");
    return { status: 'success', time: new Date().toLocaleTimeString('th-TH', { hour12: false }) };
  } catch (err) {
    console.error('Supabase Sync Error:', err.message);
    return { status: 'error', message: err.message };
  }
}

ipcMain.handle('sync:run-now', async () => {
  const pullRes = await pullSyncFromSupabase();
  const pushRes = await pushSyncToSupabase();
  if (pushRes.status === 'success') {
    const extraMsg = (pullRes.syncedCount > 0) ? ` (ดึงรายการจากแท็บเล็ตเข้า ${pullRes.syncedCount} รายการ)` : '';
    return { status: 'success', time: pushRes.time + extraMsg };
  }
  return pushRes;
});

setTimeout(async () => {
  await pullSyncFromSupabase();
  await pushSyncToSupabase();
}, 3000);

setInterval(async () => {
  await pullSyncFromSupabase();
  await pushSyncToSupabase();
}, 25000);

function findActiveBillForTabletPayload(roomId, payload) {
  const targetBillId = Number(payload.bill_id || payload.billId || 0);
  if (targetBillId > 0) {
    const byId = getOne('SELECT * FROM bookings_bills WHERE id = ?', [targetBillId]);
    if (byId) return byId;
  }
  return getOne("SELECT * FROM bookings_bills WHERE room_id = ? AND status = 'ACTIVE' ORDER BY id DESC LIMIT 1", [roomId]);
}

function formatLocalSqlDateTime(dateObj) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())} ${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}:00`;
}

async function pullSyncFromSupabase() {
  try {
    if (!isModuleEnabled('ADDON_ONLINE_SYNC')) return { status: 'disabled' };

    const urlRow = getOne("SELECT value FROM settings WHERE key = 'supabase_url'");
    const keyRow = getOne("SELECT value FROM settings WHERE key = 'supabase_anon_key'");
    const resortRow = getOne("SELECT value FROM settings WHERE key = 'resort_id'");

    const sbUrl = (urlRow?.value || '').trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
    const sbKey = (keyRow?.value || '').trim();
    const resortId = (resortRow?.value || 'WN_SUKHOTHAI').trim();

    if (!sbUrl || !sbKey) return { status: 'missing_keys' };

    const headers = {
      'apikey': sbKey,
      'Authorization': `Bearer ${sbKey}`,
      'Content-Type': 'application/json'
    };

    const queryUrl = `${sbUrl}/rest/v1/tablet_actions?resort_id=eq.${encodeURIComponent(resortId)}&status=eq.PENDING&order=id.asc`;
    const res = await fetch(queryUrl, { method: 'GET', headers });
    if (!res.ok) return { status: 'error', message: await res.text() };

    const pendingActions = await res.json();
    if (!Array.isArray(pendingActions) || pendingActions.length === 0) {
      return { status: 'no_new_data' };
    }

    const activeShift = getOne("SELECT rowid as row_id FROM shifts WHERE status = 'OPEN' ORDER BY rowid DESC LIMIT 1")
      || getOne("SELECT rowid as row_id FROM shifts ORDER BY rowid DESC LIMIT 1");
    const currentShiftId = activeShift ? activeShift.row_id : 1;

    let syncedCount = 0;

    for (const act of pendingActions) {
      const payload = typeof act.payload === 'string' ? JSON.parse(act.payload) : (act.payload || {});
      const staffName = act.staff_name || payload.staffName || payload.staff_name || 'Tablet';
      const staffId = Number(payload.staffId || payload.staff_id || 1);

      if (act.action_type === 'UPDATE_ROOM_STATUS' && payload.room_code && payload.status) {
        const room = getOne('SELECT rowid as row_id FROM rooms WHERE room_code = ?', [payload.room_code]);
        if (room) {
          runQuery('UPDATE rooms SET status = ? WHERE rowid = ?', [payload.status, room.row_id]);
          if (payload.status === 'AVAILABLE' || payload.status === 'CLEANING') {
            runQuery(
              `UPDATE bookings_bills SET status = 'CHECKED_OUT', actual_checkout_at = COALESCE(actual_checkout_at, datetime('now', 'localtime')) WHERE room_id = ? AND status = 'ACTIVE'`,
              [room.row_id]
            );
          }
        }
      }

      if (act.action_type === 'CREATE_BILL' && payload.room_code && payload.customer_name) {
        const room = getOne('SELECT rowid as row_id FROM rooms WHERE room_code = ?', [payload.room_code]);
        if (room) {
          const docType = payload.doc_type || 'RECEIPT';
          const stayMode = payload.stay_mode || 'OVERNIGHT';
          const paidAmt = Number(payload.paid_amount ?? payload.paidAmount ?? 0);
          const grandTotal = Number(payload.grand_total ?? payload.grandTotal ?? 0);
          const payMethod = payload.payment_method || payload.paymentMethod || 'CASH';

          const overlap = checkRoomOverlap(room.row_id, payload.check_in_date, payload.check_out_date);

          if (overlap) {
            if (paidAmt > 0 && payMethod !== 'UNPAID') {
              recordLedgerEntry({
                shift_id: currentShiftId,
                direction: 'IN',
                account_code: docType === 'BOOKING' ? '2101' : (stayMode === 'SHORT_TIME' ? '4102' : '4101'),
                category: docType === 'BOOKING' ? 'DEPOSIT' : 'ROOM_PAYMENT',
                payment_channel: payMethod,
                amount: paidAmt,
                room_code: `${payload.room_code}(รอย้ายห้อง)`,
                counterparty_name: payload.customer_name,
                note: `[แท็บเล็ต-ห้องชนกัน] รับเงินแล้ว รอย้ายห้องแทน ${payload.room_code} (${staffName})`,
                staff_id: staffId,
                staff_name: staffName
              });
            }

            upsertCustomer({
              cust_name: payload.customer_name,
              cust_phone: payload.customer_phone || '',
              cust_tax_id: payload.customer_tax_id || '',
              cust_address: payload.customer_address || ''
            });

            recordAuditEvent({
              event_type: 'ROOM_CONFLICT_UNRESOLVED',
              target_table: 'rooms',
              target_id: payload.room_code,
              reason: `ห้อง ${payload.room_code} ชนกันช่วงเน็ตหลุด: หน้าเคาน์เตอร์รับคุณ "${overlap.customer_name}" แล้ว — ออนไลน์รับคุณ "${payload.customer_name}" (โทร ${payload.customer_phone || '-'}) ยอดชำระ ${paidAmt.toLocaleString()}฿ กรุณาย้ายห้องว่างให้ลูกค้าออนไลน์`,
              payload: {
                room_code: payload.room_code,
                online_customer: payload.customer_name,
                online_phone: payload.customer_phone || '-',
                check_in_date: payload.check_in_date,
                check_out_date: payload.check_out_date,
                paid_amount: paidAmt,
                payment_method: payMethod,
                doc_type: docType,
                staff_name: staffName
              },
              staff_id: staffId,
              staff_name: staffName
            });
          } else {
            runQuery(`
              INSERT INTO bookings_bills (
                doc_type, stay_mode, customer_name, customer_phone, customer_tax_id, customer_address,
                room_id, check_in_date, check_out_date, nights, room_rate,
                addon_total, discount_amount, grand_total, payment_method, paid_amount, key_deposit_amount,
                shift_id, created_by_user_id, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
            `, [
              docType, stayMode, payload.customer_name, payload.customer_phone || '',
              payload.customer_tax_id || '', payload.customer_address || '',
              room.row_id, payload.check_in_date, payload.check_out_date,
              Number(payload.nights || 1), Number(payload.room_rate || grandTotal),
              Number(payload.addon_total || 0), Number(payload.discount_amount || 0),
              grandTotal, payMethod, paidAmt, Number(payload.key_deposit_amount || payload.keyDepositAmount || 0),
              currentShiftId, staffId
            ]);

            const inserted = getOne('SELECT last_insert_rowid() as id');
            const newBillId = inserted.id;

            const newRoomStatus = docType === 'RECEIPT' ? 'OCCUPIED' : 'RESERVED';
            runQuery('UPDATE rooms SET status = ? WHERE rowid = ?', [newRoomStatus, room.row_id]);

            upsertCustomer({
              cust_name: payload.customer_name,
              cust_phone: payload.customer_phone || '',
              cust_tax_id: payload.customer_tax_id || '',
              cust_address: payload.customer_address || ''
            });

            if (paidAmt > 0 && payMethod !== 'UNPAID') {
              recordLedgerEntry({
                shift_id: currentShiftId,
                direction: 'IN',
                account_code: docType === 'BOOKING' ? '2101' : (stayMode === 'SHORT_TIME' ? '4102' : '4101'),
                category: docType === 'BOOKING' ? 'DEPOSIT' : 'ROOM_PAYMENT',
                payment_channel: payMethod,
                amount: paidAmt,
                bill_id: newBillId,
                room_code: payload.room_code,
                counterparty_name: payload.customer_name,
                note: `[แท็บเล็ต] ${docType === 'BOOKING' ? 'รับมัดจำจอง' : 'รับชำระค่าห้อง'} (${staffName})`,
                staff_id: staffId,
                staff_name: staffName
              });
            }

            const initKeyDep = Number(payload.key_deposit_amount || payload.keyDepositAmount || 0);
            if (initKeyDep > 0) {
              recordLedgerEntry({
                shift_id: currentShiftId,
                direction: 'IN',
                account_code: '2102',
                category: 'KEY_DEPOSIT_IN',
                payment_channel: payMethod === 'UNPAID' ? 'CASH' : payMethod,
                amount: initKeyDep,
                bill_id: newBillId,
                room_code: payload.room_code,
                counterparty_name: payload.customer_name,
                note: `[แท็บเล็ต] รับเงินประกันกุญแจตอนเข้าพัก (${staffName})`,
                staff_id: staffId,
                staff_name: staffName
              });
            }
          }
        }
      }

      if (act.action_type === 'CHECKIN_BOOKING' && payload.room_code) {
        const room = getOne('SELECT rowid as row_id FROM rooms WHERE room_code = ?', [payload.room_code]);
        if (room) {
          const targetBill = findActiveBillForTabletPayload(room.row_id, payload);
          const payMethod = payload.payment_method || payload.paymentMethod || (targetBill && targetBill.payment_method) || 'CASH';
          const rawPaid = payload.paid_amount ?? payload.paidAmount;
          const prevPaid = targetBill ? Number(targetBill.paid_amount || 0) : 0;
          const newPaid = rawPaid !== undefined ? Number(rawPaid || 0) : prevPaid;
          const additionalPaid = targetBill
            ? Math.max(0, newPaid - prevPaid)
            : Math.max(0, newPaid);

          if (targetBill) {
            runQuery(
              "UPDATE bookings_bills SET doc_type = 'RECEIPT', status = 'ACTIVE', paid_amount = ?, payment_method = ? WHERE id = ?",
              [Math.max(prevPaid, newPaid), payMethod, targetBill.id]
            );
          }
          runQuery("UPDATE rooms SET status = 'OCCUPIED' WHERE rowid = ?", [room.row_id]);

          if (additionalPaid > 0 && payMethod !== 'UNPAID') {
            const accountCode = (targetBill && targetBill.stay_mode === 'SHORT_TIME') ? '4102' : '4101';
            recordLedgerEntry({
              shift_id: Number(payload.shift_id || payload.shiftId || (targetBill && targetBill.shift_id) || currentShiftId),
              direction: 'IN',
              account_code: accountCode,
              category: 'ROOM_PAYMENT',
              payment_channel: payMethod,
              amount: additionalPaid,
              bill_id: targetBill ? targetBill.id : null,
              doc_number: targetBill ? targetBill.doc_number : null,
              room_code: payload.room_code,
              counterparty_name: payload.customer_name || (targetBill && targetBill.customer_name) || ('ลูกค้าห้อง ' + payload.room_code),
              note: `[แท็บเล็ต] รับชำระค่าห้องวันเช็กอิน (${staffName})`,
              staff_id: staffId,
              staff_name: staffName
            });
          }
        }
      }
      if (act.action_type === 'PAY_REMAINING' && payload.room_code) {
        const room = getOne('SELECT rowid as row_id FROM rooms WHERE room_code = ?', [payload.room_code]);
        const payAmt = Number(payload.amount || 0);
        const payMethod = payload.payment_method || payload.paymentMethod || 'CASH';
        if (room && payAmt > 0) {
          const targetBill = findActiveBillForTabletPayload(room.row_id, payload);
          if (targetBill) {
            runQuery(
              'UPDATE bookings_bills SET paid_amount = COALESCE(paid_amount, 0) + ?, payment_method = ? WHERE id = ?',
              [payAmt, payMethod, targetBill.id]
            );
          }

          const accountCode = (targetBill && targetBill.doc_type === 'BOOKING')
            ? '2101'
            : ((targetBill && targetBill.stay_mode === 'SHORT_TIME') ? '4102' : '4101');

          recordLedgerEntry({
            shift_id: Number(payload.shift_id || payload.shiftId || (targetBill && targetBill.shift_id) || currentShiftId),
            direction: 'IN',
            account_code: accountCode,
            category: (targetBill && targetBill.doc_type === 'BOOKING') ? 'DEPOSIT' : 'ROOM_PAYMENT',
            payment_channel: payMethod,
            amount: payAmt,
            bill_id: targetBill ? targetBill.id : null,
            doc_number: targetBill ? targetBill.doc_number : null,
            room_code: payload.room_code,
            counterparty_name: payload.customer_name || (targetBill && targetBill.customer_name) || ('ลูกค้าห้อง ' + payload.room_code),
            note: `[แท็บเล็ต] รับชำระยอดค้าง (ห้อง ${payload.room_code})`,
            staff_id: staffId,
            staff_name: staffName
          });
        }
      }

      if (act.action_type === 'ADD_KEY_DEPOSIT' && payload.room_code) {
        const room = getOne('SELECT rowid as row_id FROM rooms WHERE room_code = ?', [payload.room_code]);
        const depAmount = Number(payload.amount ?? payload.deposit_amount ?? payload.keyDepositAmount ?? 0);
        if (room && depAmount > 0) {
          const targetBill = findActiveBillForTabletPayload(room.row_id, payload);
          const payMethod = payload.payment_method || payload.paymentMethod || 'CASH';

          if (targetBill) {
            runQuery(
              'UPDATE bookings_bills SET key_deposit_amount = COALESCE(key_deposit_amount, 0) + ? WHERE id = ?',
              [depAmount, targetBill.id]
            );
          }

          recordLedgerEntry({
            shift_id: Number(payload.shift_id || payload.shiftId || (targetBill && targetBill.shift_id) || currentShiftId),
            direction: 'IN',
            account_code: '2102',
            category: 'KEY_DEPOSIT_IN',
            payment_channel: payMethod,
            amount: depAmount,
            bill_id: targetBill ? targetBill.id : null,
            doc_number: targetBill ? targetBill.doc_number : null,
            room_code: payload.room_code,
            counterparty_name: payload.customer_name || (targetBill && targetBill.customer_name) || ('ลูกค้าห้อง ' + payload.room_code),
            note: `[แท็บเล็ต] รับเงินประกันกุญแจเพิ่ม (ห้อง ${payload.room_code})`,
            staff_id: staffId,
            staff_name: staffName
          });
        }
      }

      if ((act.action_type === 'EXTEND_SHORT_TIME' || act.action_type === 'EXTEND_STAY') && payload.room_code) {
        const room = getOne('SELECT rowid as row_id FROM rooms WHERE room_code = ?', [payload.room_code]);
        const targetBill = room ? findActiveBillForTabletPayload(room.row_id, payload) : null;
        const charge = Number(payload.extra_fee ?? payload.extraCharge ?? payload.extra_charge ?? 0);
        const payMethod = payload.payment_method || payload.paymentMethod || 'CASH';
        const mode = payload.mode || (act.action_type === 'EXTEND_SHORT_TIME' ? 'HOURS' : (payload.extra_nights || payload.extraNights ? 'NIGHTS' : 'HOURS'));

        let newCheckoutDate = targetBill ? targetBill.check_out_date : null;
        let newExpectedAt = targetBill ? targetBill.expected_checkout_at : null;
        let newNights = targetBill ? Number(targetBill.nights || 1) : 1;
        let noteText = '';

        if (mode === 'HOURS') {
          const hrs = Number(payload.extra_hours ?? payload.extraHours ?? payload.add_hours ?? 1);
          const baseTime = (targetBill && targetBill.expected_checkout_at) ? new Date(targetBill.expected_checkout_at) : new Date();
          baseTime.setHours(baseTime.getHours() + hrs);
          newExpectedAt = formatLocalSqlDateTime(baseTime);
          noteText = `[แท็บเล็ต] ต่อเวลาพักเพิ่ม +${hrs} ชม. (ห้อง ${payload.room_code})`;
        } else {
          const addNights = Number(payload.extra_nights ?? payload.extraNights ?? 1);
          newNights += addNights;
          const baseDateStr = (targetBill && targetBill.check_out_date) ? targetBill.check_out_date : new Date().toISOString().split('T')[0];
          const baseDate = new Date(baseDateStr + 'T12:00:00');
          baseDate.setDate(baseDate.getDate() + addNights);
          newCheckoutDate = baseDate.toISOString().split('T')[0];
          if (newExpectedAt) {
            const timePart = String(newExpectedAt).split(' ')[1] || '12:00:00';
            newExpectedAt = `${newCheckoutDate} ${timePart}`;
          }
          noteText = `[แท็บเล็ต] ต่อเวลาพักเพิ่ม +${addNights} คืน (ห้อง ${payload.room_code})`;
        }

        if (targetBill) {
          const newGrandTotal = Number(targetBill.grand_total || 0) + charge;
          const newPaidAmount = payMethod !== 'UNPAID' ? (Number(targetBill.paid_amount || 0) + charge) : Number(targetBill.paid_amount || 0);
          const newAddonTotal = Number(targetBill.addon_total || 0) + charge;

          runQuery(
            `UPDATE bookings_bills
             SET check_out_date = ?, expected_checkout_at = ?, nights = ?,
                 addon_total = ?, grand_total = ?, paid_amount = ?
             WHERE id = ?`,
            [newCheckoutDate, newExpectedAt, newNights, newAddonTotal, newGrandTotal, newPaidAmount, targetBill.id]
          );
        }

        if (charge > 0 && payMethod !== 'UNPAID') {
          const accountCode = mode === 'HOURS'
            ? ((targetBill && targetBill.stay_mode === 'SHORT_TIME') ? '4102' : '4103')
            : '4101';
          recordLedgerEntry({
            shift_id: Number(payload.shift_id || payload.shiftId || (targetBill && targetBill.shift_id) || currentShiftId),
            direction: 'IN',
            account_code: accountCode,
            category: mode === 'HOURS' ? (accountCode === '4102' ? 'EXTEND_TIME' : 'EXTRA_FEE') : 'ROOM_PAYMENT',
            payment_channel: payMethod,
            amount: charge,
            bill_id: targetBill ? targetBill.id : null,
            doc_number: targetBill ? targetBill.doc_number : null,
            room_code: payload.room_code,
            counterparty_name: payload.customer_name || (targetBill && targetBill.customer_name) || ('ลูกค้าห้อง ' + payload.room_code),
            note: noteText,
            staff_id: staffId,
            staff_name: staffName
          });
        }
      }

      if (act.action_type === 'CHECKOUT_RETURN_KEY' && payload.room_code) {
        const room = getOne('SELECT rowid as row_id FROM rooms WHERE room_code = ?', [payload.room_code]);
        if (room) {
          const targetBill = findActiveBillForTabletPayload(room.row_id, payload);
          const overtimeFee = Number(payload.overtime_fee ?? payload.overtimeFee ?? 0);
          const overtimePayMethod = payload.overtime_pay_method || payload.overtimePayMethod || 'CASH';

          if (overtimeFee > 0 && overtimePayMethod !== 'UNPAID') {
            if (targetBill) {
              runQuery(
                'UPDATE bookings_bills SET addon_total = addon_total + ?, grand_total = grand_total + ?, paid_amount = paid_amount + ? WHERE id = ?',
                [overtimeFee, overtimeFee, overtimeFee, targetBill.id]
              );
            }
            recordLedgerEntry({
              shift_id: currentShiftId,
              direction: 'IN',
              account_code: '4103',
              category: 'EXTRA_FEE',
              payment_channel: overtimePayMethod,
              amount: overtimeFee,
              bill_id: targetBill ? targetBill.id : null,
              doc_number: targetBill ? targetBill.doc_number : null,
              room_code: payload.room_code,
              counterparty_name: payload.customer_name || (targetBill && targetBill.customer_name) || ('ลูกค้าห้อง ' + payload.room_code),
              note: `[แท็บเล็ต] ค่าปรับเช็กเอาต์เกินเวลา (ห้อง ${payload.room_code})`,
              staff_id: staffId,
              staff_name: staffName
            });
          }

          runQuery("UPDATE rooms SET status = 'CLEANING' WHERE rowid = ?", [room.row_id]);
          runQuery(
            `UPDATE bookings_bills SET status = 'CHECKED_OUT', actual_checkout_at = COALESCE(actual_checkout_at, datetime('now', 'localtime')) WHERE room_id = ? AND status = 'ACTIVE'`,
            [room.row_id]
          );
          const refundAmt = Number(payload.refund_amount ?? payload.keyDepositRefund ?? 0);
          if (refundAmt > 0) {
            recordLedgerEntry({
              shift_id: currentShiftId,
              direction: 'OUT',
              account_code: '2102',
              category: 'KEY_DEPOSIT_REFUND',
              payment_channel: payload.refund_method || 'CASH',
              amount: refundAmt,
              bill_id: targetBill ? targetBill.id : null,
              doc_number: targetBill ? targetBill.doc_number : null,
              room_code: payload.room_code,
              counterparty_name: payload.customer_name || (targetBill && targetBill.customer_name) || ('ลูกค้าห้อง ' + payload.room_code),
              note: `[แท็บเล็ต] คืนมัดจำกุญแจห้อง ${payload.room_code}`,
              staff_id: staffId,
              staff_name: staffName
            });
          }
        }
      }

      if (act.action_type === 'CREATE_MULTI_BILL' && Array.isArray(payload.items)) {
        const docType = payload.doc_type || 'RECEIPT';
        const stayMode = payload.stay_mode || 'OVERNIGHT';
        const payMethod = payload.payment_method || 'CASH';
        const totalPaid = Number(payload.paid_amount || 0);
        const keyDepositVal = Number(payload.key_deposit_amount || 0);
        const addonTotalVal = Number(payload.addon_total || 0);
        const discountVal = Number(payload.discount_amount || 0);
        const okRooms = [];
        const conflictRooms = [];

        for (let i = 0; i < payload.items.length; i++) {
          const it = payload.items[i];
          const room = getOne('SELECT rowid as row_id FROM rooms WHERE room_code = ?', [it.room_code]);
          if (room) {
            const overlap = checkRoomOverlap(room.row_id, payload.check_in_date, payload.check_out_date);
            if (overlap) {
              conflictRooms.push(`${it.room_code} (ชนกับคุณ${overlap.customer_name})`);
              continue;
            }

            const isFirstOk = okRooms.length === 0;
            okRooms.push(it.room_code);
            const roomPrice = Number(it.room_rate || it.grand_total || 450);
            const nightsNum = Number(payload.nights || 1);
            const itemAddon = isFirstOk ? addonTotalVal : 0;
            const itemDiscount = isFirstOk ? discountVal : 0;
            const itemGrand = Math.max(0, (roomPrice * nightsNum) + itemAddon - itemDiscount);
            const itemPaid = isFirstOk ? totalPaid : 0;
            const itemDeposit = isFirstOk ? keyDepositVal : 0;

            runQuery(`
              INSERT INTO bookings_bills (
                doc_type, stay_mode, customer_name, customer_phone, customer_tax_id, customer_address,
                room_id, check_in_date, check_out_date, nights, room_rate,
                addon_details, addon_total, discount_amount, grand_total,
                payment_method, paid_amount, key_deposit_amount,
                shift_id, created_by_user_id, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
            `, [
              docType, stayMode, payload.customer_name || 'ลูกค้ากลุ่ม', payload.customer_phone || '',
              payload.customer_tax_id || '', payload.customer_address || '',
              room.row_id, payload.check_in_date, payload.check_out_date,
              nightsNum, roomPrice,
              isFirstOk ? (payload.addon_details || '') : '', itemAddon, itemDiscount, itemGrand,
              payMethod, itemPaid, itemDeposit, currentShiftId, staffId
            ]);

            const newRoomStatus = docType === 'RECEIPT' ? 'OCCUPIED' : 'RESERVED';
            runQuery('UPDATE rooms SET status = ? WHERE rowid = ?', [newRoomStatus, room.row_id]);
          }
        }

        if (conflictRooms.length > 0) {
          recordAuditEvent({
            event_type: 'ROOM_CONFLICT_UNRESOLVED',
            target_table: 'rooms',
            target_id: conflictRooms.join(','),
            reason: `จองกลุ่มออนไลน์ของคุณ "${payload.customer_name || 'ลูกค้ากลุ่ม'}" มีห้องชนกันช่วงเน็ตหลุด: ${conflictRooms.join(', ')} (ยอดชำระรวม ${totalPaid.toLocaleString()}฿) กรุณาเปิดห้องว่างทดแทนให้ลูกค้า`,
            payload: {
              conflict_rooms: conflictRooms,
              online_customer: payload.customer_name || 'ลูกค้ากลุ่ม',
              online_phone: payload.customer_phone || '-',
              paid_amount: totalPaid
            },
            staff_id: staffId,
            staff_name: staffName
          });
        }

        const roomCodes = okRooms.length > 0 ? okRooms.join(', ') : 'รอย้ายห้อง';

        if (totalPaid > 0 && payMethod !== 'UNPAID') {
          let parsedAddons = [];
          if (payload.addon_details) {
            try {
              parsedAddons = Array.isArray(payload.addon_details) ? payload.addon_details : JSON.parse(payload.addon_details);
            } catch (e) { parsedAddons = []; }
          }
          const sumParsedAddons = parsedAddons.reduce((sum, it) => sum + (Number(it.price || 0) * Number(it.qty || 1)), 0);
          const canSplitAddons = parsedAddons.length > 0 && sumParsedAddons > 0 && totalPaid >= sumParsedAddons;
          const roomPaidOnly = canSplitAddons ? Math.max(0, totalPaid - sumParsedAddons) : totalPaid;

          if (roomPaidOnly > 0) {
            recordLedgerEntry({
              shift_id: currentShiftId,
              direction: 'IN',
              account_code: docType === 'BOOKING' ? '2101' : (stayMode === 'SHORT_TIME' ? '4102' : '4101'),
              category: docType === 'BOOKING' ? 'DEPOSIT' : (stayMode === 'SHORT_TIME' ? 'SHORT_TIME' : 'ROOM_PAYMENT'),
              payment_channel: payMethod,
              amount: roomPaidOnly,
              room_code: roomCodes,
              counterparty_name: payload.customer_name || 'ลูกค้ากลุ่ม',
              note: `[แท็บเล็ต] ${docType === 'BOOKING' ? 'รับมัดจำจองล่วงหน้า' : (stayMode === 'SHORT_TIME' ? 'พักชั่วคราว' : 'ค่าบริการห้องพัก')}`,
              staff_id: staffId,
              staff_name: staffName
            });
          }

          if (canSplitAddons) {
            for (const item of parsedAddons) {
              const itemAmt = Number(item.price || 0) * Number(item.qty || 1);
              if (itemAmt > 0) {
                const qtyLabel = Number(item.qty || 1) > 1 ? ` (x${item.qty})` : '';
                recordLedgerEntry({
                  shift_id: currentShiftId,
                  direction: 'IN',
                  account_code: '4103',
                  category: 'EXTRA_FEE',
                  payment_channel: payMethod,
                  amount: itemAmt,
                  room_code: roomCodes,
                  counterparty_name: payload.customer_name || 'ลูกค้ากลุ่ม',
                  note: `[แท็บเล็ต] ${item.name}${qtyLabel}`,
                  staff_id: staffId,
                  staff_name: staffName
                });
              }
            }
          }
        }

        if (keyDepositVal > 0) {
          recordLedgerEntry({
            shift_id: currentShiftId,
            direction: 'IN',
            account_code: '2102',
            category: 'KEY_DEPOSIT_IN',
            payment_channel: payMethod === 'UNPAID' ? 'CASH' : payMethod,
            amount: keyDepositVal,
            room_code: roomCodes,
            counterparty_name: payload.customer_name || 'ลูกค้ากลุ่ม',
            note: '[แท็บเล็ต] รับเงินประกันกุญแจตอนเข้าพัก',
            staff_id: staffId,
            staff_name: staffName
          });
        }
      }

      if (act.action_type === 'ADD_EXPENSE' && Number(payload.amount || 0) > 0) {
        recordLedgerEntry({
          shift_id: currentShiftId,
          direction: 'OUT',
          account_code: payload.account_code || '5101',
          category: 'EXPENSE',
          payment_channel: payload.payment_channel || 'CASH',
          amount: Number(payload.amount || 0),
          room_code: payload.room_code || '-',
          counterparty_name: payload.counterparty_name || 'รายจ่ายหน้าเคาน์เตอร์',
          note: `[แท็บเล็ต] ${payload.note || 'รายจ่ายย่อย'}`,
          staff_id: staffId,
          staff_name: staffName
        });
      }

      if (act.action_type === 'SAVE_CUSTOMER' && payload.cust_name) {
        upsertCustomer({
          cus_id: payload.cus_id || '',
          cust_name: payload.cust_name,
          cust_phone: payload.cust_phone || '',
          cust_tax_id: payload.cust_tax_id || '',
          cust_address: payload.cust_address || '',
          nationality: payload.nationality || 'ไทย',
          occupation: payload.occupation || ''
        });
      }

      if (act.action_type === 'DELETE_CUSTOMER' && payload.cust_name) {
        runQuery('DELETE FROM customers WHERE cust_name = ?', [payload.cust_name]);
      }

      if (act.action_type === 'SAVE_USER' && payload.username) {
        const isActive = payload.is_active !== undefined ? Number(payload.is_active) : 1;
        const existUser = getOne('SELECT id FROM users WHERE username = ?', [payload.username]);
        if (existUser) {
          if (payload.password) {
            runQuery(
              'UPDATE users SET password = ?, full_name = ?, role = ?, is_active = ? WHERE id = ?',
              [payload.password, payload.full_name, payload.role, isActive, existUser.id]
            );
          } else {
            runQuery(
              'UPDATE users SET full_name = ?, role = ?, is_active = ? WHERE id = ?',
              [payload.full_name, payload.role, isActive, existUser.id]
            );
          }
        } else {
          runQuery(
            'INSERT INTO users (username, password, full_name, role, is_active) VALUES (?, ?, ?, ?, ?)',
            [payload.username, payload.password || '1234', payload.full_name, payload.role || 'STAFF', isActive]
          );
        }
      }

      const patchRes = await fetch(`${sbUrl}/rest/v1/tablet_actions?id=eq.${act.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: 'SYNCED', synced_at: new Date().toISOString() })
      });
      if (!patchRes.ok) {
        return { status: 'error', message: `อัปเดตคิวแท็บเล็ต #${act.id} ไม่สำเร็จ: ${await patchRes.text()}` };
      }
      syncedCount++;
    }

    if (syncedCount > 0) {
      saveDatabase();
    }

    return { status: 'success', syncedCount };
  } catch (err) {
    console.error('Supabase Pull Sync Error:', err.message);
    return { status: 'error', message: err.message };
  }
}

// ================= BACKUP / RESTORE / PRINT / CUSTOMERS =================

ipcMain.handle('db:backup', async () => {
  saveDatabase();
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'สำรองไฟล์ฐานข้อมูล SQLite (Backup)',
    defaultPath: `wn_stay_backup_${stamp}.sqlite`,
    filters: [{ name: 'SQLite Database (*.sqlite)', extensions: ['sqlite'] }]
  });

  if (result.canceled || !result.filePath) return { canceled: true };
  fs.copyFileSync(dbPath, result.filePath);
  return { canceled: false, savedPath: result.filePath };
});

ipcMain.handle('db:restore', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'เลือกไฟล์สำรองฐานข้อมูล SQLite เพื่อเรียกคืนข้อมูล (Restore)',
    filters: [{ name: 'SQLite Database (*.sqlite)', extensions: ['sqlite'] }],
    properties: ['openFile']
  });

  if (result.canceled || result.filePaths.length === 0) return { canceled: true };
  fs.copyFileSync(result.filePaths[0], dbPath);
  await initDatabase();
  return { canceled: false };
});

ipcMain.handle('print:html-a5', async (event, { htmlContent }) => {
  const printWin = new BrowserWindow({
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  await printWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(htmlContent));

  return new Promise((resolve) => {
    printWin.webContents.print({
      silent: false,
      printBackground: true,
      pageSize: 'A4',
      landscape: false,
      margins: { marginType: 'none' }
    }, (success, failureReason) => {
      printWin.close();
      resolve({ success, failureReason });
    });
  });
});

ipcMain.handle('customers:search', (event, keyword) => {
  const q = `%${keyword}%`;
  return getAll(`
    SELECT * FROM customers 
    WHERE cust_name LIKE ? OR cust_phone LIKE ? OR cus_id LIKE ? OR cust_tax_id LIKE ?
    ORDER BY last_visit DESC LIMIT 50
  `, [q, q, q, q]);
});

ipcMain.handle('customers:get-all', () => {
  return getAll('SELECT * FROM customers ORDER BY last_visit DESC');
});

ipcMain.handle('customers:save', (event, cust) => {
  const cusId = upsertCustomer(cust);
  return { success: true, cus_id: cusId };
});

ipcMain.handle('customers:delete', (event, id) => {
  runQuery('DELETE FROM customers WHERE id = ?', [id]);
  return { success: true };
});

ipcMain.handle('customers:import-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'เลือกไฟล์ฐานข้อมูลลูกค้าเก่า (.sqlite, .db หรือ .csv)',
    filters: [
      { name: 'ไฟล์ฐานข้อมูลและตาราง (*.sqlite, *.db, *.csv)', extensions: ['sqlite', 'db', 'csv'] }
    ],
    properties: ['openFile']
  });

  if (result.canceled || result.filePaths.length === 0) return { canceled: true };

  const filePath = result.filePaths[0];
  const ext = path.extname(filePath).toLowerCase();
  let importedCount = 0;

  if (ext === '.sqlite' || ext === '.db') {
    const SQL = await initSqlJs();
    const oldDb = new SQL.Database(fs.readFileSync(filePath));

    const tablesRes = oldDb.exec("SELECT name FROM sqlite_master WHERE type='table' AND LOWER(name) LIKE '%cust%'");
    if (!tablesRes || tablesRes.length === 0 || tablesRes[0].values.length === 0) {
      oldDb.close();
      return { canceled: false, success: false, message: 'ไม่พบตารางข้อมูลลูกค้าในไฟล์ SQLite ที่เลือก' };
    }

    const tableName = tablesRes[0].values[0][0];
    const rowsRes = oldDb.exec(`SELECT * FROM "${tableName}"`);
    if (rowsRes && rowsRes.length > 0) {
      const cols = rowsRes[0].columns.map(c => c.toLowerCase());
      const findCol = (keywords) => cols.findIndex(c => keywords.some(k => c.includes(k)));

      const idxName = findCol(['cust_name', 'customer_name', 'name', 'ชื่อ']);
      const idxPhone = findCol(['phone', 'tel', 'เบอร์']);
      const idxAddr = findCol(['address', 'addr', 'ที่อยู่']);
      const idxTax = findCol(['tax', 'id_card', 'citizen', 'ภาษี', 'บัตร']);
      const idxNation = findCol(['nation', 'สัญชาติ']);
      const idxOcc = findCol(['occ', 'อาชีพ']);

      rowsRes[0].values.forEach(row => {
        const name = idxName >= 0 ? String(row[idxName] || '').trim() : '';
        if (name && name !== 'ลูกค้าทั่วไป') {
          upsertCustomer({
            cust_name: name,
            cust_phone: idxPhone >= 0 ? String(row[idxPhone] || '').trim() : '',
            cust_address: idxAddr >= 0 ? String(row[idxAddr] || '').trim() : '',
            cust_tax_id: idxTax >= 0 ? String(row[idxTax] || '').trim() : '',
            nationality: idxNation >= 0 ? String(row[idxNation] || 'ไทย').trim() : 'ไทย',
            occupation: idxOcc >= 0 ? String(row[idxOcc] || '').trim() : ''
          });
          importedCount++;
        }
      });
    }
    oldDb.close();
  } else if (ext === '.csv') {
    const content = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    const lines = content.split(/\r?\n/).filter(l => l.trim() !== '');
    if (lines.length > 1) {
      const parseCsvLine = (line) => {
        const res = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') inQuotes = !inQuotes;
          else if (ch === ',' && !inQuotes) { res.push(cur.trim()); cur = ''; }
          else cur += ch;
        }
        res.push(cur.trim());
        return res;
      };

      const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase());
      const findCol = (keywords) => headers.findIndex(h => keywords.some(k => h.includes(k)));

      const idxName = findCol(['cust_name', 'customer_name', 'name', 'ชื่อ']);
      const idxPhone = findCol(['phone', 'tel', 'เบอร์']);
      const idxAddr = findCol(['address', 'addr', 'ที่อยู่']);
      const idxTax = findCol(['tax', 'id_card', 'citizen', 'ภาษี', 'บัตร']);

      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const name = idxName >= 0 ? (cols[idxName] || '').trim() : (cols[1] || cols[0] || '').trim();
        if (name && name !== 'ลูกค้าทั่วไป') {
          upsertCustomer({
            cust_name: name,
            cust_phone: idxPhone >= 0 ? (cols[idxPhone] || '').trim() : '',
            cust_address: idxAddr >= 0 ? (cols[idxAddr] || '').trim() : '',
            cust_tax_id: idxTax >= 0 ? (cols[idxTax] || '').trim() : ''
          });
          importedCount++;
        }
      }
    }
  }

  return { canceled: false, success: true, importedCount };
});

ipcMain.handle('sync:get-conflicts', () => {
  return getAll("SELECT * FROM audit_events WHERE event_type = 'ROOM_CONFLICT_UNRESOLVED' ORDER BY created_at DESC");
});

ipcMain.handle('sync:resolve-conflict', (event, eventId) => {
  runQuery("UPDATE audit_events SET event_type = 'ROOM_CONFLICT_RESOLVED' WHERE event_id = ?", [eventId]);
  return { success: true };
});
// ================= CUSTOM STANDALONE BILLS (บิลแยกอิสระ นอกระบบบัญชี) =================
ipcMain.handle('custom-bills:get-all', () => {
  return getAll('SELECT * FROM custom_documents ORDER BY id DESC LIMIT 200');
});

ipcMain.handle('custom-bills:save', (event, doc) => {
  let docNumber = (doc.doc_number || '').trim();
  if (!docNumber) {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const lastRow = getOne("SELECT doc_number FROM custom_documents WHERE doc_number LIKE ? ORDER BY id DESC LIMIT 1", [`WN-${ym}-%`]);
    let seq = 1;
    if (lastRow && lastRow.doc_number) {
      const parts = lastRow.doc_number.split('-');
      seq = (parseInt(parts[3], 10) || 0) + 1;
    }
    docNumber = `WN-${ym}-${String(seq).padStart(4, '0')}`;
  }

  if (doc.id) {
    runQuery(
      `UPDATE custom_documents
       SET doc_number = ?, doc_title = ?, doc_date = ?, customer_name = ?, customer_phone = ?,
           customer_tax_id = ?, customer_address = ?, check_in_date = ?, check_out_date = ?,
           nights = ?, items_json = ?, discount_amount = ?, grand_total = ?, extra_remark = ?, staff_name = ?
       WHERE id = ?`,
      [
        docNumber, doc.doc_title || 'ใบเสร็จรับเงิน / RECEIPT', doc.doc_date,
        doc.customer_name, doc.customer_phone || '', doc.customer_tax_id || '',
        doc.customer_address || '', doc.check_in_date || '', doc.check_out_date || '',
        Number(doc.nights || 1), doc.items_json || '[]', Number(doc.discount_amount || 0),
        Number(doc.grand_total || 0), doc.extra_remark || '', doc.staff_name || '', doc.id
      ]
    );
    return { success: true, id: doc.id, doc_number: docNumber };
  } else {
    runQuery(
      `INSERT INTO custom_documents (
        doc_number, doc_title, doc_date, customer_name, customer_phone, customer_tax_id,
        customer_address, check_in_date, check_out_date, nights, items_json,
        discount_amount, grand_total, extra_remark, staff_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        docNumber, doc.doc_title || 'ใบเสร็จรับเงิน / RECEIPT', doc.doc_date,
        doc.customer_name, doc.customer_phone || '', doc.customer_tax_id || '',
        doc.customer_address || '', doc.check_in_date || '', doc.check_out_date || '',
        Number(doc.nights || 1), doc.items_json || '[]', Number(doc.discount_amount || 0),
        Number(doc.grand_total || 0), doc.extra_remark || '', doc.staff_name || ''
      ]
    );
    const ins = getOne('SELECT last_insert_rowid() as id');
    return { success: true, id: ins.id, doc_number: docNumber };
  }
});

ipcMain.handle('custom-bills:delete', (event, id) => {
  runQuery('DELETE FROM custom_documents WHERE id = ?', [id]);
  return { success: true };
});
