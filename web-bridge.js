// ================= WEB-BRIDGE.JS (ฉบับสมบูรณ์ 100% รองรับ Multi-Room + ผังห้องหน้าจอง) =================
(function () {
  if (window.wnApi) return;
  function getSbCfg() {
    return {
      // สามารถนำ URL และ Anon Key ของคุณยักษ์มาวางในช่อง '' ด้านล่างนี้ได้เลย เพื่อไม่ต้องกรอกใหม่ในเครื่องอื่น
      url: (localStorage.getItem('wn_sb_url') || '').trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, ''),
      key: (localStorage.getItem('wn_sb_key') || '').trim(),
      resortId: (localStorage.getItem('wn_resort_id') || 'WN_SUKHOTHAI').trim()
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

  function localIsoDate(addDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + addDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  async function sbGet(path) {
    const cfg = getSbCfg();
    if (!cfg.url || !cfg.key) return [];
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(`${cfg.url}/rest/v1/${path}${sep}resort_id=eq.${encodeURIComponent(cfg.resortId)}`, {
      headers: sbHeaders(cfg.key)
    });
    return res.ok ? await res.json() : [];
  }

  async function queueTabletAction(actionType, payload, staffName = 'Tablet') {
    const cfg = getSbCfg();
    if (!cfg.url || !cfg.key) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase Cloud');
    const enrichedPayload = {
      ...payload,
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
    if (!cfg.url || !cfg.key || !roomCode) return;
    await fetch(`${cfg.url}/rest/v1/rooms?resort_id=eq.${encodeURIComponent(cfg.resortId)}&room_code=eq.${encodeURIComponent(roomCode)}`, {
      method: 'PATCH',
      headers: sbHeaders(cfg.key),
      body: JSON.stringify({ status, updated_at: new Date().toISOString() })
    });
  }

  // หน้าต่างฟอร์มตั้งค่า Supabase Cloud
  window.addEventListener('DOMContentLoaded', () => {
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
          <input type="text" id="wb-inp-resort" value="WN_SUKHOTHAI" style="width:100%;padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:8px;box-sizing:border-box;" />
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
      const cfg = getSbCfg();
      document.getElementById('wb-inp-url').value = cfg.url;
      document.getElementById('wb-inp-key').value = cfg.key;
      document.getElementById('wb-inp-resort').value = cfg.resortId || 'WN_SUKHOTHAI';
      modal.style.display = 'flex';
    };

    btn.onclick = openModal;
    document.getElementById('wb-btn-close').onclick = () => { modal.style.display = 'none'; };
    document.getElementById('wb-btn-save').onclick = () => {
      localStorage.setItem('wn_sb_url', document.getElementById('wb-inp-url').value.trim());
      localStorage.setItem('wn_sb_key', document.getElementById('wb-inp-key').value.trim());
      localStorage.setItem('wn_resort_id', document.getElementById('wb-inp-resort').value.trim() || 'WN_SUKHOTHAI');
      alert('✅ บันทึกการตั้งค่า Cloud เรียบร้อย กำลังรีโหลดหน้าจอ...');
      location.reload();
    };

    const cfg = getSbCfg();
    if (!cfg.url || !cfg.key) openModal();
  });

  window.wnApi = {
    getSystemInfo: async () => {
      const cfg = getSbCfg();
      return {
        dbPath: 'Supabase Cloud (Online Mode)',
        attachmentsDir: '',
        settings: {
          resort_id: cfg.resortId || 'WN_SUKHOTHAI',
          resort_name_th: localStorage.getItem('wn_resort_name_th') || 'วรรณา การ์เด้น รีสอร์ท',
          resort_name_en: localStorage.getItem('wn_resort_name_en') || 'Wanna Garden Resort',
          resort_address: localStorage.getItem('wn_resort_address') || '',
          resort_phone: localStorage.getItem('wn_resort_phone') || '',
          resort_tax_id: localStorage.getItem('wn_resort_tax_id') || '',
          resort_logo_data: localStorage.getItem('wn_resort_logo_data') || '',
          resort_bill_logo_data: localStorage.getItem('wn_resort_bill_logo_data') || '',
          theme_color: localStorage.getItem('wn_theme_color') || 'emerald',
          ui_style: localStorage.getItem('wn_ui_style') || 'style.css',
          standard_checkout_time: '12:00',
          checkout_warn_minutes: '30',
          short_time_hours: '2',
          supabase_url: cfg.url,
          supabase_anon_key: cfg.key
        },
        modules: [
          { module_code: 'ADDON_ONLINE_SYNC', module_name: 'ซิงค์ฐานข้อมูล Cloud & Tablet ออนไลน์', is_enabled: 1 }
        ]
      };
    },

    getStyleFiles: async () => {
      const list = [{ fileName: 'style.css', label: '1. มาตรฐาน (Default)' }];
      try {
        const apiUrl = `https://api.github.com/repos/candynet2002/wn-tablet-web/contents`;
        const res = await fetch(apiUrl);
        if (res.ok) {
          const files = await res.json();
          const styleFiles = files
            .map(f => f.name)
            .filter(name => /^style.*\.css$/i.test(name) && name.toLowerCase() !== 'style.css')
            .sort();

          styleFiles.forEach((fname, idx) => {
            list.push({ fileName: fname, label: `${idx + 2}. ${fname}` });
          });
        }
      } catch (e) {
        console.error('Fetch GitHub styles error:', e);
      }
      return list;
    },


    updateSettings: async (updates) => {
      if (updates.active_theme) localStorage.setItem('wn_web_theme', updates.active_theme);
      if (updates.supabase_url !== undefined) localStorage.setItem('wn_sb_url', updates.supabase_url);
      if (updates.supabase_anon_key !== undefined) localStorage.setItem('wn_sb_key', updates.supabase_anon_key);
      if (updates.resort_id !== undefined) localStorage.setItem('wn_resort_id', updates.resort_id);
      return { success: true };
    },

    login: async ({ username, password }) => {
      const cfg = getSbCfg();
      if (!cfg.url || !cfg.key) {
        return { success: false, message: 'กรุณากดปุ่ม ⚙️ ตั้งค่าการเชื่อมต่อ Supabase Cloud มุมขวาล่างก่อนเข้าสู่ระบบ' };
      }

      // เข้ารหัส SHA-256 แบบเดียวกับ database/db.js ของเครื่องแม่
      const msgBuffer = new TextEncoder().encode(password);
      const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const passHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

      const users = await sbGet(`users?username=eq.${encodeURIComponent(username.trim())}`);
      if (!users || users.length === 0) {
        return { success: false, message: 'ไม่พบชื่อผู้ใช้งานนี้ในระบบ (หรือเครื่องแม่ยังไม่ได้ซิงก์รายชื่อขึ้น Cloud)' };
      }

      const u = users[0];
      if (Number(u.is_active) !== 1) {
        return { success: false, message: 'บัญชีผู้ใช้งานนี้ถูกปิดการใช้งานแล้ว กรุณาติดต่อผู้ดูแลระบบ' };
      }
      if (u.password_hash !== passHash) {
        return { success: false, message: 'รหัสผ่านไม่ถูกต้อง' };
      }

      const shifts = await sbGet('shifts?status=eq.OPEN&order=local_id.desc&limit=1');
      const activeShift = shifts[0]
        ? { id: shifts[0].local_id, shift_code: shifts[0].shift_code, shift_type: shifts[0].shift_type }
        : { id: 0, shift_code: 'ONLINE-CLOUD', shift_type: 'DAY' };

      return {
        success: true,
        user: { id: u.id, username: u.username, full_name: u.full_name, role: u.role },
        activeShift,
        handoverRequired: null
      };
    },


    getAllRooms: async () => {
      const [rooms, bills] = await Promise.all([
        sbGet('rooms?order=room_code.asc'),
        sbGet('bookings_bills?status=eq.ACTIVE&order=local_id.desc')
      ]);
      return rooms.map((r, idx) => {
        const b = bills.find(x => x.room_code === r.room_code);
        const rid = r.id || idx + 1;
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
          status: (r.status || 'AVAILABLE').trim(),
          active_bill_id: b ? (b.local_id || 1) : null,
          active_customer_name: b ? (b.customer_name || '') : '',
          active_customer_phone: b ? (b.customer_phone || '') : '',
          active_check_in: b ? (b.checkin_date || '') : '',
          active_check_out: b ? (b.checkout_date || '') : '',
          active_expected_checkout_at: b ? `${b.checkout_date || ''} 12:00:00` : null,
          active_stay_mode: 'OVERNIGHT',
          active_grand_total: b ? Number(b.total_amount || 0) : 0,
          active_paid_amount: b ? Number(b.paid_amount || 0) : 0,
          active_key_deposit: b ? Number(b.deposit_amount || 0) : 0
        };
      });
    },

    saveRoom: async () => ({ success: true }),
    deleteRoom: async () => ({ success: true }),

    updateRoomStatus: async (payload) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const targetId = payload.roomId || payload.room_id;
      const found = rooms.find((r, idx) => String(r.id || idx + 1) === String(targetId) || r.room_code === payload.room_code);
      const roomCode = payload.room_code || (found && found.room_code) || '';
      await queueTabletAction('UPDATE_ROOM_STATUS', { ...payload, room_code: roomCode });
      if (roomCode && payload.status) await patchRoomCloud(roomCode, payload.status);
      return { success: true };
    },

    getAllAddons: async () => [
      { id: 1, name: 'เตียงเสริม (Extra Bed)', price: 150, is_active: 1 },
      { id: 2, name: 'น้ำแข็ง / น้ำดื่มชุด', price: 30, is_active: 1 },
      { id: 3, name: 'ค่าปรับเช็กเอาต์เกินเวลา', price: 100, is_active: 1 }
    ],

    selectAndCopySlip: async () => ({ canceled: true }),

    createBill: async (data) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const target = rooms.find(r => String(r.id) === String(data.room_id) || r.room_code === data.room_code);
      const roomCode = data.room_code || (target && target.room_code) || '';
      await queueTabletAction('CREATE_BILL', { ...data, room_code: roomCode });
      if (roomCode) {
        await patchRoomCloud(roomCode, data.doc_type === 'RECEIPT' ? 'OCCUPIED' : 'RESERVED');
      }
      return { success: true, billId: Date.now(), docNumber: (data.doc_type === 'BOOKING' ? 'WB-' : 'WN-') + 'TAB' };
    },

    // จอง / เช็กอินหลายห้องพร้อมกัน (Multi-Room)
    createMultiBill: async (data) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const items = data.rooms || data.items || [];
      const enrichedItems = items.map((it, idx) => {
        const found = rooms.find(r => String(r.id) === String(it.room_id) || r.room_code === it.room_code) || rooms[idx];
        return { ...it, room_code: it.room_code || (found && found.room_code) || '' };
      });
      await queueTabletAction('CREATE_MULTI_BILL', { ...data, items: enrichedItems });
      for (const it of enrichedItems) {
        if (it.room_code) {
          await patchRoomCloud(it.room_code, data.doc_type === 'RECEIPT' ? 'OCCUPIED' : 'RESERVED');
        }
      }
      return { success: true, billIds: [Date.now()] };
    },

    checkinBill: async (payload) => {
      await queueTabletAction('CHECKIN_BOOKING', payload);
      if (payload.room_code) await patchRoomCloud(payload.room_code, 'OCCUPIED');
      return { success: true };
    },

    checkoutBill: async (payload) => {
      await queueTabletAction('CHECKOUT_RETURN_KEY', payload);
      if (payload.room_code) await patchRoomCloud(payload.room_code, 'CLEANING');
      return { success: true };
    },

    checkoutDetailedBill: async (payload) => {
      const rooms = await sbGet('rooms?order=room_code.asc');
      const targetId = payload.roomId || payload.room_id;
      const found = rooms.find((r, idx) => String(r.id || idx + 1) === String(targetId) || r.room_code === payload.room_code);
      const roomCode = payload.room_code || (found && found.room_code) || '';
      await queueTabletAction('CHECKOUT_RETURN_KEY', {
        ...payload,
        room_code: roomCode,
        refund_amount: payload.keyDepositRefund || 0,
        refund_method: 'CASH'
      });
      if (roomCode) await patchRoomCloud(roomCode, 'CLEANING');
      return { success: true };
    },

    extendStayBill: async (payload) => {
      await queueTabletAction('EXTEND_SHORT_TIME', payload);
      return { success: true };
    },

    addKeyDepositBill: async (payload) => {
      await queueTabletAction('ADD_KEY_DEPOSIT', payload);
      return { success: true };
    },

    lockAndPrintBill: async () => ({ success: true }),
    lockAndPrintGroupBill: async () => ({ success: true }),
    printHtmlA5: async () => { window.print(); return { success: true }; },

    getCurrentShiftSummary: async () => {
      const today = localIsoDate(0);
      const ledger = await sbGet('cashflow_ledger?order=local_id.desc&limit=100');
      let cashIn = 0, cashOut = 0, transferIn = 0, transferOut = 0;
      const txs = [];
      ledger.forEach(l => {
        if ((l.occurred_at || '').startsWith(today) && l.ledger_status !== 'VOID') {
          const amt = Number(l.amount || 0);
          if (l.payment_channel === 'CASH') { if (l.direction === 'OUT') cashOut += amt; else cashIn += amt; }
          else { if (l.direction === 'OUT') transferOut += amt; else transferIn += amt; }
          txs.push(l);
        }
      });
      return {
        cash_in: cashIn, cash_out: cashOut, net_cash: cashIn - cashOut,
        transfer_in: transferIn, transfer_out: transferOut, net_transfer: transferIn - transferOut,
        grand_net: (cashIn - cashOut) + (transferIn - transferOut),
        transactions: txs
      };
    },

    getShiftReportHistory: async ({ businessDate }) => {
      const [shifts, ledger] = await Promise.all([
        sbGet(`shifts?business_date=eq.${businessDate}&order=local_id.asc`),
        sbGet('cashflow_ledger?order=local_id.desc&limit=100')
      ]);
      const dayTx = ledger.filter(l => (l.occurred_at || '').startsWith(businessDate) && l.ledger_status !== 'VOID');
      let cashIn = 0, cashOut = 0, transferIn = 0, transferOut = 0;
      dayTx.forEach(l => {
        const amt = Number(l.amount || 0);
        if (l.payment_channel === 'CASH') { if (l.direction === 'OUT') cashOut += amt; else cashIn += amt; }
        else { if (l.direction === 'OUT') transferOut += amt; else transferIn += amt; }
      });
      return {
        shifts,
        byStaff: [],
        transactions: dayTx,
        summary: {
          cash_in: cashIn, cash_out: cashOut, net_cash: cashIn - cashOut,
          transfer_in: transferIn, transfer_out: transferOut, net_transfer: transferIn - transferOut,
          grand_net: (cashIn - cashOut) + (transferIn - transferOut)
        }
      };
    },

    getCeoReport: async () => {
      const sum = await window.wnApi.getCurrentShiftSummary();
      return {
        summary: { total_cash: sum.net_cash, total_transfer: sum.net_transfer, total_revenue: sum.grand_net, total_bills: sum.transactions.length },
        byRoom: []
      };
    },

    closeShift: async () => ({ success: false, message: 'กรุณากดปิดกะและนับเงินสดที่เครื่องแม่หน้าเคาน์เตอร์ครับ' }),
    confirmDrawerHandover: async () => ({ success: false, message: 'กรุณายืนยันส่งมอบลิ้นชักที่เครื่องแม่หน้าเคาน์เตอร์ครับ' }),
    backupDatabase: async () => ({ success: false }),
    restoreDatabase: async () => ({ success: false }),
    getRr3List: async () => await sbGet('bookings_bills?order=local_id.desc&limit=50'),

    saveAddon: async () => ({ success: true }),
    deleteAddon: async () => ({ success: true }),
	
    getAllUsers: async () => {
      const list = await sbGet('users?order=id.asc');
      return list.map((u, idx) => ({ ...u, id: u.id || idx + 1 }));
    },

    saveUser: async (data) => {
      const cfg = getSbCfg();
      if (!cfg.url || !cfg.key) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase Cloud');
      const isActive = data.is_active !== undefined ? Number(data.is_active) : 1;

      let passHash = '';
      if (data.password) {
        const msgBuffer = new TextEncoder().encode(data.password);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
        passHash = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
      }

      const upsertObj = {
        resort_id: cfg.resortId,
        username: data.username.trim(),
        full_name: data.full_name.trim(),
        role: data.role || 'STAFF',
        is_active: isActive,
        updated_at: new Date().toISOString()
      };
      if (passHash) upsertObj.password_hash = passHash;
      else if (!data.id) {
        const defBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('1234'));
        upsertObj.password_hash = Array.from(new Uint8Array(defBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
      }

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
      if (!cfg.url || !cfg.key) throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase Cloud');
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
      if (!cfg.url || !cfg.key) return { success: false };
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
    getLedgerList: async () => await sbGet('cashflow_ledger?order=local_id.desc&limit=100'),
    addExpenseLedger: async (data) => {
      await queueTabletAction('ADD_EXPENSE', data);
      return { success: true };
    },
    voidLedgerEntry: async () => ({ success: false, message: 'กรุณายกเลิกรายการบัญชีที่เครื่องแม่ครับ' }),
    getProfitLossReport: async () => ({ income: [], expense: [], netProfit: 0 }),

    getAddonModules: async () => [
      { module_code: 'ADDON_ONLINE_SYNC', module_name: 'ซิงค์ฐานข้อมูล Cloud & Tablet ออนไลน์', is_enabled: 1 }
    ],
    toggleAddonModule: async () => ({ success: true }),
    getPendingSyncOutbox: async () => [],
    runSupabaseSyncNow: async () => ({ status: 'success', time: new Date().toLocaleTimeString('th-TH') }),
    getSyncConflicts: async () => [],
    resolveSyncConflict: async () => ({ success: true })
  };
})();

