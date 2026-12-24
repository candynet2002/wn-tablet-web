let cachedRooms = [];
let cachedBills = [];
let cachedCustomers = [];
let selectedModalRoom = null;
let selectedModalBill = null;
let currentRole = localStorage.getItem('wn_tablet_role') || '';
let currentStaffName = localStorage.getItem('wn_tablet_staff') || '';

const USERS = {
  staff: { pass: '1234', role: 'STAFF', name: 'พนักงานเคาน์เตอร์' },
  ceo: { pass: '9999', role: 'CEO', name: 'คุณยักษ์ (ผู้บริหาร)' }
};

const STATUS_LABELS = {
  AVAILABLE: 'ว่างพร้อมพัก',
  OCCUPIED: 'มีผู้เข้าพัก',
  RESERVED: 'ติดจอง',
  CLEANING: 'รอทำความสะอาด'
};

function getSbConfig() {
  return {
    url: (localStorage.getItem('wn_sb_url') || '').trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, ''),
    key: (localStorage.getItem('wn_sb_key') || '').trim(),
    resortId: (localStorage.getItem('wn_resort_id') || 'WN_SUKHOTHAI').trim()
  };
}

function getHeaders(key) {
  return {
    'apikey': key,
    'Authorization': `Bearer ${key}`,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
  };
}

function getLocalIsoDate(addDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + addDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// จัดการสิทธิ์การเข้าใช้งาน (Staff vs CEO)
function applyRolePermissions() {
  const overlay = document.getElementById('login-overlay');
  if (!currentRole) {
    overlay.classList.remove('hidden');
    return;
  }
  overlay.classList.add('hidden');
  document.getElementById('user-role-badge').textContent = `ผู้ใช้งาน: ${currentStaffName} (${currentRole})`;
  document.getElementById('inp-staff-name').value = currentStaffName;

  const isCeo = currentRole === 'CEO';
  document.getElementById('nav-ceo-btn').classList.toggle('hidden', !isCeo);
  document.getElementById('nav-cfg-btn').classList.toggle('hidden', !isCeo);
}

function switchTab(tabName, btnEl) {
  ['rooms', 'checkin', 'ceo', 'settings'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.add('hidden');
  });
  document.getElementById(`tab-${tabName}`).classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  if (tabName === 'ceo') loadCeoDashboard();
}

// ดึงข้อมูลห้อง 12 ห้อง และรายการบิลที่กำลังเข้าพักจาก Supabase
    const [roomRes, billRes, custRes] = await Promise.all([
      fetch(`${cfg.url}/rest/v1/rooms?resort_id=eq.${encodeURIComponent(cfg.resortId)}&order=room_code.asc`, { headers: getHeaders(cfg.key) }),
      fetch(`${cfg.url}/rest/v1/bookings_bills?resort_id=eq.${encodeURIComponent(cfg.resortId)}&status=eq.ACTIVE&order=local_id.desc`, { headers: getHeaders(cfg.key) }),
      fetch(`${cfg.url}/rest/v1/customers?resort_id=eq.${encodeURIComponent(cfg.resortId)}&order=visit_count.desc&limit=200`, { headers: getHeaders(cfg.key) })
    ]);

    if (!roomRes.ok) throw new Error('ดึงข้อมูลห้องไม่สำเร็จ');
    cachedRooms = await roomRes.json();
    cachedBills = billRes.ok ? await billRes.json() : [];
    cachedCustomers = custRes.ok ? await custRes.json() : [];

    const dl = document.getElementById('cust-history-list');
    if (dl) {
      dl.innerHTML = cachedCustomers.map(c => `<option value="${c.cust_name}">${c.cust_phone || ''}</option>`).join('');
    }

    renderRoomsGrid();
    populateRoomDropdown();
    document.getElementById('last-sync-time').textContent = `อัปเดต: ${new Date().toLocaleTimeString('th-TH')} น.`;
  } catch (err) {
    document.getElementById('last-sync-time').textContent = `❌ ${err.message}`;
  }
}

function renderRoomsGrid() {
  const box = document.getElementById('rooms-container');
  box.innerHTML = cachedRooms.map(r => {
    const st = r.status || 'AVAILABLE';
    const activeBill = cachedBills.find(b => b.room_code === r.room_code);
    const guestHtml = activeBill ? `<div class="room-guest">👤 ${activeBill.customer_name}</div>` : '';
    const isShort = activeBill && (activeBill.doc_number || '').includes('ST');

    return `
      <div class="room-card st-${st}" onclick="openRoomModal('${r.room_code}')">
        <div class="room-code">
          <span>ห้อง ${r.room_code}</span>
          <span style="font-size:12px;font-weight:600;color:#475569;">${Number(r.base_price || 0).toLocaleString()}฿</span>
        </div>
        <div class="room-type">${r.room_type || r.zone || ''}</div>
        ${guestHtml}
        <span class="room-status-pill pill-${st}">${STATUS_LABELS[st] || st}</span>
        ${isShort ? `<div class="timer-tag">⏱️ พักชั่วคราว</div>` : ''}
      </div>
    `;
  }).join('');
}

function populateRoomDropdown() {
  const sel = document.getElementById('inp-room-code');
  const prevVal = sel.value;
  sel.innerHTML = cachedRooms.map(r =>
    `<option value="${r.room_code}" data-price="${r.base_price || 450}">ห้อง ${r.room_code} (${Number(r.base_price || 0).toLocaleString()} บ.) - ${STATUS_LABELS[r.status] || r.status}</option>`
  ).join('');
  if (prevVal) sel.value = prevVal;
}
function onSelectSavedCustomer() {
  const val = document.getElementById('inp-cust-name').value.trim();
  const found = cachedCustomers.find(c => c.cust_name === val);
  if (found && found.cust_phone) {
    document.getElementById('inp-cust-phone').value = found.cust_phone;
  }
}

// คำนวณยอดเงินในฟอร์มเช็กอิน
function onStayModeChange() {
  const mode = document.getElementById('inp-stay-mode').value;
  const isShort = mode === 'SHORT_TIME';
  document.getElementById('wrap-short-hours').style.display = isShort ? 'block' : 'none';
  document.getElementById('wrap-checkin').style.display = isShort ? 'none' : 'block';
  document.getElementById('wrap-checkout').style.display = isShort ? 'none' : 'block';

  const sel = document.getElementById('inp-room-code');
  const opt = sel.selectedOptions[0];
  const basePrice = Number((opt && opt.dataset.price) || 450);
  document.getElementById('inp-room-total').value = isShort ? 250 : basePrice;
  recalcTabletBill();
}

function onRoomSelectChange() {
  const mode = document.getElementById('inp-stay-mode').value;
  if (mode === 'OVERNIGHT') {
    const sel = document.getElementById('inp-room-code');
    const opt = sel.selectedOptions[0];
    if (opt && opt.dataset.price) {
      document.getElementById('inp-room-total').value = opt.dataset.price;
    }
  }
  recalcTabletBill();
}

function recalcTabletBill() {
  const roomTotal = Number(document.getElementById('inp-room-total').value || 0);
  const keyDep = Number(document.getElementById('inp-key-deposit').value || 0);
  let discount = Number(document.getElementById('inp-discount').value || 0);

  // บังคับกติกาส่วนลดพนักงานไม่เกิน 50 บาท/ห้อง
  if (currentRole === 'STAFF' && discount > 50) {
    alert('⚠️ สิทธิ์พนักงานลดราคาได้สูงสุดไม่เกิน 50 บาทต่อห้องครับ');
    discount = 50;
    document.getElementById('inp-discount').value = 50;
  }

  const netPay = Math.max(0, roomTotal + keyDep - discount);
  document.getElementById('inp-paid-amount').value = netPay;
}

// Modal จัดการห้องพัก (เช็กเอาต์คืนกุญแจ / ต่อเวลา / เปิดห้อง)
function openRoomModal(roomCode) {
  selectedModalRoom = cachedRooms.find(r => r.room_code === roomCode);
  if (!selectedModalRoom) return;
  selectedModalBill = cachedBills.find(b => b.room_code === roomCode) || null;

  document.getElementById('modal-room-title').textContent = `ห้องพัก ${selectedModalRoom.room_code} (${selectedModalRoom.zone || ''})`;

  const st = selectedModalRoom.status;
  const isOccupied = st === 'OCCUPIED' || st === 'RESERVED';

  if (selectedModalBill) {
    document.getElementById('modal-room-desc').innerHTML = `
      <b>ผู้เข้าพัก:</b> ${selectedModalBill.customer_name} ${selectedModalBill.customer_phone ? `(${selectedModalBill.customer_phone})` : ''}<br>
      <b>เลขบิล:</b> ${selectedModalBill.doc_number || '-'} | <b>ยอดชำระแล้ว:</b> ${Number(selectedModalBill.paid_amount || 0).toLocaleString()} บาท
    `;
  } else {
    document.getElementById('modal-room-desc').innerHTML = `
      <b>สถานะ:</b> ${STATUS_LABELS[st] || st} | <b>ราคาปกติ:</b> ${Number(selectedModalRoom.base_price || 0).toLocaleString()} บาท/คืน
    `;
  }

  document.getElementById('modal-checkout-box').classList.toggle('hidden', !isOccupied);
  document.getElementById('modal-extend-box').classList.toggle('hidden', st !== 'OCCUPIED');
  document.getElementById('btn-modal-checkin').classList.toggle('hidden', isOccupied);
  document.getElementById('btn-modal-avail').classList.toggle('hidden', st === 'AVAILABLE');

  document.getElementById('room-modal').classList.remove('hidden');
}

function closeRoomModal() {
  document.getElementById('room-modal').classList.add('hidden');
}

function goToCheckinWithRoom() {
  if (!selectedModalRoom) return;
  closeRoomModal();
  switchTab('checkin', document.querySelectorAll('.nav-btn')[1]);
  const sel = document.getElementById('inp-room-code');
  sel.value = selectedModalRoom.room_code;
  onRoomSelectChange();
}

// 1. บันทึกเช็กอิน / จองห้องจากแท็บเล็ต
async function submitTabletBill() {
  const cfg = getSbConfig();
  const roomCode = document.getElementById('inp-room-code').value;
  const custName = document.getElementById('inp-cust-name').value.trim();
  const custPhone = document.getElementById('inp-cust-phone').value.trim();
  const docType = document.getElementById('inp-doc-type').value;
  const stayMode = document.getElementById('inp-stay-mode').value;
  const checkIn = document.getElementById('inp-checkin').value;
  const checkOut = document.getElementById('inp-checkout').value;
  const roomTotal = Number(document.getElementById('inp-room-total').value || 0);
  const keyDeposit = Number(document.getElementById('inp-key-deposit').value || 0);
  const discount = Number(document.getElementById('inp-discount').value || 0);
  const paidAmount = Number(document.getElementById('inp-paid-amount').value || 0);
  const payMethod = document.getElementById('inp-pay-method').value;
  const staffName = document.getElementById('inp-staff-name').value.trim() || currentStaffName;

  if (!custName) return alert('⚠️ กรุณากรอกชื่อลูกค้าก่อนบันทึกครับ');

  const nights = stayMode === 'SHORT_TIME' ? 1 : Math.max(1, Math.round((new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24)));
  const btn = document.getElementById('btn-submit-tablet-bill');
  btn.disabled = true;
  btn.textContent = '⏳ กำลังส่งข้อมูล...';

  try {
    await fetch(`${cfg.url}/rest/v1/tablet_actions`, {
      method: 'POST',
      headers: getHeaders(cfg.key),
      body: JSON.stringify({
        resort_id: cfg.resortId,
        action_type: 'CREATE_BILL',
        payload: {
          doc_type: docType,
          stay_mode: stayMode,
          room_code: roomCode,
          customer_name: custName,
          customer_phone: custPhone,
          check_in_date: checkIn,
          check_out_date: checkOut,
          nights: nights,
          room_rate: Math.round(roomTotal / nights),
          key_deposit: keyDeposit,
          discount_amount: discount,
          grand_total: Math.max(0, roomTotal - discount),
          paid_amount: paidAmount,
          payment_method: payMethod,
          short_hours: Number(document.getElementById('inp-short-hours').value || 3)
        },
        staff_name: staffName,
        status: 'PENDING'
      })
    });

    const nextStatus = docType === 'RECEIPT' ? 'OCCUPIED' : 'RESERVED';
    await fetch(`${cfg.url}/rest/v1/rooms?resort_id=eq.${encodeURIComponent(cfg.resortId)}&room_code=eq.${encodeURIComponent(roomCode)}`, {
      method: 'PATCH',
      headers: getHeaders(cfg.key),
      body: JSON.stringify({ status: nextStatus, updated_at: new Date().toISOString() })
    });

    alert(`✅ เปิดห้อง ${roomCode} (${custName}) เรียบร้อยแล้ว!\nข้อมูลถูกส่งเข้าเครื่องแม่ Windows เพื่อเตรียมพิมพ์บิลทันที`);
    document.getElementById('inp-cust-name').value = '';
    document.getElementById('inp-cust-phone').value = '';
    switchTab('rooms', document.querySelectorAll('.nav-btn')[0]);
    await loadRoomsFromCloud();
  } catch (err) {
    alert('❌ เกิดข้อผิดพลาด: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '📤 บันทึกและส่งเข้าเครื่องหลักทันที';
  }
}

// 2. เช็กเอาต์ & คืนเงินมัดจำกุญแจ
async function submitCheckoutAndReturnKey() {
  if (!selectedModalRoom) return;
  const cfg = getSbConfig();
  const roomCode = selectedModalRoom.room_code;
  const refundAmt = Number(document.getElementById('chkout-refund-amt').value || 0);
  const refundMethod = document.getElementById('chkout-refund-method').value;
  const guestName = (selectedModalBill && selectedModalBill.customer_name) || 'ลูกค้าห้อง ' + roomCode;
  closeRoomModal();

  try {
    await fetch(`${cfg.url}/rest/v1/tablet_actions`, {
      method: 'POST',
      headers: getHeaders(cfg.key),
      body: JSON.stringify({
        resort_id: cfg.resortId,
        action_type: 'CHECKOUT_RETURN_KEY',
        payload: {
          room_code: roomCode,
          customer_name: guestName,
          refund_amount: refundAmt,
          refund_method: refundMethod
        },
        staff_name: currentStaffName,
        status: 'PENDING'
      })
    });

    await fetch(`${cfg.url}/rest/v1/rooms?resort_id=eq.${encodeURIComponent(cfg.resortId)}&room_code=eq.${encodeURIComponent(roomCode)}`, {
      method: 'PATCH',
      headers: getHeaders(cfg.key),
      body: JSON.stringify({ status: 'CLEANING', updated_at: new Date().toISOString() })
    });

    alert(`🔑 เช็กเอาต์ห้อง ${roomCode} และบันทึกคืนมัดจำกุญแจ ${refundAmt.toLocaleString()} บาท เรียบร้อยแล้ว!`);
    await loadRoomsFromCloud();
  } catch (err) {
    alert('❌ เกิดข้อผิดพลาด: ' + err.message);
  }
}

// 3. ต่อเวลาพักชั่วคราวเพิ่ม
async function submitExtendShortTime() {
  if (!selectedModalRoom) return;
  const cfg = getSbConfig();
  const roomCode = selectedModalRoom.room_code;
  const addHours = Number(document.getElementById('ext-hours').value || 1);
  const extFee = Number(document.getElementById('ext-fee').value || 100);
  const guestName = (selectedModalBill && selectedModalBill.customer_name) || 'ลูกค้าห้อง ' + roomCode;
  closeRoomModal();

  try {
    await fetch(`${cfg.url}/rest/v1/tablet_actions`, {
      method: 'POST',
      headers: getHeaders(cfg.key),
      body: JSON.stringify({
        resort_id: cfg.resortId,
        action_type: 'EXTEND_SHORT_TIME',
        payload: {
          room_code: roomCode,
          customer_name: guestName,
          add_hours: addHours,
          extra_fee: extFee
        },
        staff_name: currentStaffName,
        status: 'PENDING'
      })
    });
    alert(`⏱️ บันทึกต่อเวลาห้อง ${roomCode} เพิ่ม ${addHours} ชม. (+${extFee} บาท) ส่งเข้าเครื่องหลักเรียบร้อย!`);
  } catch (err) {
    alert('❌ เกิดข้อผิดพลาด: ' + err.message);
  }
}

// 4. เปลี่ยนสถานะห้อง (เช่น แม่บ้านทำความสะอาดเสร็จ)
async function sendRoomStatus(newStatus) {
  if (!selectedModalRoom) return;
  const cfg = getSbConfig();
  const roomCode = selectedModalRoom.room_code;
  closeRoomModal();

  try {
    await fetch(`${cfg.url}/rest/v1/tablet_actions`, {
      method: 'POST',
      headers: getHeaders(cfg.key),
      body: JSON.stringify({
        resort_id: cfg.resortId,
        action_type: 'UPDATE_ROOM_STATUS',
        payload: { room_code: roomCode, status: newStatus },
        staff_name: currentStaffName,
        status: 'PENDING'
      })
    });

    await fetch(`${cfg.url}/rest/v1/rooms?resort_id=eq.${encodeURIComponent(cfg.resortId)}&room_code=eq.${encodeURIComponent(roomCode)}`, {
      method: 'PATCH',
      headers: getHeaders(cfg.key),
      body: JSON.stringify({ status: newStatus, updated_at: new Date().toISOString() })
    });

    alert(`✅ อัปเดตสถานะห้อง ${roomCode} เป็น "${STATUS_LABELS[newStatus]}" เรียบร้อยแล้ว`);
    await loadRoomsFromCloud();
  } catch (err) {
    alert('❌ เกิดข้อผิดพลาด: ' + err.message);
  }
}

// โหลดยอดขายสำหรับผู้บริหาร (CEO)
async function loadCeoDashboard() {
  const cfg = getSbConfig();
  if (!cfg.url || !cfg.key) return;
  const today = getLocalIsoDate(0);

  try {
    const res = await fetch(`${cfg.url}/rest/v1/cashflow_ledger?resort_id=eq.${encodeURIComponent(cfg.resortId)}&order=local_id.desc&limit=40`, {
      headers: getHeaders(cfg.key)
    });
    const rows = await res.json();

    let cashIn = 0, transferIn = 0;
    rows.forEach(r => {
      if ((r.occurred_at || '').startsWith(today) && r.ledger_status !== 'VOID') {
        const amt = Number(r.amount || 0);
        const signed = r.direction === 'OUT' ? -amt : amt;
        if (r.payment_channel === 'CASH') cashIn += signed;
        else transferIn += signed;
      }
    });

    document.getElementById('ceo-cash').textContent = `${cashIn.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿`;
    document.getElementById('ceo-transfer').textContent = `${transferIn.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿`;
    document.getElementById('ceo-total').textContent = `${(cashIn + transferIn).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿`;

    document.getElementById('ceo-ledger-list').innerHTML = rows.slice(0, 15).map(r => `
      <div style="display:flex;justify-content:space-between;border-bottom:1px solid #e2e8f0;padding:6px 0;">
        <div>
          <b>ห้อง ${r.room_code || '-'}</b> • ${r.counterparty_name || '-'}
          <div style="font-size:11px;color:#64748b;">${(r.occurred_at || '').slice(0, 16)} | ${r.payment_channel === 'CASH' ? 'เงินสด' : 'เงินโอน'}</div>
        </div>
        <div style="font-weight:700;color:${r.direction === 'OUT' ? '#dc2626' : '#166534'};">
          ${r.direction === 'OUT' ? '-' : '+'}${Number(r.amount || 0).toLocaleString()} ฿
        </div>
      </div>
    `).join('') || '<div style="color:#64748b;">ยังไม่มีรายการบัญชีบน Cloud</div>';
  } catch (err) {
    console.error(err);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  applyRolePermissions();

  document.getElementById('btn-do-login').addEventListener('click', () => {
    const u = document.getElementById('login-user').value.trim().toLowerCase();
    const p = document.getElementById('login-pass').value.trim();
    const found = USERS[u];
    if (!found || found.pass !== p) {
      return alert('❌ ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้องครับ');
    }
    currentRole = found.role;
    currentStaffName = found.name;
    localStorage.setItem('wn_tablet_role', currentRole);
    localStorage.setItem('wn_tablet_staff', currentStaffName);
    applyRolePermissions();
    loadRoomsFromCloud();
  });

  document.getElementById('btn-logout').addEventListener('click', () => {
    localStorage.removeItem('wn_tablet_role');
    currentRole = '';
    applyRolePermissions();
  });

  const cfg = getSbConfig();
  document.getElementById('cfg-sb-url').value = cfg.url;
  document.getElementById('cfg-sb-key').value = cfg.key;
  document.getElementById('cfg-resort-id').value = cfg.resortId;

  document.getElementById('inp-checkin').value = getLocalIsoDate(0);
  document.getElementById('inp-checkout').value = getLocalIsoDate(1);

  document.getElementById('btn-save-sb-cfg').addEventListener('click', () => {
    localStorage.setItem('wn_sb_url', document.getElementById('cfg-sb-url').value.trim());
    localStorage.setItem('wn_sb_key', document.getElementById('cfg-sb-key').value.trim());
    localStorage.setItem('wn_resort_id', document.getElementById('cfg-resort-id').value.trim() || 'WN_SUKHOTHAI');
    alert('✅ บันทึกการตั้งค่าเรียบร้อย กำลังเชื่อมต่อข้อมูล...');
    switchTab('rooms', document.querySelectorAll('.nav-btn')[0]);
    loadRoomsFromCloud();
  });

  document.getElementById('btn-refresh-cloud').addEventListener('click', loadRoomsFromCloud);
  document.getElementById('btn-submit-tablet-bill').addEventListener('click', submitTabletBill);

  if (currentRole) loadRoomsFromCloud();
  setInterval(() => { if (currentRole) loadRoomsFromCloud(); }, 20000);
});
