// ================= WEB-BRIDGE.JS (รวมศูนย์ตัวแปร 100% รองรับ Desktop & Online Cloud) =================
(function () {
  if (window.wnApi) return;

  function getSbCfg() {
    return {
      url: (localStorage.getItem('wn_sb_url') || '').trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, ''),
      key: (localStorage.getItem('wn_sb_key') || '').trim(),
      resortId: (localStorage.getItem('wn_resort_id') || '').trim()
    };
  }

  function sbHeaders(key) {
    return {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation'
    };
  }

  function hotelBusinessDateIso(dateObj = new Date()) {
    const shifted = new Date(dateObj.getTime() - 6 * 60 * 60 * 1000);
    return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}-${String(shifted.getDate()).padStart(2, '0')}`;
  }

  function getActiveStaffName(fallback = 'Tablet') {
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.full_name) {
      return currentUser.full_name;
    }
    return fallback;
  }

  async function sbGet(path) {
    const cfg = getSbCfg();
    if (!cfg.url || !cfg.key || !cfg.resortId) return [];
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(`${cfg.url}/rest/v1/${path}${sep}resort_id=eq.${encodeURIComponent(cfg.resortId)}`, {
      headers: sbHeaders(cfg.key)
    });
    return res.ok ? await res.json() : [];
  }

  async function resolveRoomCode(roomsCache, payload = {}) {
    if (payload.room_code) return String(payload.room_code).trim();
    const targetId = payload.room_id ?? payload.roomId ?? payload.bill_id ?? payload.billId;
    const list = Array.isArray(roomsCache) ? roomsCache : await sbGet('rooms?order=room_code.asc');
    if (!list || list.length === 0) return '';
    if (targetId !== undefined && targetId !== null) {
      const found = list.find((r, idx) =>
        String(r.id) === String(targetId) ||
        String(r.local_id) === String(targetId) ||
        String(idx + 1) === String(targetId)
      );
      if (found && found.room_code) return found.room_code;
    }
    return '';
  }

  async function queueTabletAction(actionType, payload, staffName = getActiveStaffName('Tablet')) {
    const cfg = getSbCfg();
    if (!cfg.url || !cfg.key || !cfg.resortId) {
      throw new Error('ยังไม่ได้ตั้งค่า Supabase URL, Anon Key หรือ Resort ID ในหน้าต่างตั้งค่า Cloud');
    }
    const enrichedPayload = {
      ...payload,
      room_code: payload.room_code || '',
      client_timestamp: new Date().toISOString()
    };
    const res = await fetch(`${cfg.url}/rest/v1/tablet_actions`, {
      method: 'POST',
      headers: sbHeaders(cfg.key),
      body: JSON.stringify({
        resort_id: cfg.resortId,
        action_type: actionType,
        payload: enrichedPayload,
        staff_name: staffName,
        status: 'PENDING'
      })
    });
    if (!res.ok) throw new Error(await res.text());
    return await res.json();
  }

  async function patchRoomCloud(roomCode, status) {
    const cfg = getSbCfg();
    if (!cfg.url || !cfg.key || !cfg.resortId || !roomCode) return;
    await fetch(`${cfg.url}/rest/v1/rooms?resort_id=eq.${encodeURIComponent(cfg.resortId)}&room_code=eq.${encodeURIComponent(roomCode)}`, {
      method: 'PATCH',
      headers: sbHeaders(cfg.key),
      body: JSON.stringify({ status, updated_at: new Date().toISOString() })
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    const cfg = getSbCfg();
    if (cfg.url && cfg.key && cfg.resortId) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = '☁️ ตั้งค่า Cloud';
    btn.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:9998;background:#0f766e;color:#fff;border:none;border-radius:20px;padding:7px 14px;font-size:12px;font-weight:700;box-shadow:0 3px 10px rgba(0,0,0,0.3);cursor:pointer;';

    const modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.65);display:none;align-items:center;justify-content:center;z-index:9999;padding:16px;';
    modal.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:20px;width:100%;max-width:440px;box-shadow:0 10px 25px rgba(0,0,0,0.3);font-family:sans-serif;">
        <h3 style="color:#064e3b;margin:0 0 12px 0;font-size:16px;">☁️ ตั้งค่าเชื่อมต่อ Supabase Cloud</h3>
        <div style="margin-bottom:10px;">
          <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">1. Supabase Project URL:</label>
          <input type="text" id="wb-inp-url" placeholder="https://supabase.co" style="width:100%;padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:8px;box-sizing:border-box;" />
        </div>
        <div style="margin-bottom:10px;">
          <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">2. Supabase Anon Public Key:</label>
          <input type="text" id="wb-inp-key" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." style="width:100%;padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:8px;box-sizing:border-box;" />
        </div>
        <div style="margin-bottom:14px;">
          <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">3. รหัสสาขา (Resort ID):</label>
          <input type="text" id="wb-inp-resort" placeholder="เช่น RESORT_01" style="width:100%;padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:8px;box-sizing:border-box;" />
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" id="wb-btn-close" style="padding:8px 14px;border:none;border-radius:8px;background:#e2e8f0;font-weight:700;cursor:pointer;">ปิด</button>
          <button type="button" id="wb-btn-save" style="padding:8px 18px;border:none;border-radius:8px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">💾 บันทึกการเชื่อมต่อ</button>
        </div>
      </div>
    `;

    document.body.appendChild(btn);
    document.body.appendChild(modal);

    const openModal = () => {
      const curCfg = getSbCfg();
      document.getElementById('wb-inp-url').value = curCfg.url;
      document.getElementById('wb-inp-key').value = curCfg.key;
      document.getElementById('wb-inp-resort').value = curCfg.resortId;
      modal.style.display = 'flex';
    };

    btn.onclick = openModal;
    document.getElementById('wb-btn-close').onclick = () => { modal.style.display = 'none'; };
    document.getElementById('wb-btn-save').onclick = () => {
      const urlVal = document.getElementById('wb-inp-url').value.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
      const keyVal = document.getElementById('wb-inp-key').value.trim();
      const resortVal = document.getElementById('wb-inp-resort').value.trim();
      if (!urlVal || !keyVal || !resortVal) {
        alert('กรุณากรอก Supabase URL, Anon Key และ Resort ID ให้ครบถ้วน');
        return;
      }
      localStorage.setItem('wn_sb_url', urlVal);
      localStorage.setItem('wn_sb_key', keyVal);
      localStorage.setItem('wn_resort_id', resortVal);
      alert('✅ บันทึกการตั้งค่า Cloud เรียบร้อย กำลังรีโหลดหน้าจอ...');
      location.reload();
    };

    openModal();
  });

  window.wnApi = {
    getSystemInfo: async () => {
      const cfg = getSbCfg();
      let cloudSettings = {};
      try {
        const rows = await sbGet('resort_settings?limit=1');
        if (rows[0] && rows[0].settings_json) {
          cloudSettings = typeof rows[0].settings_json === 'string'
            ? JSON.parse(rows[0].settings_json)
            : rows[0].settings_json;
        }
      } catch (e) {}

      return {
        dbPath: 'Supabase Cloud (Online Mode)',
        attachmentsDir: '',
        settings: {
          resort_id: cfg.resortId,
          resort_name_th: cloudSettings.resort_name_th || localStorage.getItem('wn_resort_name_th') || '',
          resort_name_en: cloudSettings.resort_name_en || localStorage.getItem('wn_resort_name_en') || '',
          resort_address: cloudSettings.resort_address || localStorage.getItem('wn_resort_address') || '',
          resort_phone: cloudSettings.resort_phone || localStorage.getItem('wn_resort_phone') || '',
          resort_tax_id: cloudSettings.resort_tax_id || localStorage.getItem('wn_resort_tax_id') || '',
          resort_logo_data: cloudSettings.resort_logo_data || localStorage.getItem('wn_resort_logo_data') || '',
          resort_bill_logo_data: cloudSettings.resort_bill_logo_data || localStorage.getItem('wn_resort_bill_logo_data') || '',
          theme_color: localStorage.getItem('wn_theme_color') || 'emerald',
          ui_style: localStorage.getItem('wn_ui_style') || 'style.css',
          default_opening_cash: cloudSettings.default_opening_cash || '1000',
          standard_checkout_time: cloudSettings.standard_checkout_time || localStorage.getItem('wn_standard_checkout_time') || '12:00',
          checkout_warn_minutes: cloudSettings.checkout_warn_minutes || '30',
          short_time_hours: cloudSettings.short_time_hours || '2',
          default_key_deposit: cloudSettings.default_key_deposit || '100',
          resort_qr_data: cloudSettings.resort_qr_data || '',
          bank_name: cloudSettings.bank_name || '',
          bank_account_no: cloudSettings.bank_account_no || '',
          bank_account_name: cloudSettings.bank_account_name || '',
          supabase_url: cfg.url,
          supabase_anon_key: cfg.key
        },
        modules: [
          { module_code: 'ADDON_ONLINE_SYNC', module_name: 'ซิงค์ฐานข้อมูล Cloud & Tablet ออนไลน์', is_enabled: 1 }
        ]
      };
    },

    getStyleFiles: async () => {
      const fallback = [{ fileName: 'style.css', label: '1. มาตรฐาน (Default)' }];
      try {
        const ghHost = 'api.' + 'github.com';
        const apiUrl = (localStorage.getItem('wn_styles_api_url') || '').trim()
          || `https://${ghHost}/repos/candynet2002/wn-tablet-web/contents`;

        const res = await fetch(apiUrl);
        if (!res.ok) return fallback;

        const files = await res.json();
        const styleFiles = files
          .filter(f => f && f.name && /^style.*\.css$/i.test(f.name))
          .sort((a, b) => a.name.localeCompare(b.name));

        if (styleFiles.length === 0) return fallback;

        const defaultLabels = {
          'style.css': '1. มาตรฐาน (Default)',
          'style002.css': '2. Apple MacBook',
          'style003.css': '3. ผลึกแก้วโค้งมน 3D'
        };

        return styleFiles.map((f, idx) => {
          const fname = f.name;
          const cleanName = fname.replace(/^style\d*/i, '').replace(/\.css$/i, '');
          const autoLabel = defaultLabels[fname] || `${idx + 1}. ${cleanName || fname.replace(/\.css$/i, '')}`;
          return { fileName: fname, label: autoLabel };
        });
      } catch (e) {
        console.error('Fetch styles error:', e);
        return fallback;
      }
    },

    updateSettings: async (updates) => {
      if (updates.theme_color) localStorage.setItem('wn_theme_color', updates.theme_color);
      if (updates.ui_style) localStorage.setItem('wn_ui_style', updates.ui_style);
      if (updates.supabase_url !== undefined) localStorage.setItem('wn_sb_url', String(updates.supabase_url).trim());
      if (updates.supabase_anon_key !== undefined) localStorage.setItem('wn_sb_key', String(updates.supabase_anon_key).trim());
      if (updates.resort_id !== undefined) localStorage.setItem('wn_resort_id', String(updates.resort_id).trim());
      if (updates.resort_name_th !== undefined) localStorage.setItem('wn_resort_name_th', String(updates.resort_name_th));
      if (updates.resort_name_en !== undefined) localStorage.setItem('wn_resort_name_en', String(updates.resort_name_en));
      return { success: true };
    },

    login: async ({ username, password }) => {
      const cfg = getSbCfg();
      if (!cfg.url || !cfg.key || !cfg.resortId) {
        return { success: false, message: 'กรุณากดปุ่ม ☁️ ตั้งค่า Cloud มุมขวาล่างและกรอก Resort ID ก่อนเข้าสู่ระบบ' };
      }

      const users = await sbGet(`users?username=eq.${encodeURIComponent(username.trim())}`);
      if (!users || users.length === 0) {
        return { success: false, message: 'ไม่พบชื่อผู้ใช้งานนี้ในระบบ (กรุณากดซิงก์ข้อมูลที่เครื่องแม่ก่อน)' };
      }

      const u = users[0];
      if (Number(u.is_active) !== 1) {
        return { success: false, message: 'บัญชีผู้ใช้งานนี้ถูกปิดการใช้งานแล้ว กรุณาติดต่อผู้ดูแลระบบ' };
      }
      if (u.password_hash !== password) {
        return { success: false, message: 'รหัสผ่านไม่ถูกต้อง' };
      }

      const now = new Date();
      const curMins = now.getHours() * 60 + now.getMinutes();
      const defaultShiftCode = (curMins >= 450 && curMins < 1020) ? 'DAY' : 'NIGHT';
      const shifts = await sbGet('shifts?status=eq.OPEN&order=local_id.desc&limit=1');
      const s0 = shifts[0];
      const activeShift = s0
        ? {
            id: s0.local_id || s0.id,
            local_id: s0.local_id || s0.id,
            shift_code: s0.shift_code || defaultShiftCode,
            business_date: s0.business_date || hotelBusinessDateIso(now),
            staff_name: s0.staff_name || u.full_name,
            active_holder_name: s0.active_holder_name || s0.staff_name || u.full_name,
            opening_cash: Number(s0.opening_cash || 1000),
            status: 'OPEN'
          }
        : {
            id: 0,
            local_id: 0,
            shift_code: defaultShiftCode,
            business_date: hotelBusinessDateIso(now),
            staff_name: u.full_name,
            active_holder_name: u.full_name,
            opening_cash: 1000,
            status: 'OPEN'
          };

      return {
        success: true,
        user: { id: u.id, username: u.username, full_name: u.full_name, role: u.role },
        activeShift,
        handoverRequired: null
      };
    },

    getAllRooms: async () => {
      const todayBiz = hotelBusinessDateIso();
      const [rooms, bills] = await Promise.all([
        sbGet('rooms?order=room_code.asc'),
        sbGet('bookings_bills?status=eq.ACTIVE&order=local_id.desc')
      ]);
      return rooms.map((r, idx) => {
        const roomBills = bills.filter(x => x.room_code === r.room_code && (x.checkin_date || '').slice(0, 10) <= todayBiz);
        const isBookingBill = (x) => (x.doc_type === 'BOOKING') || (x.doc_number || '').startsWith('WB-');
        const b = roomBills.find(x => !isBookingBill(x)) || roomBills[0] || null;
        const rid = r.id || idx + 1;
        const docType = b ? (isBookingBill(b) ? 'BOOKING' : 'RECEIPT') : null;
        const stdOut = localStorage.getItem('wn_standard_checkout_time') || '12:00';
        const displayStatus = (r.status || 'AVAILABLE').trim();

        return {
          id: rid,
          room_id: rid,
          room_code: r.room_code,
          zone: r.zone || '',
          room_type: r.room_type || '',
          price_per_night: Number(r.base_price || 450),
          price_weekend: Number(r.base_price || 450),
          price_short_time: 250,
          is_active: 1,
          status: displayStatus,
          active_bill_id: b ? (b.local_id || b.id || 1) : null,
          active_doc_number: b ? (b.doc_number || '') : '',
          active_doc_type: docType,
          active_customer_name: b ? (b.customer_name || '') : '',
          active_customer_phone: b ? (b.customer_phone || '') : '',
          active_check_in: b ? (b.checkin_date || '') : '',
          active_check_out: b ? (b.checkout_date || '') : '',
          active_expected_checkout_at: b ? (b.expected_checkout_at || `${b.checkout_date || ''} ${stdOut}:00`) : null,
          active_stay_mode: b ? (b.stay_mode || 'OVERNIGHT') : 'OVERNIGHT',
          active_grand_total: b ? Number(b.total_amount || 0) : 0,
          active_paid_amount: b ? Number(b.paid_amount || 0) : 0,
          active_key_deposit: b ? Number(b.deposit_amount || 0) : 0
        };
      });
    },

    getUpcomingBookings: async () => {
      const bills = await sbGet('bookings_bills?status=eq.ACTIVE&order=checkin_date.asc');
      return bills
        .filter(b => b.doc_type === 'BOOKING' || (b.doc_number || '').startsWith('WB-'))
        .map(b => ({
          ...b,
          id: b.local_id || b.id,
          check_in_date: b.checkin_date || '',
          check_out_date: b.checkout_date || '',
          grand_total: Number(b.total_amount || 0),
          paid_amount: Number(b.paid_amount || 0)
        }));
    },

    saveRoom: async () => ({ success: true }),
    deleteRoom: async () => ({ success: true }),

    updateRoomStatus: async (payload = {}) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const roomCode = await resolveRoomCode(rooms, payload);
      await queueTabletAction('UPDATE_ROOM_STATUS', { ...payload, room_code: roomCode });
      if (roomCode && payload.status) await patchRoomCloud(roomCode, payload.status);
      return { success: true };
    },

    payRemainingBalance: async (payload = {}) => {
      const cfg = getSbCfg();
      if (!cfg.url || !cfg.key || !cfg.resortId) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase Cloud');
      }

      const amount = Number(payload.amount || 0);
      if (isNaN(amount) || amount <= 0) {
        return { success: false, message: 'จำนวนเงินที่รับชำระต้องมากกว่า 0' };
      }

      const paymentMethod = (payload.paymentMethod || payload.payment_method || 'CASH').toUpperCase() === 'TRANSFER' ? 'TRANSFER' : 'CASH';
      const rooms = await sbGet('rooms?order=room_code.asc');
      const roomCode = await resolveRoomCode(rooms, payload);
      const billId = payload.billId ?? payload.bill_id;

      let targetBill = null;
      if (billId !== undefined && billId !== null) {
        const byLocal = await sbGet(`bookings_bills?local_id=eq.${encodeURIComponent(billId)}&limit=1`);
        targetBill = byLocal[0] || null;
        if (!targetBill) {
          const byId = await sbGet(`bookings_bills?id=eq.${encodeURIComponent(billId)}&limit=1`);
          targetBill = byId[0] || null;
        }
      }
      if (!targetBill && roomCode) {
        const byRoom = await sbGet(`bookings_bills?room_code=eq.${encodeURIComponent(roomCode)}&status=eq.ACTIVE&order=local_id.desc&limit=1`);
        targetBill = byRoom[0] || null;
      }

      const curPaid = Number(targetBill?.paid_amount ?? payload.currentPaidAmount ?? 0);
      const newPaidAmount = curPaid + amount;
      const totalAmount = Number(targetBill?.total_amount ?? payload.totalAmount ?? 0);
      const staffName = payload.staffName || getActiveStaffName('Tablet');

      await queueTabletAction('PAY_REMAINING', {
        ...payload,
        room_code: roomCode || targetBill?.room_code || '',
        bill_id: targetBill?.local_id ?? billId ?? null,
        amount,
        payment_method: paymentMethod,
        staff_name: staffName
      }, staffName);

      if (targetBill) {
        const filterCol = targetBill.local_id !== undefined && targetBill.local_id !== null
          ? `local_id=eq.${encodeURIComponent(targetBill.local_id)}`
          : `id=eq.${encodeURIComponent(targetBill.id)}`;

        await fetch(
          `${cfg.url}/rest/v1/bookings_bills?resort_id=eq.${encodeURIComponent(cfg.resortId)}&${filterCol}`,
          {
            method: 'PATCH',
            headers: sbHeaders(cfg.key),
            body: JSON.stringify({
              paid_amount: newPaidAmount,
              payment_method: paymentMethod,
              updated_at: new Date().toISOString()
            })
          }
        );
      }

      return {
        success: true,
        paid_amount: newPaidAmount,
        remaining: Math.max(0, totalAmount - newPaidAmount)
      };
    },

    getAllAddons: async () => [
      { id: 1, name: 'เตียงเสริม (Extra Bed)', price: 150, is_active: 1 },
      { id: 2, name: 'น้ำแข็ง / น้ำดื่มชุด', price: 30, is_active: 1 },
      { id: 3, name: 'ค่าปรับเช็กเอาต์เกินเวลา', price: 100, is_active: 1 }
    ],

    selectAndCopySlip: async () => ({ canceled: true }),

    createBill: async (data = {}) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const roomCode = await resolveRoomCode(rooms, data);
      await queueTabletAction('CREATE_BILL', { ...data, room_code: roomCode });
      if (roomCode) {
        await patchRoomCloud(roomCode, data.doc_type === 'RECEIPT' ? 'OCCUPIED' : 'RESERVED');
      }
      return { success: true, billId: Date.now(), docNumber: (data.doc_type === 'BOOKING' ? 'WB-' : 'WN-') + 'TAB' };
    },

    createMultiBill: async (data = {}) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const items = data.rooms || data.items || [];
      const enrichedItems = await Promise.all(
        items.map(async (it) => ({ ...it, room_code: await resolveRoomCode(rooms, it) }))
      );
      if (enrichedItems.some(it => !it.room_code)) {
        return { success: false, message: 'ไม่พบรหัสห้องบางรายการ กรุณารีเฟรชผังห้องแล้วลองใหม่' };
      }
      await queueTabletAction('CREATE_MULTI_BILL', { ...data, items: enrichedItems }, getActiveStaffName('Tablet'));
      for (const it of enrichedItems) {
        if (it.room_code) {
          await patchRoomCloud(it.room_code, data.doc_type === 'RECEIPT' ? 'OCCUPIED' : 'RESERVED');
        }
      }
      return { success: true, billIds: [Date.now()] };
    },

    checkinBill: async (payload = {}) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const roomCode = await resolveRoomCode(rooms, payload);
      const enriched = {
        ...payload,
        room_code: roomCode,
        bill_id: payload.bill_id ?? payload.billId ?? null,
        paid_amount: Number(payload.paid_amount ?? payload.paidAmount ?? 0),
        payment_method: payload.payment_method || payload.paymentMethod || 'CASH'
      };
      await queueTabletAction('CHECKIN_BOOKING', enriched);
      if (roomCode) await patchRoomCloud(roomCode, 'OCCUPIED');
      return { success: true };
    },

    cancelBookingBill: async (payload = {}) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const roomCode = await resolveRoomCode(rooms, payload);
      await queueTabletAction('CANCEL_BOOKING', {
        ...payload,
        room_code: roomCode,
        bill_id: payload.bill_id ?? payload.billId ?? null
      });
      if (roomCode) await patchRoomCloud(roomCode, 'AVAILABLE');
      return { success: true };
    },

    checkoutBill: async (payload = {}) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const roomCode = await resolveRoomCode(rooms, payload);
      const enriched = {
        ...payload,
        room_code: roomCode,
        bill_id: payload.bill_id ?? payload.billId ?? null,
        refund_amount: Number(payload.refund_amount ?? payload.keyDepositRefund ?? 0),
        refund_method: payload.refund_method || 'CASH'
      };
      await queueTabletAction('CHECKOUT_RETURN_KEY', enriched);
      if (roomCode) await patchRoomCloud(roomCode, 'CLEANING');
      return { success: true };
    },

    checkoutDetailedBill: async (payload = {}) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const roomCode = await resolveRoomCode(rooms, payload);
      await queueTabletAction('CHECKOUT_RETURN_KEY', {
        ...payload,
        room_code: roomCode,
        bill_id: payload.bill_id ?? payload.billId ?? null,
        overtime_fee: Number(payload.overtime_fee ?? payload.overtimeFee ?? 0),
        overtime_pay_method: payload.overtime_pay_method || payload.overtimePayMethod || 'CASH',
        refund_amount: Number(payload.keyDepositRefund ?? payload.refund_amount ?? 0),
        refund_method: payload.refund_method || 'CASH'
      });
      if (roomCode) await patchRoomCloud(roomCode, 'CLEANING');
      return { success: true };
    },

    extendStayBill: async (payload = {}) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const roomCode = await resolveRoomCode(rooms, payload);
      const mode = payload.mode || (payload.extra_nights || payload.extraNights ? 'NIGHTS' : 'HOURS');
      await queueTabletAction('EXTEND_STAY', {
        ...payload,
        room_code: roomCode,
        bill_id: payload.bill_id ?? payload.billId ?? null,
        mode,
        extra_hours: Number(payload.extra_hours ?? payload.extraHours ?? payload.add_hours ?? 0),
        extra_nights: Number(payload.extra_nights ?? payload.extraNights ?? 0),
        extra_fee: Number(payload.extra_fee ?? payload.extraCharge ?? payload.extra_charge ?? 0),
        payment_method: payload.payment_method || payload.paymentMethod || 'CASH'
      });
      return { success: true };
    },

    addKeyDepositBill: async (payload = {}) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const roomCode = await resolveRoomCode(rooms, payload);
      await queueTabletAction('ADD_KEY_DEPOSIT', {
        ...payload,
        room_code: roomCode,
        bill_id: payload.bill_id ?? payload.billId ?? null,
        amount: Number(payload.amount ?? payload.deposit_amount ?? payload.keyDepositAmount ?? 0),
        payment_method: payload.payment_method || payload.paymentMethod || 'CASH'
      });
      return { success: true };
    },

    lockAndPrintBill: async (billId) => {
      const bills = await sbGet(`bookings_bills?local_id=eq.${billId}&limit=1`);
      const b = bills[0];
      if (!b) return { success: false };
      return {
        success: true,
        docNumber: b.doc_number || '-',
        bill: {
          ...b,
          id: b.local_id || b.id,
          check_in_date: b.checkin_date || b.check_in_date || '',
          check_out_date: b.checkout_date || b.check_out_date || '',
          grand_total: Number(b.total_amount || b.grand_total || 0),
          paid_amount: Number(b.paid_amount || 0),
          doc_type: (b.doc_number || '').startsWith('WB-') ? 'BOOKING' : 'RECEIPT',
          nights: 1,
          room_rate: Number(b.total_amount || 0)
        }
      };
    },
    lockAndPrintGroupBill: async () => ({ success: true }),
    printHtmlA5: async () => { window.print(); return { success: true }; },

    getCurrentShiftSummary: async (shiftId) => {
      const [shifts, ledger, allBills] = await Promise.all([
        sbGet('shifts?order=local_id.desc&limit=10'),
        sbGet('cashflow_ledger?order=local_id.desc&limit=150'),
        sbGet('bookings_bills?order=local_id.desc&limit=100')
      ]);

      const foundShift = shifts.find(s => Number(s.local_id) === Number(shiftId))
        || shifts.find(s => s.status === 'OPEN')
        || shifts[0];

      if (!foundShift) {
        return { shift: null, totals: {}, ledgerTotals: null, bills: [] };
      }

      const realShiftId = Number(foundShift.local_id || foundShift.id);
      const shift = {
        ...foundShift,
        id: realShiftId,
        local_id: realShiftId,
        opening_cash: Number(foundShift.opening_cash || 1000)
      };

      const shiftBills = allBills
        .filter(b => Number(b.shift_id) === realShiftId && b.status !== 'CANCELLED')
        .map(b => ({
          ...b,
          id: b.local_id || b.id,
          grand_total: Number(b.total_amount || b.grand_total || 0),
          paid_amount: Number(b.paid_amount || 0)
        }));

      const shiftLedger = ledger.filter(
        l => Number(l.shift_id) === realShiftId && l.ledger_status !== 'VOIDED' && l.ledger_status !== 'VOID'
      );

      let cashIn = 0, cashOut = 0, transferIn = 0, transferOut = 0;
      shiftLedger.forEach(l => {
        const amt = Number(l.amount || 0);
        if (l.payment_channel === 'CASH') {
          if (l.direction === 'OUT') cashOut += amt; else cashIn += amt;
        } else if (l.payment_channel === 'TRANSFER') {
          if (l.direction === 'OUT') transferOut += amt; else transferIn += amt;
        }
      });

      const totals = {
        total_cash: cashIn,
        total_transfer: transferIn,
        total_bills: shiftBills.length
      };

      const ledgerTotals = {
        ledger_cash_in: cashIn,
        ledger_cash_out: cashOut,
        ledger_transfer_in: transferIn,
        ledger_transfer_out: transferOut
      };

      const openingCash = Number(shift.opening_cash || 1000);
      const standardFloat = 1000;
      const netCashFlow = cashIn - cashOut;
      const expectedDrawerCash = openingCash + netCashFlow;
      const cashToClearToOwner = Math.max(0, expectedDrawerCash - standardFloat);

      return {
        shift,
        totals,
        ledgerTotals,
        openingCash,
        standardFloat,
        netCashFlow,
        expectedDrawerCash,
        cashToClearToOwner,
        bills: shiftBills
      };
    },

    getShiftReportHistory: async ({ businessDate, shiftCode = 'ALL' }) => {
      const targetDate = businessDate || hotelBusinessDateIso();
      let shiftQuery = `shifts?business_date=eq.${encodeURIComponent(targetDate)}&order=local_id.asc`;
      if (shiftCode && shiftCode !== 'ALL') {
        shiftQuery += `&shift_code=eq.${encodeURIComponent(shiftCode)}`;
      }

      const [rawShifts, allLedger] = await Promise.all([
        sbGet(shiftQuery),
        sbGet('cashflow_ledger?order=local_id.asc&limit=300')
      ]);

      const shifts = rawShifts.map(s => ({
        ...s,
        id: Number(s.local_id || s.id),
        local_id: Number(s.local_id || s.id),
        opening_cash: Number(s.opening_cash || 1000)
      }));

      const shiftIds = shifts.map(s => s.id);
      if (shiftIds.length === 0) {
        return {
          shifts: [],
          summary: { cash_in: 0, cash_out: 0, net_cash: 0, transfer_in: 0, transfer_out: 0, net_transfer: 0, grand_net: 0 },
          byStaff: [],
          handovers: [],
          transactions: []
        };
      }

      const transactions = allLedger.filter(
        l => shiftIds.includes(Number(l.shift_id)) && l.ledger_status !== 'VOIDED' && l.ledger_status !== 'VOID'
      );

      let cashIn = 0, cashOut = 0, transferIn = 0, transferOut = 0;
      const staffMap = {};

      transactions.forEach(tx => {
        const amt = Number(tx.amount || 0);
        const sName = tx.staff_name || 'ไม่ระบุผู้ทำรายการ';
        if (!staffMap[sName]) {
          staffMap[sName] = { staff_name: sName, tx_count: 0, cash_in: 0, cash_out: 0, transfer_in: 0, transfer_out: 0, net_total: 0 };
        }
        staffMap[sName].tx_count += 1;

        if (tx.payment_channel === 'CASH') {
          if (tx.direction === 'OUT') {
            cashOut += amt;
            staffMap[sName].cash_out += amt;
            staffMap[sName].net_total -= amt;
          } else {
            cashIn += amt;
            staffMap[sName].cash_in += amt;
            staffMap[sName].net_total += amt;
          }
        } else if (tx.payment_channel === 'TRANSFER') {
          if (tx.direction === 'OUT') {
            transferOut += amt;
            staffMap[sName].transfer_out += amt;
            staffMap[sName].net_total -= amt;
          } else {
            transferIn += amt;
            staffMap[sName].transfer_in += amt;
            staffMap[sName].net_total += amt;
          }
        }
      });

      const netCash = cashIn - cashOut;
      const netTransfer = transferIn - transferOut;

      return {
        shifts,
        summary: {
          cash_in: cashIn,
          cash_out: cashOut,
          net_cash: netCash,
          transfer_in: transferIn,
          transfer_out: transferOut,
          net_transfer: netTransfer,
          grand_net: netCash + netTransfer
        },
        byStaff: Object.values(staffMap),
        handovers: [],
        transactions
      };
    },

    closeShift: async () => ({ success: false, message: 'กรุณากดปิดรอบปฏิบัติงานและนับเงินสดที่เครื่องแม่หน้าเคาน์เตอร์ครับ' }),
    confirmDrawerHandover: async () => ({ success: false, message: 'กรุณายืนยันส่งมอบลิ้นชักที่เครื่องแม่หน้าเคาน์เตอร์ครับ' }),
    backupDatabase: async () => ({ success: false }),
    restoreDatabase: async () => ({ success: false }),

    getRr3List: async ({ startDate, endDate }) => {
      const bills = await sbGet('bookings_bills?order=local_id.desc&limit=300');
      return bills
        .filter(b => {
          if (b.status === 'CANCELLED') return false;
          const d = (b.checkin_date || '').slice(0, 10);
          if (startDate && endDate) return d >= startDate && d <= endDate;
          return true;
        })
        .map(b => ({
          ...b,
          id: b.local_id || b.id,
          check_in_date: b.checkin_date || '',
          check_out_date: b.checkout_date || '',
          grand_total: Number(b.total_amount || 0),
          paid_amount: Number(b.paid_amount || 0),
          doc_type: (b.doc_number || '').startsWith('WB-') ? 'BOOKING' : 'RECEIPT',
          nights: 1,
          room_rate: Number(b.total_amount || 0)
        }));
    },

    getAllDocuments: async ({ startDate, endDate }) => {
      const bills = await sbGet('bookings_bills?order=local_id.desc&limit=300');
      const inSystem = bills
        .filter(b => {
          const d = (b.checkin_date || '').slice(0, 10);
          if (startDate && endDate) return d >= startDate && d <= endDate;
          return true;
        })
        .map(b => ({
          ...b,
          id: b.local_id || b.id,
          check_in_date: b.checkin_date || '',
          check_out_date: b.checkout_date || '',
          grand_total: Number(b.total_amount || 0),
          paid_amount: Number(b.paid_amount || 0),
          doc_type: b.doc_type || ((b.doc_number || '').startsWith('WB-') ? 'BOOKING' : 'RECEIPT'),
          nights: 1,
          room_rate: Number(b.total_amount || 0)
        }));
      const rawCustom = await sbGet('custom_documents?order=local_id.desc&limit=200');
      const customDocs = rawCustom
        .filter(c => {
          const d = (c.doc_date || '').slice(0, 10);
          if (startDate && endDate && d) return d >= startDate && d <= endDate;
          return true;
        })
        .map(c => ({ ...c, id: c.local_id || c.id }));
      return { inSystem, customDocs };
    },

    saveAddon: async () => ({ success: true }),
    deleteAddon: async () => ({ success: true }),

    getAllUsers: async () => {
      const list = await sbGet('users?order=id.asc');
      return list.map((u, idx) => ({ ...u, id: u.id || idx + 1 }));
    },

    saveUser: async (data) => {
      const cfg = getSbCfg();
      if (!cfg.url || !cfg.key || !cfg.resortId) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase Cloud');
      const isActive = data.is_active !== undefined ? Number(data.is_active) : 1;

      const upsertObj = {
        resort_id: cfg.resortId,
        username: data.username.trim(),
        full_name: data.full_name.trim(),
        role: data.role || 'STAFF',
        is_active: isActive,
        updated_at: new Date().toISOString()
      };
      if (data.password) upsertObj.password_hash = data.password;
      else if (!data.id) upsertObj.password_hash = '1234';

      await fetch(`${cfg.url}/rest/v1/users?on_conflict=resort_id,username`, {
        method: 'POST',
        headers: { ...sbHeaders(cfg.key), 'Prefer': 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify([upsertObj])
      });

      await queueTabletAction('SAVE_USER', data);
      return { success: true };
    },

    searchCustomers: async (keyword) => {
      const kw = (keyword || '').trim();
      if (!kw) return [];
      const q = encodeURIComponent(`%${kw}%`);
      const found = await sbGet(`customers?or=(cust_name.ilike.${q},cust_phone.ilike.${q},cus_id.ilike.${q},cust_tax_id.ilike.${q})&order=visit_count.desc&limit=30`);
      return found.map((c, idx) => ({
        ...c,
        id: c.id || idx + 1,
        cus_id: c.cus_id || `CUS-${String(c.id || idx + 1).padStart(4, '0')}`,
        nationality: c.nationality || 'ไทย',
        occupation: c.occupation || ''
      }));
    },

    getAllCustomers: async () => {
      const all = await sbGet('customers?order=visit_count.desc&limit=1000');
      return all.map((c, idx) => ({
        ...c,
        id: c.id || idx + 1,
        cus_id: c.cus_id || `CUS-${String(c.id || idx + 1).padStart(4, '0')}`,
        nationality: c.nationality || 'ไทย',
        occupation: c.occupation || ''
      }));
    },

    saveCustomer: async (cust) => {
      const cfg = getSbCfg();
      if (!cfg.url || !cfg.key || !cfg.resortId) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase Cloud');
      if (!cust.cust_name || cust.cust_name === 'ลูกค้าทั่วไป') return { success: true };

      const cusId = cust.cus_id || `CUS-${Date.now().toString().slice(-4)}`;
      await fetch(`${cfg.url}/rest/v1/customers?on_conflict=resort_id,cust_name`, {
        method: 'POST',
        headers: { ...sbHeaders(cfg.key), 'Prefer': 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify([{
          resort_id: cfg.resortId,
          cus_id: cusId,
          cust_name: cust.cust_name.trim(),
          cust_phone: cust.cust_phone || '',
          cust_tax_id: cust.cust_tax_id || '',
          cust_address: cust.cust_address || '',
          nationality: cust.nationality || 'ไทย',
          occupation: cust.occupation || '',
          updated_at: new Date().toISOString()
        }])
      });

      await queueTabletAction('SAVE_CUSTOMER', { ...cust, cus_id: cusId });
      return { success: true, cus_id: cusId };
    },

    deleteCustomer: async (id) => {
      const cfg = getSbCfg();
      if (!cfg.url || !cfg.key || !cfg.resortId) return { success: false };
      const all = await sbGet('customers?order=visit_count.desc&limit=1000');
      const target = all.find((c, idx) => String(c.id || idx + 1) === String(id));
      if (target && target.cust_name) {
        await fetch(`${cfg.url}/rest/v1/customers?resort_id=eq.${encodeURIComponent(cfg.resortId)}&cust_name=eq.${encodeURIComponent(target.cust_name)}`, {
          method: 'DELETE',
          headers: sbHeaders(cfg.key)
        });
        await queueTabletAction('DELETE_CUSTOMER', { cust_name: target.cust_name, cus_id: target.cus_id || '' });
      }
      return { success: true };
    },

    getAllAccounts: async () => [],
    getLedgerEntries: async () => await sbGet('cashflow_ledger?order=local_id.desc&limit=5'),
    getLedgerList: async () => await sbGet('cashflow_ledger?order=local_id.desc&limit=100'),
    addExpenseLedger: async (data) => {
      await queueTabletAction('ADD_EXPENSE', data);
      return { success: true };
    },
    voidLedgerEntry: async () => ({ success: false, message: 'กรุณายกเลิกรายการบัญชีที่เครื่องแม่ครับ' }),
    getProfitLossReport: async () => ({ total_revenue: 0, total_expense: 0, net_profit: 0, breakdown: [] }),

    getAddonModules: async () => [
      { module_code: 'ADDON_ONLINE_SYNC', module_name: 'ซิงค์ฐานข้อมูล Cloud & Tablet ออนไลน์', is_enabled: 1 }
    ],
    toggleAddonModule: async () => ({ success: true }),
    getPendingSyncOutbox: async () => [],
    runSupabaseSyncNow: async () => ({ status: 'success', time: new Date().toLocaleTimeString('th-TH', { hour12: false }) }),
    getSyncConflicts: async () => [],
    resolveSyncConflict: async () => ({ success: true }),
    getCeoReport: async ({ startDate, endDate }) => {
      const [bills, rooms] = await Promise.all([
        sbGet('bookings_bills?order=local_id.desc&limit=1000'),
        sbGet('rooms?order=room_code.asc')
      ]);

      const filtered = bills.filter(b => {
        if (b.status === 'CANCELLED') return false;
        const d = (b.checkin_date || '').slice(0, 10);
        if (startDate && endDate) return d >= startDate && d <= endDate;
        return true;
      });

      const discountAndCancelled = bills.filter(b => {
        const d = (b.checkin_date || '').slice(0, 10);
        const inRange = (!startDate || !endDate) ? true : (d >= startDate && d <= endDate);
        return inRange && (Number(b.discount_amount || 0) > 0 || b.status === 'CANCELLED');
      }).map(b => ({
        ...b,
        id: b.local_id || b.id,
        grand_total: Number(b.total_amount || 0),
        discount_amount: Number(b.discount_amount || 0)
      }));

      const unpaidList = bills.filter(b => {
        const tot = Number(b.total_amount || 0);
        const paid = Number(b.paid_amount || 0);
        return b.status === 'ACTIVE' && (tot - paid) > 0;
      }).map(b => ({
        ...b,
        id: b.local_id || b.id,
        check_in_date: b.checkin_date || '',
        check_out_date: b.checkout_date || '',
        grand_total: Number(b.total_amount || 0),
        paid_amount: Number(b.paid_amount || 0),
        balance_due: Number(b.total_amount || 0) - Number(b.paid_amount || 0)
      }));

      let totalCash = 0, totalTransfer = 0, totalRevenue = 0, totalDiscount = 0, soldNights = 0;
      const roomStats = {};
      rooms.forEach(r => {
        roomStats[r.room_code] = { room_code: r.room_code, zone: r.zone || '', stay_count: 0, overnight_count: 0, short_count: 0, room_revenue: 0 };
      });

      filtered.forEach(b => {
        const paid = Number(b.paid_amount || 0);
        const n = Number(b.nights || 1);
        totalRevenue += paid;
        totalDiscount += Number(b.discount_amount || 0);
        soldNights += n;
        if (b.payment_method === 'CASH') totalCash += paid;
        else if (b.payment_method === 'TRANSFER') totalTransfer += paid;

        if (b.room_code) {
          if (!roomStats[b.room_code]) {
            roomStats[b.room_code] = { room_code: b.room_code, zone: '', stay_count: 0, overnight_count: 0, short_count: 0, room_revenue: 0 };
          }
          roomStats[b.room_code].stay_count += 1;
          if (b.stay_mode === 'SHORT_TIME') roomStats[b.room_code].short_count += 1;
          else roomStats[b.room_code].overnight_count += 1;
          roomStats[b.room_code].room_revenue += paid;
        }
      });

      const d1 = new Date(`${startDate}T00:00:00`);
      const d2 = new Date(`${endDate}T00:00:00`);
      const daysSpan = (!isNaN(d1) && !isNaN(d2)) ? Math.max(1, Math.round((d2 - d1) / 86400000) + 1) : 1;
      const totalRooms = rooms.length || 1;
      const occupancyRate = Math.min(100, (soldNights / (totalRooms * daysSpan)) * 100);
      const adr = soldNights > 0 ? totalRevenue / soldNights : 0;
      const totalUnpaidSum = unpaidList.reduce((s, u) => s + Number(u.balance_due || 0), 0);

      const byRoom = Object.values(roomStats).sort((a, b) => b.room_revenue - a.room_revenue);
      return {
        summary: {
          total_cash: totalCash,
          total_transfer: totalTransfer,
          total_revenue: totalRevenue,
          total_discount: totalDiscount,
          sold_room_nights: soldNights,
          total_bills: filtered.length,
          cancelled_count: discountAndCancelled.filter(x => x.status === 'CANCELLED').length,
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
    },

    getCeoAnalytics: async ({ mode = 'MONTHLY', year, month, compareYears = 3 }) => {
      const targetYear = Number(year || new Date().getFullYear());
      const targetMonth = Number(month || (new Date().getMonth() + 1));
      const [rooms, bills, ledger] = await Promise.all([
        sbGet('rooms?order=room_code.asc'),
        sbGet('bookings_bills?status=neq.CANCELLED&order=local_id.desc&limit=1000'),
        sbGet('cashflow_ledger?order=local_id.desc&limit=500')
      ]);

      let stackedSeries = [];
      if (mode === 'MONTHLY') {
        const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
        const ymPrefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
        for (let d = 1; d <= daysInMonth; d++) {
          const dayStr = `${ymPrefix}-${String(d).padStart(2, '0')}`;
          const total = bills
            .filter(b => (b.checkin_date || '').slice(0, 10) === dayStr)
            .reduce((s, b) => s + Number(b.paid_amount || 0), 0);
          stackedSeries.push({ label: String(d), byRoom: {}, total });
        }
      } else if (mode === 'YEARLY') {
        const mNames = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        for (let m = 1; m <= 12; m++) {
          const ymPrefix = `${targetYear}-${String(m).padStart(2, '0')}`;
          const total = bills
            .filter(b => (b.checkin_date || '').startsWith(ymPrefix))
            .reduce((s, b) => s + Number(b.paid_amount || 0), 0);
          stackedSeries.push({ label: mNames[m - 1], byRoom: {}, total });
        }
      }

      const yearsCount = Math.min(5, Math.max(2, Number(compareYears || 3)));
      const yearsList = Array.from({ length: yearsCount }, (_, i) => targetYear - (yearsCount - 1 - i));
      const yearlyCompare = yearsList.map(y => {
        const months = Array.from({ length: 12 }, (_, mIdx) => {
          const ymPrefix = `${y}-${String(mIdx + 1).padStart(2, '0')}`;
          return bills
            .filter(b => (b.checkin_date || '').startsWith(ymPrefix))
            .reduce((s, b) => s + Number(b.paid_amount || 0), 0);
        });
        return { year: y, yearBE: y + 543, months, yearTotal: months.reduce((s, v) => s + v, 0) };
      });

      const prefix = mode === 'MONTHLY' ? `${targetYear}-${String(targetMonth).padStart(2, '0')}` : String(targetYear);
      const addonMap = {};
      ledger.filter(l => l.ledger_status !== 'VOIDED' && l.direction === 'IN' && (l.account_code === '4103' || l.category === 'EXTRA_FEE' || l.category === 'EXTEND_TIME') && (l.occurred_at || '').startsWith(prefix))
        .forEach(l => {
          const name = (l.note || 'บริการเสริมอื่นๆ').trim();
          if (!addonMap[name]) addonMap[name] = { item_name: name, tx_count: 0, total_amount: 0 };
          addonMap[name].tx_count += 1;
          addonMap[name].total_amount += Number(l.amount || 0);
        });

      return { rooms, stackedSeries, yearlyCompare, addonRows: Object.values(addonMap) };
    },

    getCustomBills: async () => {
      const rows = await sbGet('custom_documents?order=local_id.desc&limit=200');
      const cloud = rows.map(c => ({ ...c, id: c.local_id || c.id }));
      const local = JSON.parse(localStorage.getItem('wn_custom_bills') || '[]');
      const localNumbers = new Set(local.map(x => x.doc_number));
      return [...local, ...cloud.filter(c => !localNumbers.has(c.doc_number))];
    },
    saveCustomBill: async (doc) => {
      const list = JSON.parse(localStorage.getItem('wn_custom_bills') || '[]');
      const now = new Date();
      const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const docNumber = (doc.doc_number || '').trim() || `WN-${ym}-${String(list.length + 1).padStart(4, '0')}`;
      const saved = { ...doc, id: doc.id || Date.now(), doc_number: docNumber };
      const idx = list.findIndex(x => Number(x.id) === Number(saved.id));
      if (idx >= 0) list[idx] = saved; else list.unshift(saved);
      localStorage.setItem('wn_custom_bills', JSON.stringify(list));
      return { success: true, id: saved.id, doc_number: docNumber };
    },
    deleteCustomBill: async (id) => {
      const list = JSON.parse(localStorage.getItem('wn_custom_bills') || '[]').filter(x => Number(x.id) !== Number(id));
      localStorage.setItem('wn_custom_bills', JSON.stringify(list));
      return { success: true };
    }
  };
})();
