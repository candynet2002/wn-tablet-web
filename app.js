let currentUser = null;
let currentShift = null;
let systemInfo = null;
let openTabs = [];
let activeTabId = null;
let preselectedRoomId = null;
let checkoutWatchTimer = null;

document.addEventListener('DOMContentLoaded', async () => {
  setupSplashScreenAndAbout();

  systemInfo = await window.wnApi.getSystemInfo();
  if (systemInfo && systemInfo.settings) {
    document.getElementById('login-resort-name').textContent = systemInfo.settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท';
    applyTheme(systemInfo.settings.theme_color || 'emerald');
    await loadAvailableUiStyles(systemInfo.settings.ui_style || 'style.css');
    document.getElementById('status-resort').textContent = systemInfo.settings.resort_name_th;
    document.getElementById('status-db').textContent = `DB: ${systemInfo.dbPath} (Enterprise Core)`;

    // โหลดโลโก้ของรีสอร์ทลูกค้า (แสดงหน้า Login ลูกค้า และมุมซ้ายบนในแอป)
    if (systemInfo.settings.resort_logo_data) {
      const loginLogo = document.getElementById('login-resort-logo');
      if (loginLogo) loginLogo.src = systemInfo.settings.resort_logo_data;
      const topLogo = document.querySelector('.brand-logo');
      if (topLogo) {
        topLogo.style.width = '62px'; //ขนาดโลโก้
        topLogo.style.height = '62px';//ขนาดโลโก้
        topLogo.style.padding = '2px';
        topLogo.style.overflow = 'hidden';
        topLogo.style.flexShrink = '0';
        topLogo.innerHTML = `<img src="${systemInfo.settings.resort_logo_data}" style="width:100%;height:100%;object-fit:contain;border-radius:8px;background:#fff;" />`;
      }
    }

    const brandTitle = document.querySelector('.brand-title');
    if (brandTitle && systemInfo.settings.resort_name_th) {
      brandTitle.textContent = systemInfo.settings.resort_name_th;
    }
  }
  startClock();
  setupLogin();
  setupAccordion();
  setupThemePicker();
});

function setupSplashScreenAndAbout() {
  const bar = document.getElementById('splash-progress-bar');
  const loadBox = document.getElementById('splash-loading-box');
  const enterBtn = document.getElementById('btn-enter-login');
  const splashEl = document.getElementById('splash-screen');
  const loginEl = document.getElementById('login-screen');

  if (bar) {
    setTimeout(() => { bar.style.width = '100%'; }, 60);
    setTimeout(() => {
      if (loadBox) loadBox.classList.add('hidden');
      if (enterBtn) enterBtn.classList.remove('hidden');
    }, 3050);
  }

  if (enterBtn) {
    enterBtn.addEventListener('click', () => {
      splashEl.classList.add('hidden');
      splashEl.style.display = 'none';
      loginEl.classList.remove('hidden');
      loginEl.style.display = 'flex';
      document.getElementById('login-username')?.focus();
    });
  }

  const backBtn = document.getElementById('btn-back-splash');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      loginEl.classList.add('hidden');
      loginEl.style.display = 'none';
      splashEl.classList.remove('hidden');
      splashEl.style.display = 'flex';
    });
  }

  const aboutBtn = document.getElementById('btn-open-about');
  if (aboutBtn) {
    aboutBtn.addEventListener('click', showAboutWnStayModal);
  }
}

function showAboutWnStayModal() {
  const s = (systemInfo && systemInfo.settings) || {};
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.style.zIndex = '10000';
  backdrop.innerHTML = `
    <div class="modal-box" style="max-width:460px;text-align:center;border-top:6px solid #0f766e;">
      <img src="wn-logo.png" onerror="this.onerror=null;this.src='../Wn-icon.ico';" style="width:76px;height:76px;object-fit:contain;margin:0 auto 10px auto;display:block;" />
      <h2 style="color:#064e3b;margin-bottom:2px;">Wn-Stay App</h2>
      <div style="font-size:13px;font-weight:700;color:#0f766e;margin-bottom:12px;">Version 1.0.0.1 (Enterprise Core &amp; Modular Edition)</div>

      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px;text-align:left;font-size:12.5px;line-height:1.7;color:#334155;margin-bottom:12px;">
        <div><b>จดทะเบียนใช้งานโดย:</b> ${s.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท'}</div>
        <div><b>รหัสสาขา (Resort ID):</b> ${s.resort_id || 'WN_SUKHOTHAI'}</div>
        <div><b>ระบบฐานข้อมูล:</b> SQLite Offline-First + Supabase Cloud Sync</div>
      </div>

      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:12px;text-align:left;font-size:12.5px;line-height:1.7;color:#166534;margin-bottom:14px;">
        <div style="font-weight:800;margin-bottom:4px;">📞 ช่องทางการติดต่อ &amp; สั่งซื้อตัวเสริม (Add-ons)</div>
        <div><b>LINE Official / ติดต่อช่าง:</b> @wnstay (หรือค้นหา: วรรณา การ์เด้น)</div>
        <div><b>เบอร์โทรศัพท์สายด่วน:</b> 088-280-4421 (คุณยักษ์)</div>
        <div><b>บริการ:</b> สอนใช้งาน, อัปเกรดเวอร์ชัน, เชื่อมต่อระบบออนไลน์ &amp; IoT</div>
      </div>

      <div style="font-size:11px;color:#94a3b8;margin-bottom:12px;">© 2026 Wn-Stay Software. All Rights Reserved.</div>
      <button type="button" id="btn-close-about" class="btn-primary" style="padding:8px 26px;">ปิดหน้าต่าง</button>
    </div>
  `;
  document.body.appendChild(backdrop);
  backdrop.querySelector('#btn-close-about').addEventListener('click', () => backdrop.remove());
}


function startClock() {
  const clockEl = document.getElementById('status-clock');
  setInterval(() => {
    const now = new Date();
    clockEl.textContent = now.toLocaleString('th-TH', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  }, 1000);
}

function startCheckoutWatcher() {
  if (checkoutWatchTimer) clearInterval(checkoutWatchTimer);
  checkoutWatchTimer = setInterval(() => {
    if (activeTabId === 'tab-rooms' && !document.querySelector('.modal-backdrop')) {
      const area = document.getElementById('tab-content-area');
      if (area) renderRoomGridTab(area);
    }
  }, 60000);
}

function playAlertBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch (e) {}
}

function getRoomTimeStatus(room) {
  if (room.status !== 'OCCUPIED') return { state: 'NORMAL' };
  const settings = (systemInfo && systemInfo.settings) || {};
  const stdCheckoutTime = settings.standard_checkout_time || '12:00';
  const warnBeforeMins = parseInt(settings.checkout_warn_minutes || '30', 10);

  let targetDate = null;
  if (room.active_expected_checkout_at) {
    targetDate = new Date(room.active_expected_checkout_at.replace(' ', 'T'));
  } else if (room.active_check_out) {
    targetDate = new Date(`${room.active_check_out}T${stdCheckoutTime}:00`);
  }
  if (!targetDate || isNaN(targetDate.getTime())) return { state: 'NORMAL' };

  const diffMins = Math.round((targetDate.getTime() - Date.now()) / 60000);
  if (diffMins <= 0) {
    return { state: 'OVERDUE', overMins: Math.abs(diffMins), targetStr: targetDate.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) };
  }
  if (diffMins <= warnBeforeMins) {
    return { state: 'SOON', remainMins: diffMins, targetStr: targetDate.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) };
  }
  return { state: 'NORMAL', targetStr: targetDate.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) };
}

function applyTheme(themeName) {
  document.documentElement.setAttribute('data-theme', themeName);
  document.querySelectorAll('.swatch').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.themeVal === themeName);
  });
}

function setupThemePicker() {
  document.querySelectorAll('.swatch').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!currentUser) return;
      const chosen = btn.dataset.themeVal;
      applyTheme(chosen);
      await window.wnApi.updateSettings({ theme_color: chosen });
      systemInfo = await window.wnApi.getSystemInfo();
    });
  });
}
async function loadAvailableUiStyles(savedStyleFile) {
  const sel = document.getElementById('ui-style-selector');
  if (!sel) return;

  let styles = [];
  try {
    if (window.wnApi && window.wnApi.getStyleFiles) {
      styles = await window.wnApi.getStyleFiles();
    }
  } catch (e) {
    console.error('Load styles error:', e);
  }

  // ถ้าสแกนเจอไฟล์ในโฟลเดอร์ renderer/ ให้สร้างรายการทั้งหมด
  if (styles && styles.length > 0) {
    sel.innerHTML = styles.map(s => `<option value="${s.fileName}" style="color:#1e293b;">${s.label}</option>`).join('');
    // เช็กว่าชื่อไฟล์ที่เคยบันทึกไว้ยังมีอยู่จริงไหม ถ้าไม่มีให้กลับไปใช้ style.css
    const exists = styles.some(s => s.fileName === savedStyleFile);
    applyUiStyle(exists ? savedStyleFile : 'style.css');
  } else {
    // กรณีสำรองถ้ายังไม่ได้ใส่ IPC getStyleFiles ใน main.js
    sel.innerHTML = `
      <option value="style.css" style="color:#1e293b;">1. มาตรฐาน (Default)</option>
      <option value="style002.css" style="color:#1e293b;">2. Apple MacBook</option>
      <option value="style003.css" style="color:#1e293b;">3. ผลึกแก้วโค้งมน 3D</option>
    `;
    const validList = ['style.css', 'style002.css', 'style003.css'];
    applyUiStyle(validList.includes(savedStyleFile) ? savedStyleFile : 'style.css');
  }
}

function applyUiStyle(styleFile) {
  const linkEl = document.getElementById('main-stylesheet');
  if (linkEl) {
    // ระบบกันหน้าจอขาว: ถ้าไฟล์ CSS ไหนโหลดไม่ขึ้น ให้ดีดกลับมาใช้ style.css ทันที
    linkEl.onerror = () => {
      linkEl.setAttribute('href', 'style.css');
      const selEl = document.getElementById('ui-style-selector');
      if (selEl) selEl.value = 'style.css';
    };
    linkEl.setAttribute('href', styleFile);
  }
  const sel = document.getElementById('ui-style-selector');
  if (sel) sel.value = styleFile;
}

document.addEventListener('change', async (e) => {
  if (e.target && e.target.id === 'ui-style-selector') {
    const chosenStyle = e.target.value;
    applyUiStyle(chosenStyle);
    if (currentUser) {
      await window.wnApi.updateSettings({ ui_style: chosenStyle });
    }
  }
});

function setupLogin() {
  const form = document.getElementById('login-form');
  const errBox = document.getElementById('login-error');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.classList.add('hidden');
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value.trim();

    const res = await window.wnApi.login({ username, password });
    if (!res.success) {
      errBox.textContent = res.message;
      errBox.classList.remove('hidden');
      return;
    }

    currentUser = res.user;
    currentShift = res.activeShift;
    document.getElementById('top-user-name').textContent = currentUser.full_name;
    document.getElementById('top-user-role').textContent = currentUser.role;
    document.getElementById('status-user').textContent = `ผู้ใช้งาน: ${currentUser.full_name} (${currentUser.role})`;
    document.getElementById('status-shift').textContent = `กะทำงานที่: #${currentShift.id}`;

    await applyRolePermissions(currentUser.role);
	document.getElementById('login-screen').classList.add('hidden');
	document.getElementById('login-screen').style.display = 'none';
	document.getElementById('main-app').classList.remove('hidden');

    startCheckoutWatcher();
    openOrFocusTab('tab-rooms', 'ผังห้องพักวันนี้');

    if (res.handoverRequired) {
      showDrawerHandoverPopup(res.handoverRequired);
    }

  });

  document.getElementById('btn-logout').addEventListener('click', () => location.reload());
}

async function applyRolePermissions(role) {
  document.querySelectorAll('.role-staff-only').forEach(el => el.classList.toggle('hidden', role !== 'STAFF'));
  document.querySelectorAll('.role-ceo-admin').forEach(el => el.classList.toggle('hidden', role === 'STAFF'));
  document.querySelectorAll('.role-admin-only').forEach(el => el.classList.toggle('hidden', role !== 'SYSADMIN'));

  try {
    const modules = await window.wnApi.getAddonModules();
    const accMod = modules.find(m => m.module_code === 'ADDON_ACCOUNTING_PL');
    const isAccEnabled = accMod && accMod.is_enabled === 1 && role !== 'STAFF';
    document.querySelectorAll('.addon-accounting-menu').forEach(el => el.classList.toggle('hidden', !isAccEnabled));
  } catch (e) {}
}

function setupAccordion() {
  document.querySelectorAll('.acc-header').forEach(header => {
    header.addEventListener('click', () => {
      document.getElementById(header.dataset.target).classList.toggle('open');
    });
  });
  document.querySelectorAll('.menu-item').forEach(item => {
    item.addEventListener('click', () => openOrFocusTab(item.dataset.tabId, item.dataset.tabTitle));
  });
}

function openOrFocusTab(tabId, title) {
  if (!openTabs.find(t => t.id === tabId)) openTabs.push({ id: tabId, title });
  activeTabId = tabId;
  renderTabs();
  renderTabContent(tabId);
}

function closeTab(tabId, event) {
  if (event) event.stopPropagation();
  openTabs = openTabs.filter(t => t.id !== tabId);
  if (activeTabId === tabId) activeTabId = openTabs.length > 0 ? openTabs[openTabs.length - 1].id : null;
  renderTabs();
  if (activeTabId) renderTabContent(activeTabId);
  else document.getElementById('tab-content-area').innerHTML = '<p style="color:#64748b;text-align:center;margin-top:60px;">คลิกเลือกเมนูด้านซ้ายเพื่อเปิดหน้าต่างทำงาน</p>';
}

function renderTabs() {
  const tabBar = document.getElementById('tab-bar');
  tabBar.innerHTML = '';
  openTabs.forEach(tab => {
    const el = document.createElement('div');
    el.className = `tab-item ${tab.id === activeTabId ? 'active' : ''}`;
    el.innerHTML = `<span>${tab.title}</span><span class="tab-close" title="ปิดแท็บ">&times;</span>`;
    el.addEventListener('click', () => openOrFocusTab(tab.id, tab.title));
    el.querySelector('.tab-close').addEventListener('click', (e) => closeTab(tab.id, e));
    tabBar.appendChild(el);
  });
  document.querySelectorAll('.menu-item').forEach(m => m.classList.toggle('active-menu', m.dataset.tabId === activeTabId));
}

async function renderTabContent(tabId) {
  const area = document.getElementById('tab-content-area');
  if (tabId === 'tab-rooms') return renderRoomGridTab(area);
  if (tabId === 'tab-booking') return renderBookingTab(area);
  if (tabId === 'tab-customers') return renderCustomersTab(area);
  if (tabId === 'tab-manage-rooms') return renderManageRoomsAndAddonsTab(area);
  if (tabId === 'tab-resort-info') return renderResortInfoTab(area);
  if (tabId === 'tab-addons-store') return renderAddonsStoreTab(area);
  if (tabId === 'tab-users') return renderUsersTab(area);
  if (tabId === 'tab-shift-history') return renderShiftHistoryReportTab(area);
  if (tabId === 'tab-shift') return renderStaffShiftTab(area);
  if (tabId === 'tab-ceo-report') return renderCeoReportTab(area);
  if (tabId === 'tab-accounting') return renderAccountingTab(area);
  if (tabId === 'tab-backup') return renderBackupTab(area);
}

// ================= 1. หน้าผังห้องพักวันนี้ =================
async function renderRoomGridTab(area) {
  const rooms = await window.wnApi.getAllRooms();
  const statusMap = { AVAILABLE: 'ว่างพร้อมเข้าพัก', OCCUPIED: 'มีผู้เข้าพัก', RESERVED: 'จองล่วงหน้า', CLEANING: 'รอทำความสะอาด' };
  const countAvail = rooms.filter(r => r.status === 'AVAILABLE').length;
  const countOcc = rooms.filter(r => r.status === 'OCCUPIED').length;
  const countRes = rooms.filter(r => r.status === 'RESERVED').length;
  const countClean = rooms.filter(r => r.status === 'CLEANING').length;

  let hasOverdue = false;
  const zones = {};
  rooms.forEach(r => { (zones[r.zone] = zones[r.zone] || []).push(r); });

  let html = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
      <div>
        <h2>ผังห้องพักวันนี้ (ทั้งหมด ${rooms.length} ห้อง)</h2>
        <div style="display:flex;gap:12px;margin-top:6px;font-size:12px;font-weight:600;flex-wrap:wrap;">
          <span style="color:#16a34a;">● ว่าง: ${countAvail}</span>
          <span style="color:#dc2626;">● มีคนพัก: ${countOcc}</span>
          <span style="color:#ca8a04;">● จองแล้ว: ${countRes}</span>
          <span style="color:#64748b;">● รอทำความสะอาด: ${countClean}</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn-secondary" onclick="renderTabContent('tab-rooms')">รีเฟรชเวลา</button>
        <button class="btn-primary" onclick="preselectedRoomId=null; openOrFocusTab('tab-booking', 'รับจอง / Walk-in')">+ รับลูกค้า Walk-in / จองห้อง</button>
      </div>
    </div>
  `;

  for (const [zoneName, zoneRooms] of Object.entries(zones)) {
    html += `<div class="zone-title">${zoneName}</div><div class="room-grid">`;
    zoneRooms.forEach(r => {
      const tStat = getRoomTimeStatus(r);
      let extraCardClass = '';
      let alertBannerHtml = '';
      if (tStat.state === 'OVERDUE') {
        hasOverdue = true;
        extraCardClass = 'alert-overdue';
        alertBannerHtml = `<div class="alert-banner-overdue">เลยเวลาเช็กเอาต์! (เกิน ${tStat.overMins} นาที) — โทรสอบถาม</div>`;
      } else if (tStat.state === 'SOON') {
        extraCardClass = 'alert-soon';
        alertBannerHtml = `<div class="alert-banner-soon">ใกล้หมดเวลาอีก ${tStat.remainMins} นาที (ออก ${tStat.targetStr})</div>`;
      }

      const modeTag = r.active_stay_mode === 'SHORT_TIME' ? '<span style="background:#dbeafe;color:#1e40af;padding:1px 6px;border-radius:4px;font-size:10px;margin-left:4px;">ชั่วคราว</span>' : '';
      let guestHtml = '';
      if ((r.status === 'OCCUPIED' || r.status === 'RESERVED') && r.active_customer_name) {
        const outDisplay = r.active_expected_checkout_at ? r.active_expected_checkout_at.slice(0, 16) : `${r.active_check_out} (${(systemInfo?.settings?.standard_checkout_time || '12:00')})`;
        guestHtml = `
          <div class="room-guest-info">
            <div><b>ผู้พัก:</b> ${r.active_customer_name} ${modeTag}</div>
            <div><b>โทร:</b> ${r.active_customer_phone || '-'}</div>
            <div><b>กำหนดออก:</b> ${outDisplay}</div>
          </div>
        `;
      }

      html += `
        <div class="room-card ${r.status} ${extraCardClass}" onclick="handleRoomCardClick(${r.id})">
          <div class="room-card-top">
            <span class="room-code">ห้อง ${r.room_code}</span>
            <span class="room-price">${Number(r.price_per_night).toLocaleString()} ฿</span>
          </div>
          <div class="room-type">${r.room_type}</div>
          <span class="status-badge">${statusMap[r.status] || r.status}</span>
          ${guestHtml}
          ${alertBannerHtml}
        </div>
      `;
    });
    html += `</div>`;
  }

  area.innerHTML = html;
  if (hasOverdue) playAlertBeep();
}

async function handleRoomCardClick(roomId) {
  const rooms = await window.wnApi.getAllRooms();
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;

  if (room.status === 'AVAILABLE') {
    preselectedRoomId = room.id;
    openOrFocusTab('tab-booking', 'รับจอง / Walk-in');
    return;
  }

  const tStat = getRoomTimeStatus(room);
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  let alertNotice = '';
  if (tStat.state === 'OVERDUE') {
    alertNotice = `<div style="background:#fee2e2;color:#991b1b;padding:10px;border-radius:8px;font-size:13px;font-weight:700;margin-bottom:12px;border:1px solid #fca5a5;">แจ้งเตือน: เลยกำหนดเช็กเอาต์มาแล้ว ${tStat.overMins} นาที กรุณาโทรสอบถามลูกค้าว่าจะพักต่อหรือเช็กเอาต์</div>`;
  } else if (tStat.state === 'SOON') {
    alertNotice = `<div style="background:#fef3c7;color:#92400e;padding:10px;border-radius:8px;font-size:13px;font-weight:700;margin-bottom:12px;border:1px solid #fcd34d;">แจ้งเตือนล่วงหน้า: ใกล้หมดเวลาอีก ${tStat.remainMins} นาที (กำหนดออก ${tStat.targetStr})</div>`;
  }

  let actionButtonsHtml = '';
  if (room.status === 'RESERVED' && room.active_bill_id) {
    actionButtonsHtml = `
      <button class="btn-primary" id="modal-btn-checkin">เช็กอินเข้าพักจริง (Check-in)</button>
      <button class="btn-secondary" id="modal-btn-print-bill">พิมพ์ใบจอง (WB-)</button>
      <button class="btn-secondary" id="modal-btn-print-rr3">พิมพ์ใบลงทะเบียน ร.ร. 3</button>
    `;
  } else if (room.status === 'OCCUPIED' && room.active_bill_id) {
    actionButtonsHtml = `
      <div style="background:#eff6ff;border:1px solid #bfdbfe;padding:10px;border-radius:8px;margin-bottom:4px;">
        <div style="font-size:12.5px;color:#1e40af;margin-bottom:6px;">
          <b>มัดจำกุญแจห้องนี้:</b> ${Number(room.active_key_deposit || 0).toLocaleString()} บาท
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <input type="number" id="modal-add-deposit-input" value="100" min="1" style="width:90px;padding:6px 8px;border:1px solid #93c5fd;border-radius:5px;font-weight:700;" placeholder="บาท" />
          <select id="modal-add-deposit-method" style="padding:6px;border:1px solid #93c5fd;border-radius:5px;font-size:12px;">
            <option value="CASH">เงินสด</option>
            <option value="TRANSFER">โอนเงิน</option>
          </select>
          <button class="btn-primary" id="modal-btn-add-key-deposit" style="flex:1;font-size:12px;padding:6px 8px;">+ รับมัดจำเพิ่ม</button>
        </div>
      </div>

      <div style="background:#f0fdf4;border:1px solid #bbf7d0;padding:10px;border-radius:8px;margin-bottom:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span style="font-size:12px;font-weight:700;color:#166534;">กรณีลูกค้าต้องการพักต่อ</span>
          <select id="modal-ext-method" style="padding:3px 6px;border:1px solid #86efac;border-radius:5px;font-size:12px;">
            <option value="CASH">ชำระเงินสด</option>
            <option value="TRANSFER">โอนเงิน</option>
          </select>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div style="display:flex;flex-direction:column;gap:4px;">
            <input type="number" id="modal-ext-hour-fee" value="50" min="0" style="width:100%;padding:5px 6px;border:1px solid #86efac;border-radius:5px;text-align:right;font-weight:700;" />
            <button class="btn-primary" id="modal-btn-ext-hour" style="font-size:12px;">+ ต่อเวลา 1 ชม.</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;">
            <input type="number" id="modal-ext-night-fee" value="${Number(room.price_per_night)}" min="0" style="width:100%;padding:5px 6px;border:1px solid #86efac;border-radius:5px;text-align:right;font-weight:700;" />
            <button class="btn-primary" id="modal-btn-ext-night" style="font-size:12px;">+ พักต่อ 1 คืน</button>
          </div>
        </div>
      </div>

      <div style="background:#fff1f2;border:1px solid #fecdd3;padding:10px;border-radius:8px;margin-bottom:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span style="font-size:12px;font-weight:700;color:#9f1239;">เช็กเอาต์คืนห้อง / คืนมัดจำ</span>
          <select id="modal-overtime-method" style="padding:3px 6px;border:1px solid #fda4af;border-radius:5px;font-size:12px;">
            <option value="CASH">ค่าปรับ: เงินสด</option>
            <option value="TRANSFER">ค่าปรับ: โอนเงิน</option>
          </select>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;font-size:12px;">
          <div><label>ค่าปรับออกเกินเวลา (บาท)</label><input type="number" id="modal-overtime-fee" value="0" min="0" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:5px;" /></div>
          <div><label>คืนเงินประกันกุญแจ (บาท)</label><input type="number" id="modal-deposit-refund" value="${Number(room.active_key_deposit || 0)}" min="0" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:5px;font-weight:700;color:#0f766e;" /></div>
        </div>
        <button class="btn-danger" id="modal-btn-checkout" style="width:100%;">ยืนยันเช็กเอาต์ & คืนกุญแจ (เปลี่ยนเป็นรอทำความสะอาด)</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
        <button class="btn-secondary" id="modal-btn-print-bill">พิมพ์ใบเสร็จรับเงิน (WN-)</button>
        <button class="btn-secondary" id="modal-btn-print-rr3">พิมพ์ใบลงทะเบียน ร.ร. 3</button>
      </div>
    `;
  } else if (room.status === 'CLEANING') {
    actionButtonsHtml = `<button class="btn-primary" id="modal-btn-cleaned">ทำความสะอาดเสร็จแล้ว (เปลี่ยนเป็นห้องว่าง)</button>`;
  }

  backdrop.innerHTML = `
    <div class="modal-box" style="max-width:480px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3>จัดการห้องพัก: ห้อง ${room.room_code} (${room.zone})</h3>
        <button id="modal-close-x" style="border:none;background:none;font-size:20px;cursor:pointer;">&times;</button>
      </div>
      ${alertNotice}
      ${room.active_customer_name ? `
        <div style="background:#f8fafc;padding:10px 12px;border-radius:8px;font-size:13px;line-height:1.6;margin-bottom:12px;border:1px solid #e2e8f0;">
          <div><b>ชื่อผู้เข้าพัก:</b> ${room.active_customer_name} | <b>โทร:</b> ${room.active_customer_phone || '-'}</div>
          <div><b>รูปแบบ:</b> ${room.active_stay_mode === 'SHORT_TIME' ? 'พักชั่วคราว' : 'พักค้างคืน'} | <b>ออก:</b> ${room.active_expected_checkout_at || room.active_check_out}</div>
          <div><b>ยอดรวมบิล:</b> ${Number(room.active_grand_total || 0).toLocaleString()} บาท (ชำระแล้ว ${Number(room.active_paid_amount || 0).toLocaleString()} บาท)</div>
        </div>
      ` : `<p style="font-size:13px;color:#64748b;margin-bottom:14px;">สถานะปัจจุบัน: รอแม่บ้านทำความสะอาด</p>`}
      <div style="display:flex;flex-direction:column;gap:8px;">${actionButtonsHtml}</div>
    </div>
  `;

  document.body.appendChild(backdrop);
  const closeModal = () => backdrop.remove();
  backdrop.querySelector('#modal-close-x').addEventListener('click', closeModal);

  const btnCheckin = backdrop.querySelector('#modal-btn-checkin');
  if (btnCheckin) {
    btnCheckin.addEventListener('click', async () => {
      await window.wnApi.checkinBill({ billId: room.active_bill_id, roomId: room.id, paidAmount: room.active_grand_total, paymentMethod: 'CASH' });
      closeModal();
      renderTabContent('tab-rooms');
    });
  }

  const btnAddKeyDeposit = backdrop.querySelector('#modal-btn-add-key-deposit');
  if (btnAddKeyDeposit) {
    btnAddKeyDeposit.addEventListener('click', async () => {
      const amount = parseFloat(document.getElementById('modal-add-deposit-input').value) || 0;
      const payMethod = document.getElementById('modal-add-deposit-method').value;
      if (amount <= 0) return alert('กรุณาระบุจำนวนเงินมัดจำกุญแจ');

      const currentDeposit = Number(room.active_key_deposit || 0);
      if (currentDeposit > 0) {
        const ok = confirm(
          `ห้อง ${room.room_code} มีมัดจำกุญแจอยู่แล้ว ${currentDeposit.toLocaleString()} บาท\n` +
          `ต้องการรับมัดจำเพิ่มอีก ${amount.toLocaleString()} บาท (รวมเป็น ${(currentDeposit + amount).toLocaleString()} บาท) กรณีเบิกกุญแจสำรองใช่หรือไม่?`
        );
        if (!ok) return;
      }

      await window.wnApi.addKeyDepositBill({
        billId: room.active_bill_id,
        amount,
        paymentMethod: payMethod,
        shiftId: currentShift.id,
        staffId: currentUser.id,
        staffName: currentUser.full_name
      });
      closeModal();
      renderTabContent('tab-rooms');
    });
  }

  const btnExtHour = backdrop.querySelector('#modal-btn-ext-hour');
  if (btnExtHour) {
    btnExtHour.addEventListener('click', async () => {
      const fee = parseFloat(document.getElementById('modal-ext-hour-fee').value) || 0;
      const payMethod = document.getElementById('modal-ext-method').value;
      await window.wnApi.extendStayBill({
        billId: room.active_bill_id, mode: 'HOURS', extraHours: 1, extraCharge: fee,
        paymentMethod: payMethod, shiftId: currentShift.id, staffId: currentUser.id, staffName: currentUser.full_name
      });
      closeModal();
      renderTabContent('tab-rooms');
    });
  }

  const btnExtNight = backdrop.querySelector('#modal-btn-ext-night');
  if (btnExtNight) {
    btnExtNight.addEventListener('click', async () => {
      const fee = parseFloat(document.getElementById('modal-ext-night-fee').value) || 0;
      const payMethod = document.getElementById('modal-ext-method').value;
      await window.wnApi.extendStayBill({
        billId: room.active_bill_id, mode: 'NIGHTS', extraNights: 1, extraCharge: fee,
        paymentMethod: payMethod, shiftId: currentShift.id, staffId: currentUser.id, staffName: currentUser.full_name
      });
      closeModal();
      renderTabContent('tab-rooms');
    });
  }

  const btnCheckout = backdrop.querySelector('#modal-btn-checkout');
  if (btnCheckout) {
    btnCheckout.addEventListener('click', async () => {
      const overtimeFee = parseFloat(document.getElementById('modal-overtime-fee').value) || 0;
      const overtimePayMethod = document.getElementById('modal-overtime-method').value;
      const keyDepositRefund = parseFloat(document.getElementById('modal-deposit-refund').value) || 0;
      if (!confirm(`ยืนยันการเช็กเอาต์ห้อง ${room.room_code}?\n- ค่าปรับเกินเวลา: ${overtimeFee} บาท\n- คืนมัดจำกุญแจ: ${keyDepositRefund} บาท`)) return;
      await window.wnApi.checkoutDetailedBill({
        billId: room.active_bill_id, roomId: room.id, overtimeFee, overtimePayMethod,
        keyDepositRefund, shiftId: currentShift.id, staffId: currentUser.id, staffName: currentUser.full_name
      });
      closeModal();
      renderTabContent('tab-rooms');
    });
  }

  const btnCleaned = backdrop.querySelector('#modal-btn-cleaned');
  if (btnCleaned) {
    btnCleaned.addEventListener('click', async () => {
      await window.wnApi.updateRoomStatus({ roomId: room.id, status: 'AVAILABLE' });
      closeModal();
      renderTabContent('tab-rooms');
    });
  }

  const btnPrintBill = backdrop.querySelector('#modal-btn-print-bill');
  if (btnPrintBill) {
    btnPrintBill.addEventListener('click', async () => {
      const res = await window.wnApi.lockAndPrintBill(room.active_bill_id);
      if (res.success) printBillA5Landscape(res.bill, systemInfo.settings);
    });
  }

  const btnPrintRr3 = backdrop.querySelector('#modal-btn-print-rr3');
  if (btnPrintRr3) {
    btnPrintRr3.addEventListener('click', async () => {
      const res = await window.wnApi.lockAndPrintBill(room.active_bill_id);
      if (res.success) printRegistrationRr3Single(res.bill, systemInfo.settings);
    });
  }
}
// ================= 2. หน้าฟอร์มรับจอง / WALK-IN =================
async function renderBookingTab(area) {
  const rooms = await window.wnApi.getAllRooms();
  const addons = await window.wnApi.getAllAddons();

  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const fmtDate = (d) => d.toISOString().split('T')[0];
  const stdCheckoutTime = (systemInfo?.settings?.standard_checkout_time) || '12:00';
  const shortTimeHours = parseInt((systemInfo?.settings?.short_time_hours) || '2', 10);

  let roomCheckboxesHtml = rooms.map(r => {
    const isChecked = (preselectedRoomId === r.id) ? 'checked' : '';
    const isAvail = r.status === 'AVAILABLE';
    const statusBadge = isAvail ? '<span style="color:#16a34a;font-size:11px;">(ว่าง)</span>' : '<span style="color:#dc2626;font-size:11px;">(ไม่ว่าง)</span>';
    return `
      <label class="multi-room-item" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;background:${isChecked ? 'var(--primary-light)' : '#fff'};cursor:pointer;font-size:12.5px;">
        <div style="display:flex;align-items:center;gap:7px;">
          <input type="checkbox" class="chk-room-box" value="${r.id}" data-code="${r.room_code}" data-avail="${isAvail ? '1' : '0'}" data-normal="${r.price_per_night}" data-weekend="${r.price_weekend || r.price_per_night}" data-short="${r.price_short_time || 250}" ${isChecked} style="width:16px;height:16px;cursor:pointer;" />
          <div>
            <b>ห้อง ${r.room_code}</b> ${statusBadge}
            <div style="font-size:11px;color:#64748b;">${r.zone} • ${r.room_type}</div>
          </div>
        </div>
        <div style="text-align:right;">
          <input type="number" class="inp-room-rate" data-room-id="${r.id}" value="${r.price_per_night}" style="width:72px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:5px;text-align:right;font-weight:700;font-size:12px;" />
          <div style="font-size:10px;color:#64748b;">บาท</div>
        </div>
      </label>
    `;
  }).join('');

  let addonButtonsHtml = addons.map(a => `
    <button type="button" class="btn-secondary btn-add-cart-item" data-id="${a.id}" data-name="${a.name}" data-price="${a.price}" style="font-size:12px;padding:6px 10px;">
      + ${a.name} (${a.price}฿)
    </button>
  `).join('');

  area.innerHTML = `
    <h2 style="margin-bottom:14px;">รับลูกค้า Walk-in / ลงบันทึกจองห้องพัก & ทะเบียนผู้พัก (ร.ร. 3)</h2>
    <div class="split-workspace">
      <div class="card-box">
        <div class="section-heading">1. ประเภทการทำรายการ & รูปแบบการเข้าพัก</div>
        <div class="radio-group" style="margin-bottom:8px;">
          <div class="radio-pill selected" id="type-walkin">รับลูกค้า Walk-in (ออกใบเสร็จ WN-)</div>
          <div class="radio-pill" id="type-booking">ลงบันทึกโทรจอง (ออกใบจอง WB-)</div>
        </div>
        <div class="radio-group">
          <div class="radio-pill selected" id="mode-overnight">พักค้างคืน (ออก ${stdCheckoutTime} น.)</div>
          <div class="radio-pill" id="mode-shorttime">พักชั่วคราว (${shortTimeHours} ชั่วโมง)</div>
        </div>

        <div class="section-heading">2. ข้อมูลผู้เข้าพัก / เจ้าภาพผู้จอง</div>
		
        <div class="form-grid-2">
          <div class="field-box" style="position:relative;">
            <label>ชื่อ-นามสกุล ผู้เข้าพัก / เจ้าภาพ * (พิมพ์เพื่อค้นหาลูกค้าเก่า หรือกรอกใหม่ได้ทันที)</label>
            <input type="text" id="bk-cust-name" placeholder="พิมพ์ชื่อ-นามสกุล หรือชื่อบริษัท..." autocomplete="off" required />
            <div id="bk-customer-dropdown" class="hidden" style="position:absolute;top:100%;left:0;right:0;background:#fff;border:1.5px solid #16a34a;border-radius:6px;max-height:190px;overflow-y:auto;z-index:99;box-shadow:0 6px 14px rgba(0,0,0,0.18);"></div>
          </div>
          <div class="field-box"><label>เบอร์โทรศัพท์ *</label><input type="text" id="bk-cust-phone" placeholder="08X-XXX-XXXX" /></div>
        </div>

        <div class="form-grid-3">
          <div class="field-box"><label>เลขบัตรประชาชน / Passport</label><input type="text" id="bk-cust-taxid" placeholder="1-XXXX-XXXXX-XX-X" /></div>
          <div class="field-box"><label>สัญชาติ</label><input type="text" id="bk-nationality" value="ไทย" /></div>
          <div class="field-box"><label>อาชีพ (ร.ร. 3)</label><input type="text" id="bk-occupation" placeholder="เช่น ค้าขาย, รับจ้าง" /></div>
        </div>

        <div class="field-box"><label>ที่อยู่ตามบัตรประชาชน</label><input type="text" id="bk-address" placeholder="ระบุที่อยู่สำหรับลงสมุดทะเบียน ร.ร. 3" /></div>

        <div class="form-grid-3">
          <div class="field-box"><label>มาจากที่ไหน</label><input type="text" id="bk-coming-from" placeholder="เช่น กรุงเทพฯ" /></div>
          <div class="field-box"><label>จะไปที่ไหนต่อ</label><input type="text" id="bk-going-to" placeholder="เช่น เชียงใหม่" /></div>
          <div class="field-box"><label>เลขทะเบียนรถ</label><input type="text" id="bk-vehicle" placeholder="เช่น กข 1234 สุโขทัย" /></div>
        </div>

        <div class="section-heading" style="display:flex;justify-content:space-between;align-items:center;">
          <span>3. เลือกห้องพัก (ติ๊กเลือกได้หลายห้องพร้อมกัน)</span>
          <div style="display:flex;gap:5px;">
            <button type="button" id="btn-select-all-avail" class="btn-primary" style="padding:3px 9px;font-size:11px;">เลือกห้องว่างทั้งหมด</button>
            <button type="button" id="btn-clear-rooms" class="btn-secondary" style="padding:3px 9px;font-size:11px;">ล้างที่เลือก</button>
            <button type="button" id="btn-all-normal" class="btn-secondary" style="padding:3px 9px;font-size:11px;">เรทธรรมดา</button>
            <button type="button" id="btn-all-weekend" class="btn-secondary" style="padding:3px 9px;font-size:11px;">เรทวันหยุด</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">${roomCheckboxesHtml}</div>

        <div class="form-grid-3">
          <div class="field-box"><label>วันที่เช็กอิน</label><input type="date" id="bk-checkin" value="${fmtDate(today)}" /></div>
          <div class="field-box"><label>วันที่เช็กเอาต์</label><input type="date" id="bk-checkout" value="${fmtDate(tomorrow)}" /></div>
          <div class="field-box"><label>จำนวนคืน / รอบ</label><input type="number" id="bk-nights" value="1" min="1" readonly style="background:#f1f5f9;font-weight:700;" /></div>
        </div>

        <div class="field-box"><label>ส่วนลดรวมทั้งบิล (บาท)</label><input type="number" id="bk-discount" value="0" min="0" /></div>

        <div class="section-heading">4. รายการเสริม / ของเบ็ดเตล็ด</div>
        <div class="field-box"><label>เงินประกันกุญแจ (บาท)</label><input type="number" id="bk-key-deposit" value="0" min="0" /></div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">${addonButtonsHtml || '<span style="font-size:12px;color:#64748b;">ยังไม่มีรายการเสริม</span>'}</div>
        <div id="addon-cart-list" style="border:1px solid #cbd5e1;border-radius:6px;padding:8px;background:#f8fafc;min-height:44px;margin-bottom:10px;">
          <span style="font-size:12px;color:#64748b;">ยังไม่ได้เลือกรายการเสริม</span>
        </div>

        <div class="section-heading">5. การชำระเงินและแนบสลิปโอนเงิน</div>
        <div class="form-grid-3">
          <div class="field-box">
            <label>วิธีชำระเงิน</label>
            <select id="bk-pay-method">
              <option value="CASH">เงินสด (Cash)</option>
              <option value="TRANSFER">โอนเงินผ่านธนาคาร</option>
              <option value="UNPAID">ยังไม่ชำระ / มัดจำบางส่วน</option>
            </select>
          </div>
          <div class="field-box"><label>ยอดที่รับชำระจริง / มัดจำ (บาท)</label><input type="number" id="bk-paid" value="0" /></div>
          <div class="field-box">
            <label>แนบรูปสลิปในเครื่อง</label>
            <button type="button" id="btn-attach-slip" class="btn-secondary">เลือกรูปสลิป...</button>
            <span id="slip-file-label" style="font-size:11px;color:#0f766e;">ยังไม่ได้แนบไฟล์</span>
          </div>
        </div>
      </div>

      <div class="card-box" style="position:sticky;top:0;">
        <div class="section-heading">สรุปยอดค่าใช้จ่ายและการออกเอกสาร</div>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:16px;font-size:14px;line-height:2;">
          <div style="display:flex;justify-content:space-between;"><span>ห้องที่เลือก (<b id="sum-room-count">0</b> ห้อง):</span><b id="sum-room-names" style="color:var(--primary-dark);">-</b></div>
          <div style="display:flex;justify-content:space-between;"><span>ค่าห้องพักรวม (<span id="sum-nights">1</span> คืน/รอบ):</span><b id="sum-room-total">0.00 บาท</b></div>
          <div style="display:flex;justify-content:space-between;"><span>ค่าบริการเสริม / ของเบ็ดเตล็ด:</span><b id="sum-addon-total">0.00 บาท</b></div>
          <div style="display:flex;justify-content:space-between;color:#dc2626;"><span>ส่วนลด:</span><b id="sum-discount">-0.00 บาท</b></div>
          <hr style="margin:8px 0;border-color:#cbd5e1;" />
          <div style="display:flex;justify-content:space-between;font-size:18px;color:var(--primary-dark);"><b>ยอดรวมสุทธิ:</b><b id="sum-grand-total">0.00 บาท</b></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:18px;">
          <button type="button" id="btn-save-and-print" class="btn-primary" style="font-size:15px;padding:13px;">บันทึกข้อมูล และ สั่งพิมพ์ใบเสร็จ / ใบจอง (A5 แนวนอน)</button>
          <button type="button" id="btn-save-print-rr3" class="btn-secondary" style="font-size:14px;padding:11px;">บันทึกข้อมูล และ พิมพ์ใบลงทะเบียนเข้าพัก (ร.ร. 3)</button>
          <button type="button" id="btn-save-only" class="btn-secondary" style="font-size:13px;">บันทึกข้อมูลอย่างเดียว (ยังไม่พิมพ์)</button>
        </div>
      </div>
    </div>
  `;

  let selectedDocType = 'RECEIPT';
  let selectedStayMode = 'OVERNIGHT';
  let attachedSlipFile = '';
  let addonCart = [];

  const checkinInput = document.getElementById('bk-checkin');
  const checkoutInput = document.getElementById('bk-checkout');
  const nightsInput = document.getElementById('bk-nights');
  const discountInput = document.getElementById('bk-discount');
  const paidInput = document.getElementById('bk-paid');

  function getSelectedRooms() {
    const selected = [];
    document.querySelectorAll('.chk-room-box:checked').forEach(chk => {
      const roomId = parseInt(chk.value, 10);
      const rateEl = document.querySelector(`.inp-room-rate[data-room-id="${roomId}"]`);
      selected.push({ room_id: roomId, room_code: chk.dataset.code, room_rate: parseFloat(rateEl.value) || 0 });
    });
    return selected;
  }

  function recalculateTotals() {
    let diffDays = 1;
    if (selectedStayMode === 'OVERNIGHT') {
      const d1 = new Date(checkinInput.value);
      const d2 = new Date(checkoutInput.value);
      diffDays = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
      if (isNaN(diffDays) || diffDays < 1) diffDays = 1;
    }
    nightsInput.value = diffDays;

    const selectedRooms = getSelectedRooms();
    const roomTotal = selectedRooms.reduce((sum, r) => sum + r.room_rate, 0) * diffDays;
    const addonTotal = addonCart.reduce((sum, it) => sum + (it.price * it.qty), 0);
    const discount = parseFloat(discountInput.value) || 0;
    const grandTotal = Math.max(0, roomTotal + addonTotal - discount);

    document.getElementById('sum-room-count').textContent = selectedRooms.length;
    document.getElementById('sum-room-names').textContent = selectedRooms.length > 0 ? selectedRooms.map(r => r.room_code).join(', ') : '-';
    document.getElementById('sum-nights').textContent = diffDays;
    document.getElementById('sum-room-total').textContent = roomTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' บาท';
    document.getElementById('sum-addon-total').textContent = addonTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' บาท';
    document.getElementById('sum-discount').textContent = '-' + discount.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' บาท';
    document.getElementById('sum-grand-total').textContent = grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' บาท';

    if (document.getElementById('bk-pay-method').value !== 'UNPAID') paidInput.value = grandTotal;
    document.querySelectorAll('.chk-room-box').forEach(chk => {
      chk.closest('.multi-room-item').style.background = chk.checked ? 'var(--primary-light)' : '#fff';
    });
  }

  document.querySelectorAll('.chk-room-box').forEach(chk => chk.addEventListener('change', recalculateTotals));
  document.querySelectorAll('.inp-room-rate').forEach(inp => inp.addEventListener('input', recalculateTotals));

  document.getElementById('btn-select-all-avail').addEventListener('click', () => {
    document.querySelectorAll('.chk-room-box').forEach(chk => { if (chk.dataset.avail === '1') chk.checked = true; });
    recalculateTotals();
  });
  document.getElementById('btn-clear-rooms').addEventListener('click', () => {
    document.querySelectorAll('.chk-room-box').forEach(chk => { chk.checked = false; });
    recalculateTotals();
  });
  document.getElementById('btn-all-normal').addEventListener('click', () => {
    document.querySelectorAll('.chk-room-box').forEach(chk => {
      document.querySelector(`.inp-room-rate[data-room-id="${chk.value}"]`).value = chk.dataset.normal;
    });
    recalculateTotals();
  });
  document.getElementById('btn-all-weekend').addEventListener('click', () => {
    document.querySelectorAll('.chk-room-box').forEach(chk => {
      document.querySelector(`.inp-room-rate[data-room-id="${chk.value}"]`).value = chk.dataset.weekend;
    });
    recalculateTotals();
  });

  document.getElementById('mode-overnight').addEventListener('click', () => {
    selectedStayMode = 'OVERNIGHT';
    document.getElementById('mode-overnight').classList.add('selected');
    document.getElementById('mode-shorttime').classList.remove('selected');
    document.querySelectorAll('.chk-room-box').forEach(chk => {
      document.querySelector(`.inp-room-rate[data-room-id="${chk.value}"]`).value = chk.dataset.normal;
    });
    recalculateTotals();
  });

  document.getElementById('mode-shorttime').addEventListener('click', () => {
    selectedStayMode = 'SHORT_TIME';
    document.getElementById('mode-shorttime').classList.add('selected');
    document.getElementById('mode-overnight').classList.remove('selected');
    document.querySelectorAll('.chk-room-box').forEach(chk => {
      document.querySelector(`.inp-room-rate[data-room-id="${chk.value}"]`).value = chk.dataset.short;
    });
    recalculateTotals();
  });

  function renderAddonCart() {
    const cartBox = document.getElementById('addon-cart-list');
    if (addonCart.length === 0) {
      cartBox.innerHTML = '<span style="font-size:12px;color:#64748b;">ยังไม่ได้เลือกรายการเสริม</span>';
    } else {
      cartBox.innerHTML = addonCart.map((item, idx) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px dashed #cbd5e1;font-size:13px;">
          <span><b>${item.name}</b> (${item.price}฿/หน่วย)</span>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="btn-secondary" style="padding:2px 8px;" onclick="window.changeAddonQty(${idx}, -1)">-</button>
            <b>${item.qty}</b>
            <button type="button" class="btn-secondary" style="padding:2px 8px;" onclick="window.changeAddonQty(${idx}, 1)">+</button>
            <span style="min-width:65px;text-align:right;font-weight:700;">${(item.price * item.qty).toLocaleString()}฿</span>
          </div>
        </div>
      `).join('');
    }
    recalculateTotals();
  }

  window.changeAddonQty = (idx, delta) => {
    addonCart[idx].qty += delta;
    if (addonCart[idx].qty <= 0) addonCart.splice(idx, 1);
    renderAddonCart();
  };

  document.querySelectorAll('.btn-add-cart-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id, name = btn.dataset.name, price = parseFloat(btn.dataset.price);
      const found = addonCart.find(x => x.id === id);
      if (found) found.qty += 1; else addonCart.push({ id, name, price, qty: 1 });
      renderAddonCart();
    });
  });

  checkinInput.addEventListener('change', recalculateTotals);
  checkoutInput.addEventListener('change', recalculateTotals);
  discountInput.addEventListener('input', recalculateTotals);

  document.getElementById('type-walkin').addEventListener('click', () => {
    selectedDocType = 'RECEIPT';
    document.getElementById('type-walkin').classList.add('selected');
    document.getElementById('type-booking').classList.remove('selected');
  });
  document.getElementById('type-booking').addEventListener('click', () => {
    selectedDocType = 'BOOKING';
    document.getElementById('type-booking').classList.add('selected');
    document.getElementById('type-walkin').classList.remove('selected');
  });

  document.getElementById('btn-attach-slip').addEventListener('click', async () => {
    const res = await window.wnApi.selectAndCopySlip();
    if (!res.canceled) {
      attachedSlipFile = res.fileName;
      document.getElementById('slip-file-label').textContent = `แนบแล้ว: ${res.fileName}`;
    }
  });

  recalculateTotals();

  const custNameInput = document.getElementById('bk-cust-name');
  const cusDropdown = document.getElementById('bk-customer-dropdown');
  custNameInput.addEventListener('input', async () => {
    const kw = custNameInput.value.trim();
    if (kw.length < 2) return cusDropdown.classList.add('hidden');
    const matches = await window.wnApi.searchCustomers(kw);
    if (!matches || matches.length === 0) return cusDropdown.classList.add('hidden');
    cusDropdown.innerHTML = matches.map(c => `
      <div class="cus-opt-item" style="padding:8px 10px;border-bottom:1px solid #f1f5f9;cursor:pointer;font-size:12.5px;" data-cus='${JSON.stringify(c).replace(/'/g, "&#39;")}'>
        <b>[${c.cus_id}] ${c.cust_name}</b> ${c.cust_phone ? `(${c.cust_phone})` : ''}
        <div style="font-size:11px;color:#64748b;">${c.cust_address || '-'}</div>
      </div>
    `).join('');
    cusDropdown.classList.remove('hidden');
    cusDropdown.querySelectorAll('.cus-opt-item').forEach(item => {
      item.addEventListener('click', () => {
        const c = JSON.parse(item.dataset.cus);
        custNameInput.value = c.cust_name || '';
        document.getElementById('bk-cust-phone').value = c.cust_phone || '';
        document.getElementById('bk-cust-taxid').value = c.cust_tax_id || '';
        document.getElementById('bk-nationality').value = c.nationality || 'ไทย';
        document.getElementById('bk-occupation').value = c.occupation || '';
        document.getElementById('bk-address').value = c.cust_address || '';
        cusDropdown.classList.add('hidden');
      });
    });
  });

  // ซ่อนรายการแนะนำเมื่อคลิกพื้นที่อื่น
  document.addEventListener('click', (e) => {
    if (e.target !== custNameInput && !cusDropdown.contains(e.target)) {
      cusDropdown.classList.add('hidden');
    }
  });

  async function saveBookingRecord(printMode) {
    const custName = document.getElementById('bk-cust-name').value.trim();
    if (!custName) return alert('กรุณากรอกชื่อ-นามสกุลผู้เข้าพัก / เจ้าภาพ');
    const selectedRooms = getSelectedRooms();
    if (selectedRooms.length === 0) return alert('กรุณาติ๊กเลือกห้องพักอย่างน้อย 1 ห้อง');

    const nights = parseInt(nightsInput.value, 10) || 1;
    const addonTotal = addonCart.reduce((sum, it) => sum + (it.price * it.qty), 0);
    const discount = parseFloat(discountInput.value) || 0;

    let expectedCheckoutAt = null;
    const pad = (n) => String(n).padStart(2, '0');
    if (selectedStayMode === 'SHORT_TIME') {
      const exp = new Date();
      exp.setHours(exp.getHours() + shortTimeHours);
      expectedCheckoutAt = `${exp.getFullYear()}-${pad(exp.getMonth() + 1)}-${pad(exp.getDate())} ${pad(exp.getHours())}:${pad(exp.getMinutes())}:00`;
    } else {
      expectedCheckoutAt = `${checkoutInput.value} ${stdCheckoutTime}:00`;
    }

    const payload = {
      doc_type: selectedDocType,
      stay_mode: selectedStayMode,
      customer_name: custName,
      customer_phone: document.getElementById('bk-cust-phone').value.trim(),
      customer_tax_id: document.getElementById('bk-cust-taxid').value.trim(),
      customer_address: document.getElementById('bk-address').value.trim(),
      nationality: document.getElementById('bk-nationality').value.trim() || 'ไทย',
      occupation: document.getElementById('bk-occupation').value.trim(),
      coming_from: document.getElementById('bk-coming-from').value.trim(),
      going_to: document.getElementById('bk-going-to').value.trim(),
      vehicle_plate: document.getElementById('bk-vehicle').value.trim(),
      rooms: selectedRooms,
      check_in_date: checkinInput.value,
      check_out_date: checkoutInput.value,
      expected_checkout_at: expectedCheckoutAt,
      nights,
      addon_details: addonCart.length > 0 ? JSON.stringify(addonCart) : '',
      addon_total: addonTotal,
      discount_amount: discount,
      payment_method: document.getElementById('bk-pay-method').value,
      paid_amount: parseFloat(paidInput.value) || 0,
      key_deposit_amount: parseFloat(document.getElementById('bk-key-deposit').value) || 0,
      slip_image_path: attachedSlipFile,
      shift_id: currentShift.id,
      created_by_user_id: currentUser.id
    };

    await window.wnApi.saveCustomer({
      cust_name: custName, cust_phone: payload.customer_phone, cust_tax_id: payload.customer_tax_id,
      cust_address: payload.customer_address, nationality: payload.nationality, occupation: payload.occupation
    });

    const res = await window.wnApi.createMultiBill(payload);
    if (!res.success) return alert(res.message);

    preselectedRoomId = null;
    if (printMode === 'BILL') {
      const printRes = await window.wnApi.lockAndPrintGroupBill(res.billIds);
      if (printRes.success) printBillA5Landscape(printRes.bills, systemInfo.settings);
    } else if (printMode === 'RR3') {
      const printRes = await window.wnApi.lockAndPrintGroupBill(res.billIds);
      if (printRes.success && printRes.bills.length > 0) printRegistrationRr3Single(printRes.bills[0], systemInfo.settings);
    } else {
      alert(`บันทึกข้อมูลเรียบร้อยแล้ว (จำนวน ${selectedRooms.length} ห้อง)`);
    }
    openOrFocusTab('tab-rooms', 'ผังห้องพักวันนี้');
  }

  document.getElementById('btn-save-and-print').addEventListener('click', () => saveBookingRecord('BILL'));
  document.getElementById('btn-save-print-rr3').addEventListener('click', () => saveBookingRecord('RR3'));
  document.getElementById('btn-save-only').addEventListener('click', () => saveBookingRecord('NONE'));
}

// ================= 3. หน้าจัดการห้องพักและสินค้าบริการเสริม =================
async function renderManageRoomsAndAddonsTab(area) {
  const rooms = await window.wnApi.getAllRooms();
  const addons = await window.wnApi.getAllAddons();

  let roomRows = rooms.map(r => `
    <tr style="border-bottom:1px solid #e2e8f0;">
      <td style="padding:8px;"><b>${r.room_code}</b></td>
      <td style="padding:8px;">${r.zone}</td>
      <td style="padding:8px;">${r.room_type}</td>
      <td style="padding:8px;text-align:right;">${Number(r.price_per_night).toLocaleString()}฿</td>
      <td style="padding:8px;text-align:right;">${Number(r.price_weekend || r.price_per_night).toLocaleString()}฿</td>
      <td style="padding:8px;text-align:right;">${Number(r.price_short_time || 250).toLocaleString()}฿</td>
      <td style="padding:8px;text-align:center;">
        <button class="btn-secondary" style="padding:4px 8px;font-size:11px;" onclick='window.editRoomForm(${JSON.stringify(r)})'>แก้ไข</button>
        <button class="btn-danger" style="padding:4px 8px;font-size:11px;" onclick="window.deleteRoomItem(${r.id}, '${r.room_code}')">ลบ</button>
      </td>
    </tr>
  `).join('');

  let addonRows = addons.map(a => `
    <tr style="border-bottom:1px solid #e2e8f0;">
      <td style="padding:8px;"><b>${a.name}</b></td>
      <td style="padding:8px;text-align:right;">${Number(a.price).toLocaleString()}฿</td>
      <td style="padding:8px;text-align:center;">
        <button class="btn-secondary" style="padding:4px 8px;font-size:11px;" onclick='window.editAddonForm(${JSON.stringify(a)})'>แก้ไข</button>
        <button class="btn-danger" style="padding:4px 8px;font-size:11px;" onclick="window.deleteAddonItem(${a.id}, '${a.name}')">ลบ</button>
      </td>
    </tr>
  `).join('');

  area.innerHTML = `
    <h2 style="margin-bottom:14px;">ตั้งค่าห้องพัก ราคา และรายการเสริม / ของเบ็ดเตล็ด</h2>
    <div style="display:grid;grid-template-columns:1.35fr 0.65fr;gap:20px;align-items:start;">
      <div class="card-box">
        <div class="section-heading">จัดการห้องพักและเรทราคา (ธรรมดา / วันหยุด / ชั่วคราว)</div>
        <div class="form-grid-3" style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;margin-bottom:14px;">
          <input type="hidden" id="rm-id" />
          <div class="field-box"><label>รหัสห้อง *</label><input type="text" id="rm-code" placeholder="เช่น D1, V1" /></div>
          <div class="field-box"><label>โซน *</label><input type="text" id="rm-zone" placeholder="เช่น โซน D" /></div>
          <div class="field-box"><label>ประเภทเตียง *</label><input type="text" id="rm-type" placeholder="เช่น เตียงเดี่ยว 6 ฟุต" /></div>
          <div class="field-box"><label>ราคาวันธรรมดา (฿)</label><input type="number" id="rm-normal" value="500" /></div>
          <div class="field-box"><label>ราคาวันหยุด (฿)</label><input type="number" id="rm-weekend" value="600" /></div>
          <div class="field-box"><label>ราคาชั่วคราว (฿)</label><input type="number" id="rm-short" value="250" /></div>
          <div class="field-box" style="justify-content:flex-end;">
            <button type="button" id="btn-save-room" class="btn-primary">บันทึกห้องพัก</button>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
              <th style="padding:8px;text-align:left;">ห้อง</th>
              <th style="padding:8px;text-align:left;">โซน</th>
              <th style="padding:8px;text-align:left;">ประเภท</th>
              <th style="padding:8px;text-align:right;">ธรรมดา</th>
              <th style="padding:8px;text-align:right;">วันหยุด</th>
              <th style="padding:8px;text-align:right;">ชั่วคราว</th>
              <th style="padding:8px;text-align:center;">จัดการ</th>
            </tr>
          </thead>
          <tbody>${roomRows}</tbody>
        </table>
      </div>

      <div class="card-box">
        <div class="section-heading">จัดการสินค้า / บริการเสริม</div>
        <div style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;margin-bottom:14px;">
          <input type="hidden" id="ad-id" />
          <div class="field-box"><label>ชื่อรายการ *</label><input type="text" id="ad-name" placeholder="เช่น เตียงเสริม, น้ำแข็ง" /></div>
          <div class="form-grid-2">
            <div class="field-box"><label>ราคาต่อหน่วย (฿)</label><input type="number" id="ad-price" value="100" /></div>
            <div class="field-box" style="justify-content:flex-end;">
              <button type="button" id="btn-save-addon" class="btn-primary">บันทึกรายการ</button>
            </div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
              <th style="padding:8px;text-align:left;">รายการ</th>
              <th style="padding:8px;text-align:right;">ราคา</th>
              <th style="padding:8px;text-align:center;">จัดการ</th>
            </tr>
          </thead>
          <tbody>${addonRows}</tbody>
        </table>
      </div>
    </div>
  `;

  window.editRoomForm = (r) => {
    document.getElementById('rm-id').value = r.id;
    document.getElementById('rm-code').value = r.room_code;
    document.getElementById('rm-zone').value = r.zone;
    document.getElementById('rm-type').value = r.room_type;
    document.getElementById('rm-normal').value = r.price_per_night;
    document.getElementById('rm-weekend').value = r.price_weekend || r.price_per_night;
    document.getElementById('rm-short').value = r.price_short_time || 250;
  };

  window.deleteRoomItem = async (id, code) => {
    if (!confirm(`ต้องการลบห้อง ${code} ใช่หรือไม่?`)) return;
    const res = await window.wnApi.deleteRoom(id);
    if (!res.success) alert(res.message);
    else renderTabContent('tab-manage-rooms');
  };

  document.getElementById('btn-save-room').addEventListener('click', async () => {
    const code = document.getElementById('rm-code').value.trim();
    const zone = document.getElementById('rm-zone').value.trim();
    const type = document.getElementById('rm-type').value.trim();
    if (!code || !zone || !type) return alert('กรุณากรอกรหัสห้อง โซน และประเภทให้ครบ');

    await window.wnApi.saveRoom({
      id: document.getElementById('rm-id').value ? parseInt(document.getElementById('rm-id').value, 10) : null,
      room_code: code,
      zone,
      room_type: type,
      price_per_night: parseFloat(document.getElementById('rm-normal').value) || 0,
      price_weekend: parseFloat(document.getElementById('rm-weekend').value) || 0,
      price_short_time: parseFloat(document.getElementById('rm-short').value) || 250
    });
    renderTabContent('tab-manage-rooms');
  });

  window.editAddonForm = (a) => {
    document.getElementById('ad-id').value = a.id;
    document.getElementById('ad-name').value = a.name;
    document.getElementById('ad-price').value = a.price;
  };

  window.deleteAddonItem = async (id, name) => {
    if (!confirm(`ต้องการลบรายการ "${name}" ใช่หรือไม่?`)) return;
    await window.wnApi.deleteAddon(id);
    renderTabContent('tab-manage-rooms');
  };

  document.getElementById('btn-save-addon').addEventListener('click', async () => {
    const name = document.getElementById('ad-name').value.trim();
    if (!name) return alert('กรุณากรอกชื่อรายการ');
    await window.wnApi.saveAddon({
      id: document.getElementById('ad-id').value ? parseInt(document.getElementById('ad-id').value, 10) : null,
      name,
      price: parseFloat(document.getElementById('ad-price').value) || 0
    });
    renderTabContent('tab-manage-rooms');
  });
}

// ================= 4. หน้าข้อมูลรีสอร์ท & ตั้งค่าเวลาแจ้งเตือนเช็กเอาต์ =================
async function renderResortInfoTab(area) {
  systemInfo = await window.wnApi.getSystemInfo();
  const s = systemInfo.settings;

  area.innerHTML = `
    <h2 style="margin-bottom:14px;">ตั้งค่าข้อมูลรีสอร์ท โลโก้ บัญชีรับโอน และเวลาแจ้งเตือนเช็กเอาต์</h2>
    <div class="card-box" style="max-width:740px;">
      <div class="section-heading">โลโก้ของรีสอร์ท / โรงแรม (แยก 2 แบบ: สีสันสำหรับหน้าแอป และ ขาว-ดำสำหรับหัวบิล)</div>
      <div class="form-grid-2" style="margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:12px;background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #cbd5e1;">
          <img id="preview-resort-logo" src="${s.resort_logo_data || 'wn-logo.png'}" onerror="this.onerror=null;this.src='../Wn-icon.ico';" style="width:64px;height:64px;object-fit:contain;border:1px solid #cbd5e1;border-radius:10px;background:#fff;padding:4px;" />
          <div style="flex:1;">
            <div style="font-size:12.5px;font-weight:700;color:#0f766e;margin-bottom:4px;">1. โลโก้หน้าแอป &amp; ล็อกอิน (แบบสี)</div>
            <input type="file" id="inp-upload-logo" accept="image/png, image/jpeg, image/webp" style="font-size:11.5px;width:100%;" />
            <button type="button" id="btn-clear-logo" class="btn-secondary" style="padding:2px 8px;font-size:11px;margin-top:5px;">ล้างโลโก้สี</button>
            <input type="hidden" id="set-logo-data" value="${s.resort_logo_data || ''}" />
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:12px;background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #cbd5e1;">
          <img id="preview-bill-logo" src="${s.resort_bill_logo_data || s.resort_logo_data || 'wn-logo.png'}" onerror="this.onerror=null;this.src='../Wn-icon.ico';" style="width:64px;height:64px;object-fit:contain;border:1px solid #cbd5e1;border-radius:10px;background:#fff;padding:4px;" />
          <div style="flex:1;">
            <div style="font-size:12.5px;font-weight:700;color:#1e293b;margin-bottom:4px;">2. โลโก้หัวใบเสร็จ A5 (ขาว-ดำ / ลายเส้น)</div>
            <input type="file" id="inp-upload-bill-logo" accept="image/png, image/jpeg, image/webp" style="font-size:11.5px;width:100%;" />
            <button type="button" id="btn-clear-bill-logo" class="btn-secondary" style="padding:2px 8px;font-size:11px;margin-top:5px;">ล้างโลโก้หัวบิล</button>
            <input type="hidden" id="set-bill-logo-data" value="${s.resort_bill_logo_data || ''}" />
          </div>
        </div>
      </div>

      <div class="form-grid-2">
        <div class="field-box"><label>ชื่อรีสอร์ท (ภาษาไทย)</label><input type="text" id="set-name-th" value="${s.resort_name_th || ''}" /></div>
        <div class="field-box"><label>ชื่อรีสอร์ท (ภาษาอังกฤษ)</label><input type="text" id="set-name-en" value="${s.resort_name_en || ''}" /></div>
      </div>
      <div class="field-box"><label>ที่อยู่รีสอร์ท</label><input type="text" id="set-address" value="${s.resort_address || ''}" /></div>
      <div class="form-grid-2">
        <div class="field-box"><label>เบอร์โทรศัพท์</label><input type="text" id="set-phone" value="${s.resort_phone || ''}" /></div>
        <div class="field-box"><label>เลขประจำตัวผู้เสียภาษี</label><input type="text" id="set-tax" value="${s.resort_tax_id || ''}" /></div>
      </div>
      <div class="section-heading">ตั้งค่าเวลาเช็กเอาต์และการแจ้งเตือนล่วงหน้า</div>
      <div class="form-grid-3">
        <div class="field-box"><label>เวลาเช็กเอาต์มาตรฐาน (ค้างคืน)</label><input type="time" id="set-std-out" value="${s.standard_checkout_time || '12:00'}" /></div>
        <div class="field-box"><label>แจ้งเตือนล่วงหน้าก่อนออก (นาที)</label><input type="number" id="set-warn-mins" value="${s.checkout_warn_minutes || '30'}" min="5" /></div>
        <div class="field-box"><label>ระยะเวลาพักชั่วคราว (ชั่วโมง)</label><input type="number" id="set-short-hrs" value="${s.short_time_hours || '2'}" min="1" /></div>
      </div>
      <div class="section-heading">บัญชีธนาคารสำหรับรับโอนเงิน</div>
      <div class="form-grid-3">
        <div class="field-box"><label>ธนาคาร</label><input type="text" id="set-bank" value="${s.bank_name || ''}" /></div>
        <div class="field-box"><label>เลขที่บัญชี</label><input type="text" id="set-acc-no" value="${s.bank_account_no || ''}" /></div>
        <div class="field-box"><label>ชื่อบัญชี</label><input type="text" id="set-acc-name" value="${s.bank_account_name || ''}" /></div>
      </div>
      <button type="button" id="btn-save-resort" class="btn-primary" style="margin-top:10px;">บันทึกการตั้งค่าทั้งหมด</button>
    </div>
  `;

  // ฟังก์ชันย่อรูปภาพอัตโนมัติ (ใช้ร่วมกันทั้งโลโก้แอป และ โลโก้หัวบิล)
  function bindLogoUploader(fileInputId, hiddenInputId, previewImgId) {
    document.getElementById(fileInputId).addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxSize = 260;
          let w = img.width, h = img.height;
          if (w > maxSize || h > maxSize) {
            if (w > h) { h = Math.round((h * maxSize) / w); w = maxSize; }
            else { w = Math.round((w * maxSize) / h); h = maxSize; }
          }
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/png');
          document.getElementById(hiddenInputId).value = dataUrl;
          document.getElementById(previewImgId).src = dataUrl;
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  bindLogoUploader('inp-upload-logo', 'set-logo-data', 'preview-resort-logo');
  bindLogoUploader('inp-upload-bill-logo', 'set-bill-logo-data', 'preview-bill-logo');

  document.getElementById('btn-clear-logo').addEventListener('click', () => {
    document.getElementById('set-logo-data').value = '';
    document.getElementById('preview-resort-logo').src = 'wn-logo.png';
    document.getElementById('inp-upload-logo').value = '';
  });

  document.getElementById('btn-clear-bill-logo').addEventListener('click', () => {
    document.getElementById('set-bill-logo-data').value = '';
    document.getElementById('preview-bill-logo').src = document.getElementById('set-logo-data').value || 'wn-logo.png';
    document.getElementById('inp-upload-bill-logo').value = '';
  });

  document.getElementById('btn-save-resort').addEventListener('click', async () => {
    const logoData = document.getElementById('set-logo-data').value;
    const billLogoData = document.getElementById('set-bill-logo-data').value;
    const nameTh = document.getElementById('set-name-th').value.trim();
    await window.wnApi.updateSettings({
      resort_logo_data: logoData,
      resort_bill_logo_data: billLogoData,
      resort_name_th: nameTh,
      resort_name_en: document.getElementById('set-name-en').value.trim(),
      resort_address: document.getElementById('set-address').value.trim(),
      resort_phone: document.getElementById('set-phone').value.trim(),
      resort_tax_id: document.getElementById('set-tax').value.trim(),
      standard_checkout_time: document.getElementById('set-std-out').value || '12:00',
      checkout_warn_minutes: document.getElementById('set-warn-mins').value || '30',
      short_time_hours: document.getElementById('set-short-hrs').value || '2',
      bank_name: document.getElementById('set-bank').value.trim(),
      bank_account_no: document.getElementById('set-acc-no').value.trim(),
      bank_account_name: document.getElementById('set-acc-name').value.trim()
    });
    systemInfo = await window.wnApi.getSystemInfo();
    document.getElementById('status-resort').textContent = nameTh;
    document.getElementById('login-resort-name').textContent = nameTh || 'Wn-Stay App';
    const brandTitle = document.querySelector('.brand-title');
    if (brandTitle && nameTh) brandTitle.textContent = nameTh;
    const topLogo = document.querySelector('.brand-logo');
    const loginLogo = document.getElementById('login-resort-logo');
    if (logoData) {
      if (topLogo) {
        topLogo.style.width = '62px';//ขนาดโลโก้
        topLogo.style.height = '62px';//ขนาดโลโก้
        topLogo.style.padding = '2px';
        topLogo.style.overflow = 'hidden';
        topLogo.style.flexShrink = '0';
        topLogo.innerHTML = `<img src="${logoData}" style="width:100%;height:100%;object-fit:contain;border-radius:8px;background:#fff;" />`;
      }
      if (loginLogo) loginLogo.src = logoData;
    } else {
      if (topLogo) {
        topLogo.style.width = '';
        topLogo.style.height = '';
        topLogo.style.padding = '';
        topLogo.textContent = 'WN';
      }
      if (loginLogo) loginLogo.src = 'wn-logo.png';
    }
    alert('บันทึกการตั้งค่าและโลโก้เรียบร้อยแล้ว');
  });
}

// ================= 5. หน้าตัวเสริมจิ๊กซอว์ (Add-ons & Supabase Cloud Sync) =================
async function renderAddonsStoreTab(area) {
  const modules = await window.wnApi.getAddonModules();
  const pendingOutbox = await window.wnApi.getPendingSyncOutbox();
  const s = systemInfo.settings || {};

  const cardsHtml = modules.map(m => {
    const isEnabled = Number(m.is_enabled) === 1;
    const isCore = m.module_code === 'CORE_PMS';
    return `
      <div class="card-box" style="border-left:5px solid ${isEnabled ? '#16a34a' : '#94a3b8'};display:flex;justify-content:space-between;align-items:center;gap:14px;">
        <div>
          <div style="font-size:15px;font-weight:800;color:var(--primary-dark);">
            ${m.module_name || m.module_name_th || m.module_code}
            <span style="font-size:11px;padding:2px 8px;border-radius:10px;margin-left:6px;background:${isEnabled ? '#dcfce7' : '#f1f5f9'};color:${isEnabled ? '#166534' : '#475569'};">
              ${isEnabled ? 'เปิดใช้งานแล้ว' : 'ปิดอยู่'}
            </span>
          </div>
          <div style="font-size:12.5px;color:#475569;margin-top:4px;">${m.description || ''}</div>
          <div style="font-size:11px;color:#94a3b8;margin-top:3px;">รหัสโมดูล: <b>${m.module_code}</b></div>
        </div>
        <div>
          ${isCore
            ? '<span style="font-size:12px;color:#64748b;font-weight:600;">ระบบหลักบังคับเปิด</span>'
            : `<button type="button" class="${isEnabled ? 'btn-danger' : 'btn-primary'} btn-toggle-addon" data-code="${m.module_code}" data-next="${isEnabled ? 0 : 1}">
                ${isEnabled ? 'ปิดโมดูล' : 'เปิดใช้งาน'}
               </button>`
          }
        </div>
      </div>
    `;
  }).join('');

  area.innerHTML = `
    <h2 style="margin-bottom:6px;">จัดการตัวเสริมจิ๊กซอว์ (Modular Add-ons) & ระบบซิงก์ขึ้น Supabase Cloud</h2>
    <p style="font-size:13px;color:#64748b;margin-bottom:16px;">เปิด-ปิดความสามารถเสริมได้ตามต้องการ และตั้งค่าเชื่อมต่อฐานข้อมูลออนไลน์ Supabase</p>

    <div class="card-box" style="margin-bottom:18px;border-left:5px solid #0284c7;">
      <div class="section-heading">ตั้งค่าเชื่อมต่อฐานข้อมูลกลาง Supabase Cloud (ฟรี 0 บาท)</div>
      <div class="form-grid-3">
        <div class="field-box">
          <label>รหัสรีสอร์ท (Resort ID — สำหรับแยกสาขา/ลูกค้า)</label>
          <input type="text" id="sb-resort-id" value="${s.resort_id || 'WN_SUKHOTHAI'}" />
        </div>
        <div class="field-box">
          <label>Supabase Project URL (ไม่ต้องใส่ /rest/v1/)</label>
          <input type="text" id="sb-url" value="${s.supabase_url || ''}" placeholder="https://supabase.co" />
        </div>
        <div class="field-box">
          <label>Publishable Key (หรือ anon public key)</label>
          <input type="password" id="sb-anon-key" value="${s.supabase_anon_key || ''}" placeholder="sb_publishable_..." />
        </div>
      </div>
      <div style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap;">
        <button type="button" id="btn-save-supabase" class="btn-primary">บันทึกค่าเชื่อมต่อ Supabase</button>
        <button type="button" id="btn-sync-supabase-now" class="btn-secondary">ซิงก์ข้อมูลขึ้น Cloud ทันที</button>
        <span id="sb-sync-result" style="font-size:12.5px;font-weight:700;color:#0f766e;"></span>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:12px;margin-bottom:20px;">${cardsHtml}</div>

    <div class="card-box">
      <div class="section-heading">คิวข้อมูลรอซิงก์ขึ้น Cloud / แจ้งเตือน LINE (${pendingOutbox.length} รายการ)</div>
      <div style="font-size:12.5px;color:#475569;">
        ${pendingOutbox.length === 0 ? 'ข้อมูลทั้งหมดซิงก์เรียบร้อย ไม่มีรายการค้างส่ง' : `มีข้อมูลรอส่งขึ้น Cloud จำนวน ${pendingOutbox.length} รายการ (ระบบจะทยอยส่งอัตโนมัติทุก 25 วินาที)`}
      </div>
    </div>
  `;

  document.getElementById('btn-save-supabase').addEventListener('click', async () => {
    const cleanUrl = document.getElementById('sb-url').value.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
    await window.wnApi.updateSettings({
      resort_id: document.getElementById('sb-resort-id').value.trim() || 'WN_SUKHOTHAI',
      supabase_url: cleanUrl,
      supabase_anon_key: document.getElementById('sb-anon-key').value.trim()
    });
    systemInfo = await window.wnApi.getSystemInfo();
    alert('บันทึกการตั้งค่า Supabase เรียบร้อยแล้ว! (อย่าลืมกดปุ่ม "เปิดใช้งาน" ที่โมดูล ADDON_ONLINE_SYNC ด้านล่างด้วยนะครับ)');
  });

  document.getElementById('btn-sync-supabase-now').addEventListener('click', async () => {
    const statusEl = document.getElementById('sb-sync-result');
    statusEl.textContent = 'กำลังส่งข้อมูลขึ้น Supabase...';
    const res = await window.wnApi.runSupabaseSyncNow();
    if (res.status === 'success') {
      statusEl.style.color = '#166534';
      statusEl.textContent = `ซิงก์สำเร็จเมื่อเวลา ${res.time} น.!`;
    } else if (res.status === 'disabled') {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = 'กรุณากดปุ่ม "เปิดใช้งาน" ที่โมดูล ADDON_ONLINE_SYNC ด้านล่างก่อนครับ';
    } else {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = `ซิงก์ไม่สำเร็จ: ${res.message || res.status}`;
    }
  });

  area.querySelectorAll('.btn-toggle-addon').forEach(btn => {
    btn.addEventListener('click', async () => {
      await window.wnApi.toggleAddonModule({
        moduleCode: btn.dataset.code,
        isEnabled: parseInt(btn.dataset.next, 10)
      });
      await applyRolePermissions(currentUser.role);
      renderTabContent('tab-addons-store');
    });
  });
}


// ================= 6. หน้าจัดการผู้ใช้งาน (3 สิทธิ์: SYSADMIN / CEO / STAFF) =================
async function renderUsersTab(area) {
  const users = await window.wnApi.getAllUsers();
  const rowsHtml = users.map(u => {
    const isActive = Number(u.is_active) === 1;
    const isMainAdmin = u.username === 'admin';
    return `
      <tr style="border-bottom:1px solid #e2e8f0;${!isActive ? 'opacity:0.55;background:#f8fafc;' : ''}">
        <td style="padding:10px;"><b>${u.username}</b></td>
        <td style="padding:10px;">${u.full_name}</td>
        <td style="padding:10px;">${u.role}</td>
        <td style="padding:10px;">
          <span style="padding:3px 10px;border-radius:12px;font-size:12px;font-weight:700;${isActive ? 'background:#dcfce7;color:#166534;' : 'background:#fee2e2;color:#991b1b;'}">
            ${isActive ? 'ใช้งานปกติ' : 'ปิดใช้งาน'}
          </span>
        </td>
        <td style="padding:10px;text-align:center;white-space:nowrap;">
          <button type="button" class="btn-secondary btn-edit-user" data-id="${u.id}" style="padding:4px 10px;font-size:12px;">แก้ไข / เปลี่ยนรหัส</button>
          ${!isMainAdmin ? `
            <button type="button" class="${isActive ? 'btn-danger' : 'btn-primary'} btn-toggle-user" data-id="${u.id}" style="padding:4px 10px;font-size:12px;">
              ${isActive ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
            </button>
          ` : ''}
        </td>
      </tr>
    `;
  }).join('');

  area.innerHTML = `
    <h2 style="margin-bottom:14px;">จัดการบัญชีผู้ใช้งานระบบ (SysAdmin / CEO / Staff)</h2>
    <div class="card-box" style="max-width:860px;">
      <div class="form-grid-3">
        <div class="field-box"><label>Username *</label><input type="text" id="usr-name" placeholder="เช่น staff2" /></div>
        <div class="field-box"><label>รหัสผ่าน *</label><input type="text" id="usr-pass" value="1234" /></div>
        <div class="field-box"><label>ชื่อ-สกุล *</label><input type="text" id="usr-full" placeholder="ชื่อพนักงาน" /></div>
      </div>
      <div class="form-grid-2">
        <div class="field-box">
          <label>สิทธิ์การใช้งาน</label>
          <select id="usr-role">
            <option value="STAFF">STAFF (พนักงานหน้างาน)</option>
            <option value="CEO">CEO (ผู้บริหารดูภาพรวม)</option>
            <option value="SYSADMIN">SYSADMIN (ผู้ดูแลระบบสูงสุด)</option>
          </select>
        </div>
        <div class="field-box" style="display:flex;align-items:flex-end;">
          <button type="button" id="btn-save-usr" class="btn-primary" style="width:100%;">เพิ่มผู้ใช้งานใหม่</button>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-top:14px;font-size:13px;">
        <thead>
          <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
            <th style="padding:10px;text-align:left;">Username</th>
            <th style="padding:10px;text-align:left;">ชื่อ-สกุล</th>
            <th style="padding:10px;text-align:left;">ตำแหน่งสิทธิ์</th>
            <th style="padding:10px;text-align:left;">สถานะ</th>
            <th style="padding:10px;text-align:center;">จัดการ</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  // เพิ่มผู้ใช้งานใหม่
  document.getElementById('btn-save-usr').addEventListener('click', async () => {
    const username = document.getElementById('usr-name').value.trim();
    const password = document.getElementById('usr-pass').value.trim();
    const fullName = document.getElementById('usr-full').value.trim();
    const role = document.getElementById('usr-role').value;
    if (!username || !password || !fullName) return alert('กรุณากรอกข้อมูลให้ครบ');
    await window.wnApi.saveUser({ username, password, full_name: fullName, role, is_active: 1 });
    renderUsersTab(area);
  });

  // ปิด / เปิดใช้งานบัญชีพนักงาน
  area.querySelectorAll('.btn-toggle-user').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.id);
      const u = users.find(x => x.id === id);
      if (!u) return;
      const nextActive = Number(u.is_active) === 1 ? 0 : 1;
      const actionTxt = nextActive === 0 ? 'ปิดใช้งาน' : 'เปิดใช้งาน';
      if (!confirm(`ยืนยันการ${actionTxt}บัญชี "${u.username} (${u.full_name})" ใช่หรือไม่?`)) return;
      await window.wnApi.saveUser({
        id: u.id,
        username: u.username,
        full_name: u.full_name,
        role: u.role,
        is_active: nextActive
      });
      renderUsersTab(area);
    });
  });

  // หน้าต่างแก้ไขชื่อ / เปลี่ยนรหัสผ่าน / เปลี่ยนสิทธิ์
  area.querySelectorAll('.btn-edit-user').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      const u = users.find(x => x.id === id);
      if (!u) return;

      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.style.zIndex = '9999';
      backdrop.innerHTML = `
        <div class="modal-box" style="max-width:440px;">
          <h3 style="margin-bottom:12px;">แก้ไขข้อมูล / เปลี่ยนรหัสผ่านผู้ใช้งาน</h3>
          <div class="field-box">
            <label>Username (ชื่อเข้าระบบ) *</label>
            <input type="text" id="edit-usr-name" value="${u.username}" ${u.username === 'admin' ? 'readonly style="background:#f1f5f9;"' : ''} />
          </div>
          <div class="field-box">
            <label>ชื่อ-สกุล พนักงาน *</label>
            <input type="text" id="edit-usr-full" value="${u.full_name}" />
          </div>
          <div class="field-box">
            <label>ตั้งรหัสผ่านใหม่ (เว้นว่างไว้หากไม่ต้องการเปลี่ยนรหัสเดิม)</label>
            <input type="text" id="edit-usr-pass" placeholder="พิมพ์รหัสผ่านใหม่..." />
          </div>
          <div class="field-box">
            <label>ตำแหน่งสิทธิ์</label>
            <select id="edit-usr-role" ${u.username === 'admin' ? 'disabled' : ''}>
              <option value="STAFF" ${u.role === 'STAFF' ? 'selected' : ''}>STAFF (พนักงานหน้างาน)</option>
              <option value="CEO" ${u.role === 'CEO' ? 'selected' : ''}>CEO (ผู้บริหารดูภาพรวม)</option>
              <option value="SYSADMIN" ${u.role === 'SYSADMIN' ? 'selected' : ''}>SYSADMIN (ผู้ดูแลระบบสูงสุด)</option>
            </select>
          </div>
          <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px;">
            <button type="button" id="btn-cancel-edit-usr" class="btn-secondary">ยกเลิก</button>
            <button type="button" id="btn-confirm-edit-usr" class="btn-primary">บันทึกการเปลี่ยนแปลง</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      backdrop.querySelector('#btn-cancel-edit-usr').addEventListener('click', () => backdrop.remove());
      backdrop.querySelector('#btn-confirm-edit-usr').addEventListener('click', async () => {
        const newUsername = backdrop.querySelector('#edit-usr-name').value.trim();
        const newFull = backdrop.querySelector('#edit-usr-full').value.trim();
        const newPass = backdrop.querySelector('#edit-usr-pass').value.trim();
        const newRole = backdrop.querySelector('#edit-usr-role').value;
        if (!newUsername || !newFull) return alert('กรุณากรอก Username และชื่อ-สกุลให้ครบ');

        await window.wnApi.saveUser({
          id: u.id,
          username: newUsername,
          password: newPass,
          full_name: newFull,
          role: newRole,
          is_active: Number(u.is_active)
        });
        backdrop.remove();
        renderUsersTab(area);
      });
    });
  });
}

// ================= 7. หน้าสำรองข้อมูลและกู้คืนฐานข้อมูล SQLITE =================
async function renderBackupTab(area) {
  area.innerHTML = `
    <h2 style="margin-bottom:14px;">สำรองข้อมูล (Backup) และ เรียกคืนข้อมูล (Restore)</h2>
    <div class="card-box" style="max-width:680px;">
      <div class="section-heading">ตำแหน่งไฟล์ฐานข้อมูล SQLite ปัจจุบันในเครื่อง</div>
      <div style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #cbd5e1;font-size:13px;margin-bottom:18px;word-break:break-all;">
        <b>ไฟล์ฐานข้อมูล:</b> ${systemInfo.dbPath}<br/>
        <b>โฟลเดอร์เก็บรูปสลิป:</b> ${systemInfo.attachmentsDir}
      </div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;">
        <button type="button" id="btn-do-backup" class="btn-primary" style="padding:12px 20px;font-size:14px;">สำรองไฟล์ฐานข้อมูล (.sqlite) เก็บไว้ใน Flash Drive / โฟลเดอร์อื่น</button>
        <button type="button" id="btn-do-restore" class="btn-danger" style="padding:12px 20px;font-size:14px;">เรียกคืนข้อมูลจากไฟล์สำรอง (Restore)</button>
      </div>
    </div>
  `;

  document.getElementById('btn-do-backup').addEventListener('click', async () => {
    const res = await window.wnApi.backupDatabase();
    if (!res.canceled) alert(`สำรองข้อมูลเรียบร้อยแล้ว!\nบันทึกไว้ที่: ${res.savedPath}`);
  });

  document.getElementById('btn-do-restore').addEventListener('click', async () => {
    if (!confirm('คำเตือน: การเรียกคืนข้อมูลจะทับข้อมูลปัจจุบันทั้งหมด ยืนยันดำเนินการต่อหรือไม่?')) return;
    const res = await window.wnApi.restoreDatabase();
    if (!res.canceled) {
      alert('เรียกคืนข้อมูลเรียบร้อยแล้ว ระบบจะรีโหลดหน้าจอใหม่');
      location.reload();
    }
  });
}

// ================= 8. หน้าต่างส่งมอบลิ้นชักเงินสดตอนสลับคนทำงานในกะเดียวกัน =================
function showDrawerHandoverPopup(info) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const shiftLabel = info.shiftCode === 'NIGHT' ? 'กะบ่าย-ดึก (17:00 - 07:30 น.)' : 'กะเช้า (07:30 - 17:00 น.)';

  backdrop.innerHTML = `
    <div class="modal-box" style="max-width:460px;border-top:5px solid #0f766e;">
      <h3 style="color:#0f766e;margin-bottom:8px;">ส่งมอบลิ้นชักเงินสดระหว่างกะ (กะที่ #${info.shiftId})</h3>
      <p style="font-size:13px;color:#334155;margin-bottom:12px;">
        คุณกำลังเข้าทำงานต่อจาก <b>${info.fromStaffName}</b> ในรอบ <b>${shiftLabel}</b><br/>
        กรุณานับเงินสดในลิ้นชักเพื่อยืนยันความถูกต้องก่อนเริ่มรับลูกค้า
      </p>
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;padding:12px;border-radius:8px;margin-bottom:12px;">
        <div style="font-size:12.5px;color:#166534;">ยอดเงินสดสุทธิที่ควรมีในลิ้นชักตอนนี้ (รวมเงินทอนตั้งต้น):</div>
        <div style="font-size:24px;font-weight:800;color:#166534;">${Number(info.expectedDrawerCash).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
      </div>
      <div class="field-box">
        <label>ยอดเงินสดที่นับได้จริงในลิ้นชัก (บาท) *</label>
        <input type="number" id="hd-counted-cash" value="${info.expectedDrawerCash}" style="font-size:18px;font-weight:800;text-align:right;color:#0f766e;" />
      </div>
      <div class="field-box">
        <label>หมายเหตุการส่งมอบ (เช่น พักเที่ยง / สลับกะ)</label>
        <input type="text" id="hd-note" placeholder="ระบุหมายเหตุ (ถ้าเงินขาด/เกิน ให้แจ้งเหตุผล)" />
      </div>
      <button type="button" id="hd-btn-confirm" class="btn-primary" style="width:100%;padding:12px;font-size:14.5px;margin-top:6px;">
        ยินยอมรับมอบยอดเงิน & เริ่มทำงานต่อ
      </button>
    </div>
  `;

  document.body.appendChild(backdrop);

  backdrop.querySelector('#hd-btn-confirm').addEventListener('click', async () => {
    const counted = parseFloat(backdrop.querySelector('#hd-counted-cash').value) || 0;
    const note = backdrop.querySelector('#hd-note').value.trim();
    const res = await window.wnApi.confirmDrawerHandover({
      shiftId: info.shiftId,
      fromStaffName: info.fromStaffName,
      toUserId: currentUser.id,
      toUserName: currentUser.full_name,
      expectedCash: info.expectedDrawerCash,
      countedCash: counted,
      note
    });
    backdrop.remove();
    if (res.diff !== 0) {
      alert(`บันทึกการรับมอบเรียบร้อย (แจ้งเตือน: มียอดเงินต่างจากระบบ ${res.diff > 0 ? '+' : ''}${res.diff.toLocaleString()} บาท ระบบบันทึกประวัติให้ผู้บริหารตรวจสอบแล้ว)`);
    }
  });
}
// ================= 9. ระบบแจ้งเตือนอัตโนมัติเมื่อพบห้องชนกันช่วงเน็ตหลุด =================
let conflictModalOpen = false;

async function checkAndShowRoomConflicts() {
  if (!currentUser || conflictModalOpen) return;
  if (!window.wnApi || !window.wnApi.getSyncConflicts) return;

  try {
    const conflicts = await window.wnApi.getSyncConflicts();
    if (!Array.isArray(conflicts) || conflicts.length === 0) return;

    conflictModalOpen = true;
    playAlertBeep();

    const item = conflicts[0];
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.style.zIndex = '9999';
    backdrop.innerHTML = `
      <div class="modal-box" style="max-width:500px;border-top:6px solid #dc2626;">
        <h3 style="color:#dc2626;margin-bottom:8px;">⚠️ แจ้งเตือน: พบห้องพักชนกันช่วงอินเทอร์เน็ตขัดข้อง</h3>
        <div style="background:#fef2f2;border:1px solid #fecaca;padding:12px;border-radius:8px;font-size:13.5px;color:#7f1d1d;line-height:1.6;margin-bottom:14px;">
          ${item.reason}
        </div>
        <p style="font-size:12.5px;color:#475569;margin-bottom:14px;">
          * ระบบได้คงสถานะลูกค้าหน้าเคาน์เตอร์ไว้ตามเดิม และบันทึกยอดเงินรับจากออนไลน์ลงบัญชีเรียบร้อยแล้ว<br/>
          * กรุณากดรับทราบ แล้วเปิดรายการเข้าพักในห้องว่างอื่นทดแทนให้ลูกค้าออนไลน์ครับ
        </p>
        <div style="display:flex;gap:10px;justify-content:flex-end;">
          <button type="button" id="btn-ack-conflict" class="btn-danger" style="padding:10px 18px;font-size:13.5px;">
            รับทราบ &amp; ไปหน้าผังห้องเพื่อเปิดห้องทดแทน
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    backdrop.querySelector('#btn-ack-conflict').addEventListener('click', async () => {
      await window.wnApi.resolveSyncConflict(item.event_id);
      backdrop.remove();
      conflictModalOpen = false;
      openOrFocusTab('tab-rooms', 'ผังห้องพักวันนี้');
    });
  } catch (e) {
    conflictModalOpen = false;
  }
}

setInterval(checkAndShowRoomConflicts, 25000);
