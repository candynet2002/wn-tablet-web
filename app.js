let currentUser = null;
let currentShift = null;
let systemInfo = null;
let openTabs = [];
let activeTabId = null;
let preselectedRoomId = null;
let checkoutWatchTimer = null;

// ================= แก้ปัญหา Electron บน Windows เคอร์เซอร์ล็อกหลัง alert / confirm =================
window.alert = function (message) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.style.cssText = 'z-index:99999;background:rgba(15,23,42,0.55);';
    backdrop.innerHTML = `
      <div class="modal-box" style="max-width:420px;text-align:center;border-top:5px solid #0f766e;padding:20px;">
        <div style="font-size:14px;color:#1e293b;line-height:1.6;white-space:pre-line;margin-bottom:16px;">${String(message || '')}</div>
        <button type="button" id="wn-sys-alert-ok" class="btn-primary" style="padding:8px 28px;font-size:13.5px;">ตกลง (OK)</button>
      </div>
    `;
    document.body.appendChild(backdrop);
    const okBtn = backdrop.querySelector('#wn-sys-alert-ok');
    okBtn.focus();

    const close = () => {
      backdrop.remove();
      if (prevFocus && typeof prevFocus.focus === 'function' && document.body.contains(prevFocus)) {
        prevFocus.focus();
      }
      resolve();
    };
    okBtn.addEventListener('click', close);
    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    });
  });
};

// สร้างกล่อง Confirm แบบ HTML Modal (ใช้คู่กับ await wnConfirm(...))
window.wnConfirm = function (message) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.style.cssText = 'z-index:99999;background:rgba(15,23,42,0.55);';
    backdrop.innerHTML = `
      <div class="modal-box" style="max-width:440px;text-align:center;border-top:5px solid #d97706;padding:20px;">
        <div style="font-size:14px;color:#1e293b;line-height:1.6;white-space:pre-line;margin-bottom:18px;">${String(message || '')}</div>
        <div style="display:flex;justify-content:center;gap:10px;">
          <button type="button" id="wn-sys-confirm-cancel" class="btn-secondary" style="padding:8px 20px;">ยกเลิก</button>
          <button type="button" id="wn-sys-confirm-ok" class="btn-primary" style="padding:8px 24px;">ยืนยัน (ตกลง)</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    const okBtn = backdrop.querySelector('#wn-sys-confirm-ok');
    okBtn.focus();

    const finish = (result) => {
      backdrop.remove();
      if (prevFocus && typeof prevFocus.focus === 'function' && document.body.contains(prevFocus)) {
        prevFocus.focus();
      }
      resolve(result);
    };
    okBtn.addEventListener('click', () => finish(true));
    backdrop.querySelector('#wn-sys-confirm-cancel').addEventListener('click', () => finish(false));
    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
  });
};

document.addEventListener('DOMContentLoaded', async () => {
  setupSplashScreenAndAbout();

  systemInfo = await window.wnApi.getSystemInfo();
  if (systemInfo && systemInfo.settings) {
    document.getElementById('login-resort-name').textContent = systemInfo.settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท';
    applyTheme(systemInfo.settings.theme_color || 'emerald');
    await loadAvailableUiStyles(systemInfo.settings.ui_style || 'style.css');
    document.getElementById('status-resort').textContent = systemInfo.settings.resort_name_th;
    document.getElementById('status-db').textContent = `DB: ${systemInfo.dbPath} (Enterprise Core)`;

    if (systemInfo.settings.resort_logo_data) {
      const loginLogo = document.getElementById('login-resort-logo');
      if (loginLogo) loginLogo.src = systemInfo.settings.resort_logo_data;
      const topLogo = document.querySelector('.brand-logo');
      if (topLogo) {
        topLogo.style.width = '62px';
        topLogo.style.height = '62px';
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
  setupAutoIdleReturn(); // <--กลับหน้าหลักเมื่อหน้าจอไม่ถูกใช้งานเวลานาน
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
        <div><b>LINE Official / ติดต่อช่าง:</b> @112qjpip (หรือค้นหา:Wn-Stay Software)</div>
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

// บังคับแสดงเวลา 24 ชั่วโมง (00:00 - 23:59) ไม่มี AM/PM
function startClock() {
  const clockEl = document.getElementById('status-clock');
  setInterval(() => {
    const now = new Date();
    clockEl.textContent = now.toLocaleString('th-TH', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false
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

  const targetStr24 = `${targetDate.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false })} น.`;
  const diffMins = Math.round((targetDate.getTime() - Date.now()) / 60000);
  if (diffMins <= 0) {
    return { state: 'OVERDUE', overMins: Math.abs(diffMins), targetStr: targetStr24 };
  }
  if (diffMins <= warnBeforeMins) {
    return { state: 'SOON', remainMins: diffMins, targetStr: targetStr24 };
  }
  return { state: 'NORMAL', targetStr: targetStr24 };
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

// <-- ตั้งค่าเวลากลับหน้าหลัก setupThemePicker() -->
let idleReturnTimer = null;
function setupAutoIdleReturn() {
  const reset = () => {
    if (idleReturnTimer) clearTimeout(idleReturnTimer);
    const mins = parseInt((systemInfo?.settings?.auto_return_grid_mins) ?? '20', 10);
    if (!currentUser || isNaN(mins) || mins <= 0) return;
    idleReturnTimer = setTimeout(() => {
      if (currentUser && activeTabId !== 'tab-rooms' && !document.querySelector('.modal-backdrop')) {
    if (currentUser.role === 'SYSADMIN') {
      openOrFocusTab('tab-resort-info', 'ข้อมูลรีสอร์ท & เวลาเช็กเอาต์');
    } else {
      openOrFocusTab('tab-rooms', 'ผังห้องพักวันนี้');
	  }
	  }
    }, mins * 60 * 1000);
  };
  ['mousemove', 'mousedown', 'keydown', 'touchstart'].forEach(e => document.addEventListener(e, reset, { passive: true }));
  reset();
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

  if (styles && styles.length > 0) {
    sel.innerHTML = styles.map(s => `<option value="${s.fileName}" style="color:#1e293b;">${s.label}</option>`).join('');
    const exists = styles.some(s => s.fileName === savedStyleFile);
    applyUiStyle(exists ? savedStyleFile : 'style.css');
  } else {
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
    const realShiftNo = currentShift.local_id || currentShift.id || 0;
    document.getElementById('top-user-name').textContent = currentUser.full_name;
    document.getElementById('top-user-role').textContent = currentUser.role;
    document.getElementById('status-user').textContent = `ผู้ใช้งาน: ${currentUser.full_name} (${currentUser.role})`;
    document.getElementById('status-shift').textContent = `รอบปฏิบัติงานที่: #${realShiftNo}`;

    await applyRolePermissions(currentUser.role);
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('main-app').classList.remove('hidden');

    startCheckoutWatcher();
    if (currentUser.role === 'SYSADMIN') {
      openOrFocusTab('tab-resort-info', 'ข้อมูลรีสอร์ท & เวลาเช็กเอาต์');
    } else {
      openOrFocusTab('tab-rooms', 'ผังห้องพักวันนี้');
    }

    if (res.handoverRequired) {
      showDrawerHandoverPopup(res.handoverRequired);
    }
  });

  document.getElementById('btn-logout').addEventListener('click', () => location.reload());
}

async function applyRolePermissions(role) {
  const r = String(role || '').toUpperCase();
  const isFrontdesk = ['STAFF', 'MANAGER', 'CEO'].includes(r);
  const isManagerOrCeo = ['MANAGER', 'CEO'].includes(r);
  const isCeoOnly = r === 'CEO';
  const isCeoOrAdmin = ['CEO', 'SYSADMIN'].includes(r);
  const isManagerCeoAdmin = ['MANAGER', 'CEO', 'SYSADMIN'].includes(r);
  const isAdminOnly = r === 'SYSADMIN';

  document.querySelectorAll('.role-frontdesk').forEach(el => el.classList.toggle('hidden', !isFrontdesk));
  document.querySelectorAll('.role-manager-ceo').forEach(el => el.classList.toggle('hidden', !isManagerOrCeo));
  document.querySelectorAll('.role-ceo-only').forEach(el => el.classList.toggle('hidden', !isCeoOnly));
  document.querySelectorAll('.role-ceo-admin').forEach(el => el.classList.toggle('hidden', !isCeoOrAdmin));
  document.querySelectorAll('.role-manager-ceo-admin').forEach(el => el.classList.toggle('hidden', !isManagerCeoAdmin));
  document.querySelectorAll('.role-admin-only').forEach(el => el.classList.toggle('hidden', !isAdminOnly));

  try {
    const modules = await window.wnApi.getAddonModules();
    const accMod = modules.find(m => m.module_code === 'ADDON_ACCOUNTING_PL');
    const isAccEnabled = accMod && accMod.is_enabled === 1 && isCeoOnly;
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
  if (tabId === 'tab-documents-rr3') return renderDocumentsRr3Tab(area);
  if (tabId === 'tab-custom-bills') return renderCustomBillsTab(area);
  if (tabId === 'tab-ceo-report') return renderCeoReportTab(area);
  if (tabId === 'tab-ceo-charts') return renderCeoChartsTab(area);
  if (tabId === 'tab-ceo-unpaid') return renderCeoUnpaidTab(area);
  if (tabId === 'tab-ceo-discounts') return renderCeoDiscountsTab(area);
  if (tabId === 'tab-accounting') return renderAccountingTab(area);
  if (tabId === 'tab-backup') return renderBackupTab(area);
}

// ================= 1. หน้าผังห้องพักวันนี้ (อัปเดตป้ายแจ้งเตือนยอดค้างชำระบนการ์ด) =================
async function renderRoomGridTab(area) {
  const rooms = await window.wnApi.getAllRooms();
  const upcomingBookings = (window.wnApi && window.wnApi.getUpcomingBookings) ? await window.wnApi.getUpcomingBookings() : [];
  const statusMap = { AVAILABLE: 'ว่าง', OCCUPIED: 'มีผู้พัก', RESERVED: 'จองแล้ว', CLEANING: 'ทำความสะอาด' };
  const countAvail = rooms.filter(r => r.status === 'AVAILABLE').length;
  const countOcc = rooms.filter(r => r.status === 'OCCUPIED').length;
  const countRes = rooms.filter(r => r.status === 'RESERVED').length;
  const countClean = rooms.filter(r => r.status === 'CLEANING').length;

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const urgentCheckoutList = [];
  const unpaidRoomsList = [];
  const checkinTodayList = [];
  const preparedBillsList = [];

  rooms.forEach(r => {
    const tStat = getRoomTimeStatus(r);
    const totalAmt = Number(r.active_grand_total || 0);
    const paidAmt = Number(r.active_paid_amount || 0);
    const unpaidAmt = totalAmt - paidAmt;

    if (r.status === 'OCCUPIED' && (tStat.state === 'OVERDUE' || tStat.state === 'SOON')) {
      urgentCheckoutList.push({ room: r, tStat });
    }
    if ((r.status === 'OCCUPIED' || r.status === 'RESERVED') && unpaidAmt > 0) {
      unpaidRoomsList.push({ room: r, debt: unpaidAmt });
    }
    if (r.status === 'RESERVED' && (!r.active_check_in || r.active_check_in <= todayIso)) {
      checkinTodayList.push(r);
    }
    if ((r.status === 'OCCUPIED' || r.status === 'RESERVED') && r.active_doc_number) {
      preparedBillsList.push(r);
    }
  });

  let recentLogsHtml = '<div style="font-size:11.5px;color:#94a3b8;">ยังไม่มีรายการล่าสุด</div>';
  try {
    if (window.wnApi && window.wnApi.getLedgerEntries) {
      const logs = await window.wnApi.getLedgerEntries({ limit: 5 });
      if (Array.isArray(logs) && logs.length > 0) {
        recentLogsHtml = logs.slice(0, 5).map(l => {
          const ts = l.created_at || l.occurred_at;
          const tStr = ts ? String(ts).slice(11, 16) : '';
          const sign = l.direction === 'OUT' ? '-' : '+';
          const color = l.direction === 'OUT' ? '#dc2626' : '#0f766e';
          return `<div style="padding:4px 0;border-bottom:1px dashed #e2e8f0;font-size:11px;line-height:1.3;">
            <span style="color:#64748b;font-weight:700;">${tStr}</span> • <b>${l.room_code || '-'}</b> ${l.note || ''}
            <span style="float:right;font-weight:700;color:${color};">${sign}${Number(l.amount || 0).toLocaleString()}฿</span>
          </div>`;
        }).join('');
      }
    }
  } catch (e) {}

  let hasOverdue = false;
  const zones = {};
  rooms.forEach(r => { (zones[r.zone] = zones[r.zone] || []).push(r); });

  let leftGridHtml = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px;">
      <div>
        <h2 style="font-size:18px;margin:0;">ผังห้องพักวันนี้ (${rooms.length} ห้อง)</h2>
        <div style="display:flex;gap:10px;margin-top:3px;font-size:11.5px;font-weight:700;">
          <span style="color:#16a34a;">● ว่าง: ${countAvail}</span>
          <span style="color:#dc2626;">● มีคนพัก: ${countOcc}</span>
          <span style="color:#ca8a04;">● จองแล้ว: ${countRes}</span>
          <span style="color:#64748b;">● ทำความสะอาด: ${countClean}</span>
        </div>
      </div>
      <div style="display:flex;gap:6px;">
        <button class="btn-secondary" style="padding:5px 10px;font-size:12px;" onclick="renderTabContent('tab-rooms')">รีเฟรชเวลา</button>
        <button class="btn-primary" style="padding:5px 12px;font-size:12px;" onclick="preselectedRoomId=null; openOrFocusTab('tab-booking', 'รับจอง / Walk-in')">+ รับลูกค้า Walk-in / จอง</button>
      </div>
    </div>
  `;

  for (const [zoneName, zoneRooms] of Object.entries(zones)) {
    leftGridHtml += `<div class="zone-title" style="margin:8px 0 5px 0;font-size:13px;">${zoneName}</div>
      <div class="room-grid" style="grid-template-columns:repeat(auto-fill, minmax(152px, 1fr));gap:8px;">`;
    zoneRooms.forEach(r => {
      const tStat = getRoomTimeStatus(r);
      let extraCardClass = '';
      let alertBannerHtml = '';
      if (tStat.state === 'OVERDUE') {
        hasOverdue = true;
        extraCardClass = 'alert-overdue';
        alertBannerHtml = `<div class="alert-banner-overdue" style="font-size:10px;padding:2px 4px;margin-top:4px;">เลยเวลา ${tStat.overMins} น.!</div>`;
      } else if (tStat.state === 'SOON') {
        extraCardClass = 'alert-soon';
        alertBannerHtml = `<div class="alert-banner-soon" style="font-size:10px;padding:2px 4px;margin-top:4px;">ออกใน ${tStat.remainMins} น.</div>`;
      }

      const totalAmount = Number(r.active_grand_total || 0);
      const paidAmount = Number(r.active_paid_amount || 0);
      const unpaidAmount = totalAmount - paidAmount;
      const unpaidBadgeHtml = ((r.status === 'OCCUPIED' || r.status === 'RESERVED') && unpaidAmount > 0)
        ? `<div class="badge-unpaid-room">ค้างชำระ ${unpaidAmount.toLocaleString()}฿</div>`
        : '';

      const modeTag = r.active_stay_mode === 'SHORT_TIME' ? '<span style="background:#dbeafe;color:#1e40af;padding:0 4px;border-radius:3px;font-size:9.5px;">ชั่วคราว</span>' : '';
      let guestHtml = '';
      if ((r.status === 'OCCUPIED' || r.status === 'RESERVED') && r.active_customer_name) {
        const outShort = r.active_expected_checkout_at ? r.active_expected_checkout_at.slice(11, 16) + ' น.' : (systemInfo?.settings?.standard_checkout_time || '12:00') + ' น.';
        guestHtml = `
          <div class="room-guest-info" style="font-size:11px;line-height:1.3;margin-top:4px;padding-top:4px;">
            <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"><b>${r.active_customer_name}</b> ${modeTag}</div>
            <div style="color:#475569;">ออก: ${outShort}</div>
          </div>
        `;
      }

      leftGridHtml += `
        <div class="room-card ${r.status} ${extraCardClass}" style="padding:8px 10px;" onclick="handleRoomCardClick(${r.id})">
          <div class="room-card-top" style="margin-bottom:2px;">
            <span class="room-code" style="font-size:14px;">${r.room_code}</span>
            <span class="room-price" style="font-size:12px;">${Number(r.price_per_night).toLocaleString()}฿</span>
          </div>
          <div class="room-type" style="font-size:10.5px;margin-bottom:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${r.room_type}</div>
          <span class="status-badge" style="font-size:10px;padding:1px 6px;">${statusMap[r.status] || r.status}</span>
          ${unpaidBadgeHtml}
          ${guestHtml}
          ${alertBannerHtml}
        </div>
      `;
    });
    leftGridHtml += `</div>`;
  }

  const urgentCheckoutHtml = urgentCheckoutList.length === 0
    ? '<div style="font-size:11.5px;color:#94a3b8;">ไม่มีห้องใกล้หมดเวลา</div>'
    : urgentCheckoutList.map(({ room: r, tStat }) => {
        const keyDep = Number(r.active_key_deposit || 0);
        const keyBadge = keyDep > 0
          ? `<div style="background:#fef3c7;color:#92400e;font-weight:700;font-size:10.5px;padding:2px 5px;border-radius:4px;margin-top:2px;">🔑 มัดจำกุญแจ ${keyDep.toLocaleString()}฿ (ทวงคืน)</div>`
          : '';
        return `<div onclick="handleRoomCardClick(${r.id})" style="padding:6px 8px;border:1px solid ${tStat.state === 'OVERDUE' ? '#fca5a5' : '#fcd34d'};background:${tStat.state === 'OVERDUE' ? '#fef2f2' : '#fffbeb'};border-radius:6px;margin-bottom:5px;cursor:pointer;font-size:12px;">
          <div style="display:flex;justify-content:space-between;">
            <b>ห้อง ${r.room_code} • ${r.active_customer_name || ''}</b>
            <span style="color:#dc2626;font-weight:700;">${tStat.state === 'OVERDUE' ? `เกิน ${tStat.overMins} น.` : `อีก ${tStat.remainMins} น.`}</span>
          </div>${keyBadge}
        </div>`;
      }).join('');

  const unpaidHtml = unpaidRoomsList.length === 0
    ? '<div style="font-size:11.5px;color:#94a3b8;">ไม่มีห้องค้างชำระ</div>'
    : unpaidRoomsList.map(({ room: r, debt }) => `<div onclick="handleRoomCardClick(${r.id})" style="padding:6px 8px;border:1px solid #fde68a;background:#fefce8;border-radius:6px;margin-bottom:5px;cursor:pointer;font-size:11.5px;display:flex;justify-content:space-between;">
        <b>ห้อง ${r.room_code} (${r.active_customer_name || '-'})</b>
        <span style="color:#dc2626;font-weight:800;">ค้าง ${debt.toLocaleString()}฿</span>
      </div>`).join('');

  const checkinTodayHtml = upcomingBookings.length === 0
    ? '<div style="font-size:11.5px;color:#94a3b8;">ไม่มีรายการจองล่วงหน้า</div>'
    : upcomingBookings.map(b => {
        const isToday = (b.check_in_date || '').slice(0, 10) <= todayIso;
        const dateTag = isToday
          ? '<span style="color:#0284c7;font-weight:700;">วันนี้</span>'
          : `<span style="color:#7c3aed;font-weight:700;">${formatThaiDateBE(b.check_in_date)}</span>`;
        return `<div onclick="handleRoomCardClick(${b.room_id})" style="padding:6px 8px;border:1px solid #bae6fd;background:#f0f9ff;border-radius:6px;margin-bottom:5px;cursor:pointer;font-size:11.5px;display:flex;justify-content:space-between;align-items:center;">
          <span><b>ห้อง ${b.room_code}</b> • ${b.customer_name || '-'}</span>
          ${dateTag}
        </div>`;
      }).join('');
	  
  const preparedBillsHtml = preparedBillsList.length === 0
    ? '<div style="font-size:11.5px;color:#94a3b8;">ยังไม่มีรายการออกเลขบิล</div>'
    : preparedBillsList.map(r => `<div onclick="handleRoomCardClick(${r.id})" style="padding:5px 8px;border:1px solid #bbf7d0;background:#f0fdf4;border-radius:6px;margin-bottom:4px;cursor:pointer;font-size:11.5px;display:flex;justify-content:space-between;align-items:center;">
        <span><b>ห้อง ${r.room_code}</b> (${r.active_customer_name || '-'})</span>
        <span style="background:#0f766e;color:#fff;padding:1px 5px;border-radius:4px;font-size:10.5px;font-weight:700;">${r.active_doc_number}</span>
      </div>`).join('');

  const rightPanelHtml = `
    <div style="display:flex;flex-direction:column;gap:8px;position:sticky;top:0;">
      <div class="card-box" style="padding:10px;">
        <div style="font-size:12.5px;font-weight:800;color:#dc2626;border-bottom:1px solid #fee2e2;padding-bottom:4px;margin-bottom:6px;">⏰ ใกล้เช็กเอาต์ / ทวงกุญแจ (${urgentCheckoutList.length})</div>
        ${urgentCheckoutHtml}
      </div>
      <div class="card-box" style="padding:10px;">
        <div style="font-size:12.5px;font-weight:800;color:#b45309;border-bottom:1px solid #fef3c7;padding-bottom:4px;margin-bottom:6px;">💸 ห้องค้างชำระ (${unpaidRoomsList.length})</div>
        ${unpaidHtml}
      </div>
      <div class="card-box" style="padding:10px;">
        <div style="font-size:12.5px;font-weight:800;color:#0369a1;border-bottom:1px solid #e0f2fe;padding-bottom:4px;margin-bottom:6px;">📅 คิวจองล่วงหน้า (${upcomingBookings.length})</div>
        ${checkinTodayHtml}
      </div>
      <div class="card-box" style="padding:10px;">
        <div style="font-size:12.5px;font-weight:800;color:#0f766e;border-bottom:1px solid #dcfce7;padding-bottom:4px;margin-bottom:6px;">🧾 เตรียมบิลให้ลูกค้า (${preparedBillsList.length})</div>
        ${preparedBillsHtml}
      </div>
      <div class="card-box" style="padding:10px;">
        <div style="font-size:12.5px;font-weight:800;color:#334155;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:5px;">📋 กิจกรรมล่าสุดในระบบ</div>
        ${recentLogsHtml}
      </div>
    </div>
  `;

  area.innerHTML = `
    <div style="display:grid;grid-template-columns:minmax(0, 1fr) 185px;gap:14px;align-items:start;">
      <div>${leftGridHtml}</div>
      <div>${rightPanelHtml}</div>
    </div>
  `;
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

  const totalAmount = Number(room.active_grand_total || 0);
  const paidAmount = Number(room.active_paid_amount || 0);
  const unpaidAmount = Math.max(0, totalAmount - paidAmount);

  let alertNotice = '';
  if (tStat.state === 'OVERDUE') {
    alertNotice = `<div style="background:#fee2e2;color:#991b1b;padding:10px;border-radius:8px;font-size:13px;font-weight:700;margin-bottom:12px;border:1px solid #fca5a5;">แจ้งเตือน: เลยกำหนดเช็กเอาต์มาแล้ว ${tStat.overMins} นาที กรุณาโทรสอบถามลูกค้าว่าจะพักต่อหรือเช็กเอาต์</div>`;
  } else if (tStat.state === 'SOON') {
    alertNotice = `<div style="background:#fef3c7;color:#92400e;padding:10px;border-radius:8px;font-size:13px;font-weight:700;margin-bottom:12px;border:1px solid #fcd34d;">แจ้งเตือนล่วงหน้า: ใกล้หมดเวลาอีก ${tStat.remainMins} นาที (กำหนดออก ${tStat.targetStr})</div>`;
  }

  const unpaidSectionHtml = (room.active_bill_id && unpaidAmount > 0) ? `
    <div id="unpaidSection" style="background:#fef2f2;border:1.5px solid #fca5a5;padding:10px;border-radius:8px;margin-bottom:8px;">
      <div id="modal-unpaid-label" style="font-size:13px;font-weight:800;color:#b91c1c;margin-bottom:6px;">
        ค้างชำระ: ${unpaidAmount.toLocaleString()} บาท
      </div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
        <input type="number" id="modal-unpaid-input" value="${unpaidAmount}" min="1" step="0.01" style="flex:1;min-width:110px;padding:6px 8px;border:1px solid #f87171;border-radius:5px;font-weight:700;text-align:right;background:#fff;" />
        <select id="modal-unpaid-method" style="padding:6px 8px;border:1px solid #f87171;border-radius:5px;font-size:12.5px;background:#fff;">
          <option value="CASH">เงินสด</option>
          <option value="TRANSFER">เงินโอน</option>
        </select>
        <button type="button" class="btn-primary" id="modal-btn-pay-unpaid" style="background:#dc2626;border-color:#dc2626;font-size:12.5px;padding:7px 12px;">
          รับชำระยอดค้าง
        </button>
      </div>
    </div>
  ` : `<div id="unpaidSection" class="hidden"></div>`;

  let actionButtonsHtml = '';
  if (room.status === 'RESERVED' && room.active_bill_id) {
    const todayIsoModal = new Date().toLocaleDateString('sv-SE'); // วันตามเวลาไทย ไม่ใช่ UTC
    actionButtonsHtml = `
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;padding:10px;border-radius:8px;margin-bottom:4px;">
        <div style="font-size:12.5px;color:#166534;margin-bottom:6px;">
          <b>ยอดค้างชำระวันเข้าพัก:</b> ${unpaidAmount.toLocaleString()} บาท
        </div>
        <div style="display:flex;gap:6px;margin-bottom:8px;">
          <select id="modal-checkin-method" style="padding:6px 8px;border:1px solid #86efac;border-radius:5px;font-size:12.5px;">
            <option value="CASH">รับชำระ: เงินสด</option>
            <option value="TRANSFER">รับชำระ: โอนเงิน</option>
          </select>
          <button class="btn-primary" id="modal-btn-checkin" style="flex:1;">เช็กอินเข้าพักจริง (Check-in)</button>
        </div>

        ${currentUser && currentUser.role !== 'STAFF' ? `
          <div style="background:#fffbeb;border:1px solid #f59e0b;padding:8px;border-radius:6px;margin-top:6px;">
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;color:#92400e;cursor:pointer;margin:0;">
              <input type="checkbox" id="modal-chk-backdate-checkin" style="width:15px;height:15px;" />
              🕒 Check-in ย้อนหลัง (Backdate Check-in)
            </label>
            <div style="font-size:10.5px;color:#b91c1c;font-weight:700;margin-top:3px;line-height:1.35;">
              ** ใช้ในกรณีพิเศษ เช่น เครื่องมีปัญหา หรือระบบขัดข้อง | ผู้ทำรายการ: <u>${currentUser.full_name} (${currentUser.role})</u> (ทำได้โดยผู้มีอำนาจเท่านั้น)
            </div>
            <div id="modal-box-backdate-checkin" class="hidden" style="margin-top:6px;padding-top:6px;border-top:1px dashed #fcd34d;display:flex;align-items:center;gap:6px;">
              <span style="font-size:11.5px;font-weight:700;color:#78350f;">วันที่เช็กอินจริง:</span>
              <input type="date" id="modal-inp-backdate-checkin" value="${room.active_check_in || todayIsoModal}" style="padding:4px 6px;border:1px solid #d97706;border-radius:4px;font-weight:700;font-size:12px;background:#fff;" />
            </div>
          </div>
        ` : ''}
      </div>
      <button class="btn-secondary" id="modal-btn-print-bill">พิมพ์ใบจอง (WB-)</button>
      <button class="btn-secondary" id="modal-btn-print-rr3">พิมพ์ใบลงทะเบียน ร.ร. 3</button>
	  <button class="btn-primary" id="modal-btn-shorttime-before-booking" style="background:#0284c7;border-color:#0284c7;">
        ⚡ เปิดพักชั่วคราวรอบเช้า (ก่อนลูกค้าจองเข้าพัก)
      </button>
      <button class="btn-danger" id="modal-btn-cancel-booking" style="margin-top:4px;">
        ❌ ยกเลิกการจอง (คืนสถานะห้องว่าง)
      </button>
    `;
	
  } else if (room.status === 'OCCUPIED' && room.active_bill_id) {
    actionButtonsHtml = `
      <div style="background:#eff6ff;border:1px solid #bfdbfe;padding:10px;border-radius:8px;margin-bottom:4px;">
        <div style="font-size:12.5px;color:#1e40af;margin-bottom:6px;">
          <b>มัดจำกุญแจห้องนี้:</b> ${Number(room.active_key_deposit || 0).toLocaleString()} บาท
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <input type="hidden" id="modal-add-deposit-input" value="${Number((systemInfo?.settings?.default_key_deposit) || 100)}" />
          <select id="modal-add-deposit-method" style="padding:6px 8px;border:1px solid #93c5fd;border-radius:5px;font-size:12px;">
            <option value="CASH">เงินสด</option>
            <option value="TRANSFER">โอนเงิน</option>
          </select>
          <button class="btn-primary" id="modal-btn-add-key-deposit" style="flex:1;font-size:12.5px;padding:7px 10px;">
            + รับมัดจำเพิ่ม (${Number((systemInfo?.settings?.default_key_deposit) || 100).toLocaleString()}฿)
          </button>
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
  } else if (!room.active_bill_id && (room.status === 'OCCUPIED' || room.status === 'RESERVED')) {
    actionButtonsHtml = `<button class="btn-danger" id="modal-btn-cleaned">🔄 รีเซ็ตสถานะห้องค้างกลับเป็น "ห้องว่าง"</button>`;
  }

  backdrop.innerHTML = `
    <div class="modal-box" style="max-width:480px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3>จัดการห้องพัก: ห้อง ${room.room_code} (${room.zone})</h3>
        <button id="modal-close-x" style="border:none;background:none;font-size:20px;cursor:pointer;">&times;</button>
      </div>
      ${alertNotice}
      ${room.active_customer_name ? `
        <div id="modal-bill-summary" style="background:#f8fafc;padding:10px 12px;border-radius:8px;font-size:13px;line-height:1.6;margin-bottom:12px;border:1px solid #e2e8f0;">
          <div><b>ชื่อผู้เข้าพัก:</b> ${room.active_customer_name} | <b>โทร:</b> ${room.active_customer_phone || '-'}</div>
          <div><b>รูปแบบ:</b> ${room.active_stay_mode === 'SHORT_TIME' ? 'พักชั่วคราว' : 'พักค้างคืน'} | <b>ออก:</b> ${room.active_expected_checkout_at || room.active_check_out}</div>
          <div id="modal-bill-amounts"><b>ยอดรวมบิล:</b> ${totalAmount.toLocaleString()} บาท (ชำระแล้ว ${paidAmount.toLocaleString()} บาท)</div>
        </div>
      ` : `<p style="font-size:13px;color:#64748b;margin-bottom:14px;">สถานะปัจจุบัน: รอแม่บ้านทำความสะอาด</p>`}
      ${unpaidSectionHtml}
      <div style="display:flex;flex-direction:column;gap:8px;">${actionButtonsHtml}</div>
    </div>
  `;

  document.body.appendChild(backdrop);
  const closeModal = () => backdrop.remove();
  backdrop.querySelector('#modal-close-x').addEventListener('click', closeModal);

  const shiftIdToUse = currentShift ? (currentShift.local_id || currentShift.id) : 1;

  // กดรับชำระยอดค้างชำระ
  const btnPayUnpaid = backdrop.querySelector('#modal-btn-pay-unpaid');
  if (btnPayUnpaid) {
    btnPayUnpaid.addEventListener('click', async () => {
      const amtInput = backdrop.querySelector('#modal-unpaid-input');
      const methodSelect = backdrop.querySelector('#modal-unpaid-method');
      const payAmt = parseFloat(amtInput?.value) || 0;
      const payMethod = methodSelect?.value || 'CASH';

      if (payAmt <= 0) return alert('กรุณาระบุจำนวนเงินที่รับชำระ');
      if (payAmt > unpaidAmount + 0.001) {
        return alert(`จำนวนเงินเกินยอดค้างชำระ (${unpaidAmount.toLocaleString()} บาท)`);
      }

      btnPayUnpaid.disabled = true;
      try {
        const res = await window.wnApi.payRemainingBalance({
          billId: room.active_bill_id,
          roomId: room.id,
          room_code: room.room_code,
          amount: payAmt,
          paymentMethod: payMethod,
          currentPaidAmount: paidAmount,
          totalAmount,
          shiftId: shiftIdToUse,
          staffId: currentUser?.id,
          staffName: currentUser?.full_name || 'เจ้าหน้าที่'
        });
        if (!res || !res.success) {
          alert(res?.message || 'ไม่สามารถบันทึกการรับชำระได้');
          btnPayUnpaid.disabled = false;
          return;
        }

        const nextPaid = Number(res.paid_amount ?? (paidAmount + payAmt));
        const nextRemain = Math.max(0, totalAmount - nextPaid);

        const amountsEl = backdrop.querySelector('#modal-bill-amounts');
        if (amountsEl) {
          amountsEl.innerHTML = `<b>ยอดรวมบิล:</b> ${totalAmount.toLocaleString()} บาท (ชำระแล้ว ${nextPaid.toLocaleString()} บาท)`;
        }

        const unpaidSec = backdrop.querySelector('#unpaidSection');
        if (nextRemain <= 0 && unpaidSec) {
          unpaidSec.classList.add('hidden');
        } else if (unpaidSec) {
          backdrop.querySelector('#modal-unpaid-label').textContent = `ค้างชำระ: ${nextRemain.toLocaleString()} บาท`;
          amtInput.value = nextRemain;
        }

        alert(`รับชำระยอดค้าง ${payAmt.toLocaleString()} บาท เรียบร้อยแล้ว`);
        if (activeTabId === 'tab-rooms') {
          await renderRoomGridTab(document.getElementById('tab-content-area'));
        }
        closeModal();
        handleRoomCardClick(room.id);
      } catch (err) {
        alert(`เกิดข้อผิดพลาด: ${err.message || err}`);
        btnPayUnpaid.disabled = false;
      }
    });
  }

  const chkModalBackdate = backdrop.querySelector('#modal-chk-backdate-checkin');
  const boxModalBackdate = backdrop.querySelector('#modal-box-backdate-checkin');
  if (chkModalBackdate && boxModalBackdate) {
    chkModalBackdate.addEventListener('change', () => {
      boxModalBackdate.classList.toggle('hidden', !chkModalBackdate.checked);
    });
  }

  const btnCheckin = backdrop.querySelector('#modal-btn-checkin');
  if (btnCheckin) {
    btnCheckin.addEventListener('click', async () => {
      const payMethod = backdrop.querySelector('#modal-checkin-method')?.value || 'CASH';
      const isBackdateCi = Boolean(chkModalBackdate && chkModalBackdate.checked);
      const backdateCiDate = isBackdateCi ? backdrop.querySelector('#modal-inp-backdate-checkin')?.value : null;

      await window.wnApi.checkinBill({
        billId: room.active_bill_id,
        roomId: room.id,
        room_code: room.room_code,
        paidAmount: room.active_grand_total,
        paymentMethod: payMethod,
        shiftId: shiftIdToUse,
        staffId: currentUser.id,
        staffName: currentUser.full_name,
        backdate_date: backdateCiDate
      });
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
        const ok = await wnConfirm(
          `ห้อง ${room.room_code} มีมัดจำกุญแจอยู่แล้ว ${currentDeposit.toLocaleString()} บาท\n` +
          `ต้องการรับมัดจำเพิ่มอีก ${amount.toLocaleString()} บาท (รวมเป็น ${(currentDeposit + amount).toLocaleString()} บาท) กรณีเบิกกุญแจสำรองใช่หรือไม่?`
        );
        if (!ok) return;
      }

      await window.wnApi.addKeyDepositBill({
        billId: room.active_bill_id,
        room_code: room.room_code,
        amount,
        paymentMethod: payMethod,
        shiftId: shiftIdToUse,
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
        billId: room.active_bill_id, room_code: room.room_code, mode: 'HOURS', extraHours: 1, extraCharge: fee,
        paymentMethod: payMethod, shiftId: shiftIdToUse, staffId: currentUser.id, staffName: currentUser.full_name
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
        billId: room.active_bill_id, room_code: room.room_code, mode: 'NIGHTS', extraNights: 1, extraCharge: fee,
        paymentMethod: payMethod, shiftId: shiftIdToUse, staffId: currentUser.id, staffName: currentUser.full_name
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
      if (!(await wnConfirm(`ยืนยันการเช็กเอาต์ห้อง ${room.room_code}?\n- ค่าปรับเกินเวลา: ${overtimeFee} บาท\n- คืนมัดจำกุญแจ: ${keyDepositRefund} บาท`))) return;
      await window.wnApi.checkoutDetailedBill({
        billId: room.active_bill_id, roomId: room.id, room_code: room.room_code, overtimeFee, overtimePayMethod,
        keyDepositRefund, shiftId: shiftIdToUse, staffId: currentUser.id, staffName: currentUser.full_name
      });
      closeModal();
      renderTabContent('tab-rooms');
    });
  }

  const btnCleaned = backdrop.querySelector('#modal-btn-cleaned');
  if (btnCleaned) {
    btnCleaned.addEventListener('click', async () => {
      await window.wnApi.updateRoomStatus({ roomId: room.id, room_code: room.room_code, status: 'AVAILABLE' });
      closeModal();
      renderTabContent('tab-rooms');
    });
  }

  const btnPrintBill = backdrop.querySelector('#modal-btn-print-bill');
  if (btnPrintBill) {
    btnPrintBill.addEventListener('click', async () => {
      const res = await window.wnApi.lockAndPrintBill(room.active_bill_id);
      if (res.success && res.bill) printBillA5Landscape(res.bills || res.bill, systemInfo.settings);
    });
  }

  const btnPrintRr3 = backdrop.querySelector('#modal-btn-print-rr3');
  if (btnPrintRr3) {
    btnPrintRr3.addEventListener('click', async () => {
      const res = await window.wnApi.lockAndPrintBill(room.active_bill_id);
      if (res.success && res.bill) printRegistrationRr3Single(res.bill, systemInfo.settings);
    });
  }

  const btnShortBeforeBook = backdrop.querySelector('#modal-btn-shorttime-before-booking');
  if (btnShortBeforeBook) {
    btnShortBeforeBook.addEventListener('click', () => {
      closeModal();
      preselectedRoomId = room.id;
      openOrFocusTab('tab-booking', 'รับจอง / Walk-in');
      setTimeout(() => {
        document.getElementById('mode-shorttime')?.click();
      }, 150);
    });
  }
    const btnCancelBooking = backdrop.querySelector('#modal-btn-cancel-booking');
  if (btnCancelBooking) {
    btnCancelBooking.addEventListener('click', async () => {
      if (!(await wnConfirm(`ยืนยันการยกเลิกการจองห้อง ${room.room_code} ของคุณ "${room.active_customer_name || '-'}" ใช่หรือไม่?\n(ระบบจะคืนสถานะห้องเป็นสีเขียว "ว่าง" ทันที)`))) return;
      const res = await window.wnApi.cancelBookingBill({
        billId: room.active_bill_id,
        roomId: room.id,
        reason: `ยกเลิกการจองห้อง ${room.room_code} (คุณ${room.active_customer_name || '-'})`,
        staffId: currentUser?.id,
        staffName: currentUser?.full_name || 'เจ้าหน้าที่'
      });
      if (!res || !res.success) return alert(res?.message || 'ไม่สามารถยกเลิกการจองได้');
      closeModal();
      renderTabContent('tab-rooms');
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
  const fmtDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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

	const addonButtonsHtml = addons.map(a => `
	<button type="button" class="btn-secondary btn-add-cart-item" data-id="${a.id}" data-name="${a.name}" data-price="${a.price}" data-unit="${a.unit || 'ชุด'}" style="font-size:12px;padding:6px 10px;">
    + ${a.name} (${Number(a.price).toLocaleString()}฿/${a.unit || 'ชุด'})
	</button>
	`).join('');

  area.innerHTML = `
    <h2 style="margin-bottom:14px;">รับลูกค้า Walk-in / ลงบันทึกจองห้องพัก & ทะเบียนผู้พัก (ร.ร. 3)</h2>
    <div class="split-workspace">
      <div class="card-box">
        ${currentUser && currentUser.role !== 'STAFF' ? `
          <div style="background:#fffbeb;border:1.5px solid #f59e0b;padding:10px 12px;border-radius:8px;margin-bottom:10px;">
            <label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:800;color:#92400e;cursor:pointer;margin:0;">
              <input type="checkbox" id="chk-backdate-mode" style="width:16px;height:16px;" />
              🕒 โหมดทำรายการย้อนหลัง (Backdate Entry)
            </label>
            <div style="font-size:11.5px;color:#b91c1c;font-weight:700;margin-top:4px;line-height:1.4;">
              ** ใช้ในกรณีพิเศษ เช่น เครื่องมีปัญหา หรือระบบขัดข้อง | ผู้ทำรายการ: <u>${currentUser.full_name} (${currentUser.role})</u> (ทำได้โดยผู้มีอำนาจเท่านั้น)
            </div>
            <div id="box-backdate-picker" class="hidden" style="margin-top:8px;padding-top:8px;border-top:1px dashed #fcd34d;display:flex;align-items:center;gap:8px;">
              <span style="font-size:12.5px;font-weight:700;color:#78350f;">เลือกวันที่ทำรายการย้อนหลัง:</span>
              <input type="date" id="bk-backdate-date" value="${fmtDate(today)}" style="padding:5px 8px;border:1.5px solid #d97706;border-radius:5px;font-weight:700;font-size:12.5px;background:#fff;" />
            </div>
          </div>
        ` : ''}
	  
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

        <div class="section-heading">4. รายการเสริม / เงินประกันกุญแจ</div>
        <div style="display:flex;align-items:center;justify-content:space-between;background:#eff6ff;border:1px solid #bfdbfe;padding:8px 12px;border-radius:6px;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
          <div>
            <span style="font-size:13px;font-weight:700;color:#1e40af;">เงินประกันกุญแจ: </span>
            <b id="bk-key-deposit-display" style="font-size:15px;color:#0369a1;">0 บาท</b>
            <input type="hidden" id="bk-key-deposit" value="0" />
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" id="btn-add-key-deposit-std" class="btn-primary" style="font-size:12px;padding:6px 12px;">
              + มัดจำกุญแจ (${Number((systemInfo?.settings?.default_key_deposit) || 100).toLocaleString()}฿)
            </button>
            <button type="button" id="btn-clear-key-deposit" class="btn-secondary" style="font-size:12px;padding:6px 10px;">
              ล้าง (0฿)
            </button>
          </div>
        </div>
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
          <div class="field-box"><label>ยอดที่รับชำระจริงทั้งหมด (บาท)</label><input type="number" id="bk-paid" value="0" /></div>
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
          <div style="display:flex;justify-content:space-between;color:#0369a1;"><span>เงินประกันกุญแจ (คืนเมื่อออก):</span><b id="sum-key-deposit">0.00 บาท</b></div>
          <div style="display:flex;justify-content:space-between;color:#dc2626;"><span>ส่วนลด:</span><b id="sum-discount">-0.00 บาท</b></div>
          <hr style="margin:8px 0;border-color:#cbd5e1;" />
          <div style="display:flex;justify-content:space-between;font-size:18px;color:var(--primary-dark);"><b>ยอดรวมที่ต้องชำระทั้งหมด:</b><b id="sum-grand-total">0.00 บาท</b></div>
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
  const keyDepositInput = document.getElementById('bk-key-deposit');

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
    const keyDeposit = parseFloat(keyDepositInput.value) || 0;
    const discount = parseFloat(discountInput.value) || 0;
    const billNetTotal = Math.max(0, roomTotal + addonTotal - discount);
    const totalToCollect = billNetTotal + keyDeposit;

    document.getElementById('sum-room-count').textContent = selectedRooms.length;
    document.getElementById('sum-room-names').textContent = selectedRooms.length > 0 ? selectedRooms.map(r => r.room_code).join(', ') : '-';
    document.getElementById('sum-nights').textContent = diffDays;
    document.getElementById('sum-room-total').textContent = roomTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' บาท';
    document.getElementById('sum-addon-total').textContent = addonTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' บาท';
    document.getElementById('sum-key-deposit').textContent = keyDeposit.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' บาท';
    document.getElementById('sum-discount').textContent = '-' + discount.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' บาท';
    document.getElementById('sum-grand-total').textContent = totalToCollect.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' บาท';

    if (document.getElementById('bk-pay-method').value !== 'UNPAID') paidInput.value = totalToCollect;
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
      const id = btn.dataset.id, name = btn.dataset.name, price = parseFloat(btn.dataset.price), unit = btn.dataset.unit || 'ชุด';
      const found = addonCart.find(x => x.id === id);
      if (found) found.qty += 1; else addonCart.push({ id, name, price, unit, qty: 1 });
      renderAddonCart();
    });
  });

  checkinInput.addEventListener('change', recalculateTotals);
  checkoutInput.addEventListener('change', recalculateTotals);
  discountInput.addEventListener('input', recalculateTotals);
  const stdKeyDepositAmt = Number((systemInfo?.settings?.default_key_deposit) || 100);
  const keyDepositDisplay = document.getElementById('bk-key-deposit-display');

  document.getElementById('btn-add-key-deposit-std').addEventListener('click', () => {
    const nextVal = (parseFloat(keyDepositInput.value) || 0) + stdKeyDepositAmt;
    keyDepositInput.value = nextVal;
    if (keyDepositDisplay) keyDepositDisplay.textContent = `${nextVal.toLocaleString()} บาท`;
    recalculateTotals();
  });

  document.getElementById('btn-clear-key-deposit').addEventListener('click', () => {
    keyDepositInput.value = 0;
    if (keyDepositDisplay) keyDepositDisplay.textContent = '0 บาท';
    recalculateTotals();
  });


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

  // <-- วางชุดที่ 3.1 ตรงช่องว่างนี้เลยครับ -->
  const chkBackdate = document.getElementById('chk-backdate-mode');
  const boxBackdatePicker = document.getElementById('box-backdate-picker');
  const inpBackdate = document.getElementById('bk-backdate-date');
  if (chkBackdate && boxBackdatePicker && inpBackdate) {
    chkBackdate.addEventListener('change', () => {
      boxBackdatePicker.classList.toggle('hidden', !chkBackdate.checked);
      if (chkBackdate.checked) {
        checkinInput.value = inpBackdate.value;
        recalculateTotals();
      }
    });
    inpBackdate.addEventListener('change', () => {
      checkinInput.value = inpBackdate.value;
      recalculateTotals();
    });
  }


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

    const shiftIdToUse = currentShift ? (currentShift.local_id || currentShift.id) : 1;
    const rawPaidInput = parseFloat(paidInput.value) || 0;
    const keyDepositVal = parseFloat(keyDepositInput.value) || 0;
    const billOnlyPaid = Math.max(0, rawPaidInput - keyDepositVal);

    const payload = {
      doc_type: selectedDocType,
      backdate_date: (document.getElementById('chk-backdate-mode')?.checked) ? document.getElementById('bk-backdate-date').value : null,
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
      paid_amount: billOnlyPaid,
      key_deposit_amount: keyDepositVal,
      slip_image_path: attachedSlipFile,
      shift_id: shiftIdToUse,
      created_by_user_id: currentUser.id
    };

    await window.wnApi.saveCustomer({
      cust_name: custName, cust_phone: payload.customer_phone, cust_tax_id: payload.customer_tax_id,
      cust_address: payload.customer_address, nationality: payload.nationality, occupation: payload.occupation
    });

    let res = await window.wnApi.createMultiBill(payload);
    if (!res.success && res.requireConfirm) {
      if (!(await wnConfirm(res.message))) return;
      res = await window.wnApi.createMultiBill({ ...payload, force_override: true });
    }
    if (!res.success) return alert(res.message);


    preselectedRoomId = null;
    if (printMode === 'BILL') {
      const printRes = await window.wnApi.lockAndPrintGroupBill(res.billIds);
      if (printRes.success && printRes.bills) printBillA5Landscape(printRes.bills, systemInfo.settings);
    } else if (printMode === 'RR3') {
      const printRes = await window.wnApi.lockAndPrintGroupBill(res.billIds);
      if (printRes.success && printRes.bills && printRes.bills.length > 0) printRegistrationRr3Single(printRes.bills[0], systemInfo.settings);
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
      <td style="padding:8px;text-align:right;">${Number(a.price).toLocaleString()}฿ / ${a.unit || 'ชุด'}</td>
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
          <div class="field-box"><label>ชื่อรายการ *</label><input type="text" id="ad-name" placeholder="เช่น เตียงเสริม, น้ำดื่ม, ยาสีฟัน" /></div>
          <div class="form-grid-3">
            <div class="field-box"><label>ราคา (฿)</label><input type="number" id="ad-price" value="100" /></div>
            <div class="field-box"><label>หน่วยนับ *</label><input type="text" id="ad-unit" placeholder="เช่น ชุด, ขวด, ชิ้น" value="ชุด" /></div>
            <div class="field-box" style="justify-content:flex-end;">
              <button type="button" id="btn-save-addon" class="btn-primary">บันทึกรายการ</button>
            </div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
              <th style="padding:8px;text-align:left;">รายการ</th>
              <th style="padding:8px;text-align:right;">ราคา / หน่วย</th>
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
    if (!(await wnConfirm(`ต้องการลบห้อง ${code} ใช่หรือไม่?`))) return;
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
    document.getElementById('ad-unit').value = a.unit || 'ชุด';
  };

  window.deleteAddonItem = async (id, name) => {
    if (!(await wnConfirm(`ต้องการลบรายการ "${name}" ใช่หรือไม่?`))) return;
    await window.wnApi.deleteAddon(id);
    renderTabContent('tab-manage-rooms');
  };

  document.getElementById('btn-save-addon').addEventListener('click', async () => {
    const name = document.getElementById('ad-name').value.trim();
    if (!name) return alert('กรุณากรอกชื่อรายการ');
    await window.wnApi.saveAddon({
      id: document.getElementById('ad-id').value ? parseInt(document.getElementById('ad-id').value, 10) : null,
      name,
      price: parseFloat(document.getElementById('ad-price').value) || 0,
      unit: document.getElementById('ad-unit').value.trim() || 'ชุด'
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
      <div class="section-heading">ตั้งค่าเวลาเช็กเอาต์ การแจ้งเตือน และเงินประกันกุญแจมาตรฐาน</div>
      <div class="form-grid-2">
        <div class="field-box"><label>เวลาเช็กเอาต์มาตรฐาน (ค้างคืน)</label><input type="time" id="set-std-out" value="${s.standard_checkout_time || '12:00'}" /></div>
        <div class="field-box"><label>แจ้งเตือนล่วงหน้าก่อนออก (นาที)</label><input type="number" id="set-warn-mins" value="${s.checkout_warn_minutes || '30'}" min="5" /></div>
      </div>
	  
      <div class="form-grid-2">
        <div class="field-box"><label>ระยะเวลาพักชั่วคราว (ชั่วโมง)</label><input type="number" id="set-short-hrs" value="${s.short_time_hours || '2'}" min="1" /></div>
        <div class="field-box"><label>เงินประกันกุญแจมาตรฐาน (บาท — แสดงบนปุ่มกด)</label><input type="number" id="set-default-deposit" value="${s.default_key_deposit || '100'}" min="0" /></div>
      </div>

      <div class="section-heading">บัญชีธนาคารและ QR Code สำหรับรับโอนเงิน</div>
      <div class="form-grid-3">
        <div class="field-box"><label>ธนาคาร</label><input type="text" id="set-bank" value="${s.bank_name || ''}" /></div>
        <div class="field-box"><label>เลขที่บัญชี</label><input type="text" id="set-acc-no" value="${s.bank_account_no || ''}" /></div>
        <div class="field-box"><label>ชื่อบัญชี</label><input type="text" id="set-acc-name" value="${s.bank_account_name || ''}" /></div>
      </div>
      <div style="display:flex;align-items:center;gap:14px;background:#f0fdf4;border:1px solid #bbf7d0;padding:10px 14px;border-radius:8px;margin-top:8px;">
        <img id="preview-qr-img" src="${s.resort_qr_data || ''}" style="width:72px;height:72px;object-fit:contain;border:1px solid #cbd5e1;border-radius:6px;background:#fff;${s.resort_qr_data ? '' : 'display:none;'}" />
        <div style="flex:1;">
          <label style="font-size:13px;font-weight:700;color:#166534;">รูปภาพ QR Code รับเงินของรีสอร์ท (แสดงบนใบจอง / ใบแจ้งยอดค้างชำระ)</label>
          <div style="font-size:11.5px;color:#475569;margin-bottom:6px;">อัปโหลดรูปป้าย QR Code พร้อมเพย์หรือบัญชีธนาคารของรีสอร์ท เพื่อแสดงมุมซ้ายล่างของใบจอง</div>
          <input type="file" id="inp-qr-file" accept="image/*" style="font-size:12px;" />
          <input type="hidden" id="set-qr-data" value="${s.resort_qr_data || ''}" />
        </div>
      </div>

      <button type="button" id="btn-save-resort" class="btn-primary" style="margin-top:10px;">บันทึกการตั้งค่าทั้งหมด</button>
    </div>
  `;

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

  document.getElementById('inp-qr-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      document.getElementById('set-qr-data').value = reader.result;
      const prev = document.getElementById('preview-qr-img');
      prev.src = reader.result;
      prev.style.display = 'block';
    };
    reader.readAsDataURL(file);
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
      default_key_deposit: document.getElementById('set-default-deposit').value || '100',
      bank_name: document.getElementById('set-bank').value.trim(),
      bank_account_no: document.getElementById('set-acc-no').value.trim(),
      bank_account_name: document.getElementById('set-acc-name').value.trim(),
      resort_qr_data: document.getElementById('set-qr-data').value
	  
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
        topLogo.style.width = '62px';
        topLogo.style.height = '62px';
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
  const pendingCount = Array.isArray(pendingOutbox) ? pendingOutbox.length : Number(pendingOutbox.count || 0);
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
      <div class="section-heading">คิวข้อมูลรอซิงก์ขึ้น Cloud / แจ้งเตือน LINE (${pendingCount} รายการ)</div>
      <div style="font-size:12.5px;color:#475569;">
        ${pendingCount === 0 ? 'ข้อมูลทั้งหมดซิงก์เรียบร้อย ไม่มีรายการค้างส่ง' : `มีข้อมูลรอส่งขึ้น Cloud จำนวน ${pendingCount} รายการ (ระบบจะทยอยส่งอัตโนมัติทุก 25 วินาที)`}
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

// ================= 6. หน้าจัดการผู้ใช้งาน (4 สิทธิ์: SYSADMIN / CEO / MANAGER / STAFF) =================
async function renderUsersTab(area) {
  const actorRole = String((currentUser && currentUser.role) || '').toUpperCase();
  const isManager = actorRole === 'MANAGER';
  if (!['MANAGER', 'CEO', 'SYSADMIN'].includes(actorRole)) {
    area.innerHTML = `<div class="card-box" style="color:#dc2626;font-weight:700;">คุณไม่มีสิทธิ์เข้าถึงหน้าจัดการผู้ใช้งาน</div>`;
    return;
  }

  const users = await window.wnApi.getAllUsers();
  const rowsHtml = users.map(u => {
    const isActive = Number(u.is_active) === 1;
    const isMainAdmin = u.username === 'admin';
    const canManageThisUser = !isManager || String(u.role || '').toUpperCase() === 'STAFF';

    return `
      <tr style="border-bottom:1px solid #e2e8f0;${!isActive ? 'opacity:0.55;background:#f8fafc;' : ''}">
        <td style="padding:10px;"><b>${u.username}</b></td>
        <td style="padding:10px;">${u.full_name}</td>
        <td style="padding:10px;"><b>${u.role}</b></td>
        <td style="padding:10px;">
          <span style="padding:3px 10px;border-radius:12px;font-size:12px;font-weight:700;${isActive ? 'background:#dcfce7;color:#166534;' : 'background:#fee2e2;color:#991b1b;'}">
            ${isActive ? 'ใช้งานปกติ' : 'ปิดใช้งาน'}
          </span>
        </td>
        <td style="padding:10px;text-align:center;white-space:nowrap;">
          ${canManageThisUser ? `
            <button type="button" class="btn-secondary btn-edit-user" data-id="${u.id}" style="padding:4px 10px;font-size:12px;">แก้ไข / เปลี่ยนรหัส</button>
            ${!isMainAdmin ? `
              <button type="button" class="${isActive ? 'btn-danger' : 'btn-primary'} btn-toggle-user" data-id="${u.id}" style="padding:4px 10px;font-size:12px;">
                ${isActive ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
              </button>
            ` : ''}
          ` : `<span style="font-size:11.5px;color:#94a3b8;">จำกัดสิทธิ์ผู้จัดการ</span>`}
        </td>
      </tr>
    `;
  }).join('');

  const roleOptionsHtml = isManager
    ? `<option value="STAFF">STAFF (พนักงานหน้างาน)</option>`
    : `
      <option value="STAFF">STAFF (พนักงานหน้างาน)</option>
      <option value="MANAGER">MANAGER (ผู้จัดการหน้างาน)</option>
      <option value="CEO">CEO (เจ้าของ / ผู้บริหารระดับสูง)</option>
      <option value="SYSADMIN">SYSADMIN (ช่างเทคนิค / ผู้ดูแลระบบ)</option>
    `;

  area.innerHTML = `
    <h2 style="margin-bottom:6px;">จัดการบัญชีผู้ใช้งานระบบ (SysAdmin / CEO / Manager / Staff)</h2>
    ${isManager ? `<p style="font-size:12.5px;color:#b45309;font-weight:700;margin-bottom:12px;">* สิทธิ์ผู้จัดการ (MANAGER): สามารถเพิ่ม อนุมัติ และแก้ไขได้เฉพาะบัญชีพนักงาน (STAFF) เท่านั้น</p>` : ''}
    <div class="card-box" style="max-width:860px;">
      <div class="form-grid-3">
        <div class="field-box"><label>Username *</label><input type="text" id="usr-name" placeholder="เช่น staff2" /></div>
        <div class="field-box"><label>รหัสผ่าน *</label><input type="text" id="usr-pass" value="1234" /></div>
        <div class="field-box"><label>ชื่อ-สกุล *</label><input type="text" id="usr-full" placeholder="ชื่อพนักงาน" /></div>
      </div>
      <div class="form-grid-2">
        <div class="field-box">
          <label>สิทธิ์การใช้งาน</label>
          <select id="usr-role">${roleOptionsHtml}</select>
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

  document.getElementById('btn-save-usr').addEventListener('click', async () => {
    const username = document.getElementById('usr-name').value.trim();
    const password = document.getElementById('usr-pass').value.trim();
    const fullName = document.getElementById('usr-full').value.trim();
    const role = document.getElementById('usr-role').value;
    if (!username || !password || !fullName) return alert('กรุณากรอกข้อมูลให้ครบ');
    const res = await window.wnApi.saveUser({ username, password, full_name: fullName, role, is_active: 1, actorRole });
    if (res && res.success === false) return alert(res.message);
    renderUsersTab(area);
  });

  area.querySelectorAll('.btn-toggle-user').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.id);
      const u = users.find(x => x.id === id);
      if (!u) return;
      const nextActive = Number(u.is_active) === 1 ? 0 : 1;
      const actionTxt = nextActive === 0 ? 'ปิดใช้งาน' : 'เปิดใช้งาน';
      if (!(await wnConfirm(`ยืนยันการ${actionTxt}บัญชี "${u.username} (${u.full_name})" ใช่หรือไม่?`))) return;
      const res = await window.wnApi.saveUser({
        id: u.id, username: u.username, full_name: u.full_name, role: u.role, is_active: nextActive, actorRole
      });
      if (res && res.success === false) return alert(res.message);
      renderUsersTab(area);
    });
  });

  area.querySelectorAll('.btn-edit-user').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      const u = users.find(x => x.id === id);
      if (!u) return;

      const editRoleOptions = isManager
        ? `<option value="STAFF" selected>STAFF (พนักงานหน้างาน)</option>`
        : `
          <option value="STAFF" ${u.role === 'STAFF' ? 'selected' : ''}>STAFF (พนักงานหน้างาน)</option>
          <option value="MANAGER" ${u.role === 'MANAGER' ? 'selected' : ''}>MANAGER (ผู้จัดการหน้างาน)</option>
          <option value="CEO" ${u.role === 'CEO' ? 'selected' : ''}>CEO (เจ้าของ / ผู้บริหารระดับสูง)</option>
          <option value="SYSADMIN" ${u.role === 'SYSADMIN' ? 'selected' : ''}>SYSADMIN (ช่างเทคนิค / ผู้ดูแลระบบ)</option>
        `;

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
            <select id="edit-usr-role" ${u.username === 'admin' ? 'disabled' : ''}>${editRoleOptions}</select>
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

        const res = await window.wnApi.saveUser({
          id: u.id, username: newUsername, password: newPass, full_name: newFull, role: newRole, is_active: Number(u.is_active), actorRole
        });
        if (res && res.success === false) return alert(res.message);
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
    if (!(await wnConfirm('คำเตือน: การเรียกคืนข้อมูลจะทับข้อมูลปัจจุบันทั้งหมด ยืนยันดำเนินการต่อหรือไม่?'))) return;
    const res = await window.wnApi.restoreDatabase();
    if (!res.canceled) {
      alert('เรียกคืนข้อมูลเรียบร้อยแล้ว ระบบจะรีโหลดหน้าจอใหม่');
      location.reload();
    }
  });
}

// ================= 8. หน้าต่างส่งมอบลิ้นชักเงินสดตอนสลับคนทำงานในรอบเดียวกัน =================
function showDrawerHandoverPopup(info) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const shiftLabel = info.shiftCode === 'NIGHT' ? 'รอบบ่าย-ดึก (17:00 - 07:30 น.)' : 'รอบเช้า (07:30 - 17:00 น.)';
  const realShiftNo = info.localId || info.shiftId;

  backdrop.innerHTML = `
    <div class="modal-box" style="max-width:460px;border-top:5px solid #0f766e;">
      <h3 style="color:#0f766e;margin-bottom:8px;">ส่งมอบลิ้นชักเงินสดระหว่างรอบปฏิบัติงาน (รอบที่ #${realShiftNo})</h3>
      <p style="font-size:13px;color:#334155;margin-bottom:12px;">
        คุณกำลังเข้าทำงานต่อจาก <b>${info.fromStaffName}</b> ใน <b>${shiftLabel}</b><br/>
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
        <label>หมายเหตุการส่งมอบ (เช่น พักเที่ยง / สลับคนทำงาน)</label>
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

// ================= 10. หน้าออกบิลแยก (นอกระบบบัญชี — เก็บประวัติแยก 100%) =================
async function renderCustomBillsTab(area) {
  const rooms = await window.wnApi.getAllRooms();
  const addons = await window.wnApi.getAllAddons();
  const savedBills = await window.wnApi.getCustomBills();

  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const fmtDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const historyOptionsHtml = savedBills.map(b =>
    `<option value="${b.id}">[${b.doc_number}] ${b.customer_name} — ${Number(b.grand_total || 0).toLocaleString()}฿ (${b.doc_date})</option>`
  ).join('');

  const quickSelectOptionsHtml = [
    `<option value="">-- เลือกห้องพัก / บริการจากฐานข้อมูล --</option>`,
    ...rooms.map(r => `<option value="ROOM|${r.room_code}|${r.room_type}|${r.price_per_night}|คืน">ห้อง ${r.room_code} (${r.room_type}) — ${Number(r.price_per_night).toLocaleString()}฿/คืน</option>`),
    ...addons.map(a => `<option value="ADDON|${a.name}||${a.price}|${a.unit || 'ชุด'}">เสริม: ${a.name} — ${Number(a.price).toLocaleString()}฿/${a.unit || 'ชุด'}</option>`)
  ].join('');

  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
      <div>
        <h2 style="margin:0;">🧾 ออกบิลแยก / จัดทำเอกสารอิสระ (นอกระบบบัญชี)</h2>
        <div style="font-size:12px;color:#b45309;font-weight:600;margin-top:2px;">
          * เก็บประวัติแยกในตารางอิสระ ปรับแก้รายการ/ราคา/วันที่ได้ทุกช่อง (ไม่กระทบยอดบัญชีหลักและลิ้นชักพนักงาน)
        </div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <button type="button" id="cb-btn-new" class="btn-primary" style="padding:7px 14px;">+ เปิดบิลเปล่าใบใหม่</button>
        <select id="cb-history-select" style="padding:7px 10px;border:1.5px solid #0f766e;border-radius:6px;font-size:12.5px;font-weight:600;min-width:270px;">
          <option value="">-- หรือเลือกประวัติบิลแยกจาก SQLite (${savedBills.length} ใบ) --</option>
          ${historyOptionsHtml}
        </select>
        <button type="button" id="cb-btn-del-history" class="btn-danger hidden" style="padding:7px 10px;font-size:12px;">ลบบิลนี้</button>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1.1fr 0.9fr;gap:16px;align-items:start;">
      <!-- ฝั่งซ้าย: ฟอร์มกรอกและแก้ไขรายการอิสระ -->
      <div class="card-box">
        <input type="hidden" id="cb-edit-id" value="" />
        <div class="form-grid-3">
          <div class="field-box">
            <label>ประเภทหัวเอกสาร</label>
            <select id="cb-doc-title">
              <option value="ใบเสร็จรับเงิน / RECEIPT">ใบเสร็จรับเงิน / RECEIPT</option>
              <option value="ใบแจ้งหนี้ / INVOICE">ใบแจ้งหนี้ / INVOICE</option>
              <option value="ใบเสนอราคา / QUOTATION">ใบเสนอราคา / QUOTATION</option>
            </select>
          </div>
          <div class="field-box">
            <label>เลขที่เอกสาร/พิมพ์แก้ไขได้</label>
            <input type="text" id="cb-doc-number" placeholder="WN-2070-01-0001" />
          </div>
          <div class="field-box">
            <label>วันที่ออกเอกสาร (แก้ได้อิสระ)</label>
            <input type="date" id="cb-doc-date" value="${fmtDate(today)}" />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="field-box" style="position:relative;">
            <label>ชื่อลูกค้า * (พิมพ์เพื่อดึงจากฐานลูกค้าเก่าได้)</label>
            <input type="text" id="cb-cust-name" placeholder="พิมพ์ชื่อลูกค้าหรือชื่อบริษัท..." autocomplete="off" />
            <div id="cb-cust-dropdown" class="hidden" style="position:absolute;top:100%;left:0;right:0;background:#fff;border:1.5px solid #0f766e;border-radius:6px;max-height:160px;overflow-y:auto;z-index:99;box-shadow:0 4px 12px rgba(0,0,0,0.15);"></div>
          </div>
          <div class="field-box">
            <label>เลขประจำตัวผู้เสียภาษี / บัตร ปชช.</label>
            <input type="text" id="cb-cust-taxid" placeholder="ระบุเลขประจำตัวผู้เสียภาษี" />
          </div>
        </div>

        <div class="field-box">
          <label>ที่อยู่ลูกค้า</label>
          <input type="text" id="cb-cust-address" placeholder="ระบุที่อยู่สำหรับแสดงบนหัวบิล" />
        </div>

        <div class="form-grid-3">
          <div class="field-box"><label>เข้าพักวันที่ </label><input type="date" id="cb-checkin" value="${fmtDate(today)}" /></div>
          <div class="field-box"><label>ออกวันที่ </label><input type="date" id="cb-checkout" value="${fmtDate(tomorrow)}" /></div>
          <div class="field-box"><label>จำนวนคืน</label><input type="number" id="cb-nights" value="1" min="1" /></div>
        </div>

        <div class="section-heading">รายการในบิล (แก้ไขชื่อ จำนวน หน่วย และราคาได้ทุกช่อง)</div>
        <div style="display:flex;gap:8px;margin-bottom:8px;">
          <select id="cb-quick-select" style="flex:1;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px;">
            ${quickSelectOptionsHtml}
          </select>
        <button type="button" id="cb-btn-add-from-db" class="btn-primary" style="font-size:12px;">+ เพิ่มรายการ</button>
        <button type="button" id="cb-btn-add-blank" style="font-size:12px;padding:6px 12px;border-radius:6px;font-weight:700;cursor:pointer;background:#dcfce7;color:#166534;border:1px solid #86efac;">+ พิมพ์รายการเอง</button>
        </div>

        <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:10px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
              <th style="padding:6px;text-align:left;">รายละเอียดรายการ</th>
              <th style="padding:6px;text-align:center;width:58px;">จำนวน</th>
              <th style="padding:6px;text-align:center;width:62px;">หน่วย</th>
              <th style="padding:6px;text-align:right;width:85px;">ราคา/หน่วย</th>
              <th style="padding:6px;text-align:right;width:85px;">รวมเงิน</th>
              <th style="padding:6px;text-align:center;width:34px;">ลบ</th>
            </tr>
          </thead>
          <tbody id="cb-items-tbody"></tbody>
        </table>

        <div class="form-grid-2">
          <div class="field-box">
            <label>ส่วนลดท้ายบิล (บาท)</label>
            <input type="number" id="cb-discount" value="0" min="0" />
          </div>
          <div class="field-box">
            <label>หมายเหตุเพิ่มเติม</label>
            <input type="text" id="cb-extra-remark" placeholder="เช่น อาหารเช้า, ค่าบริการจัดประชุม ฯลฯ" />
          </div>
        </div>

        <div style="display:flex;gap:10px;margin-top:10px;">
          <button type="button" id="cb-btn-save-only" class="btn-secondary" style="flex:1;padding:10px;font-weight:700;">💾 บันทึกประวัติบิลแยก</button>
          <button type="button" id="cb-btn-save-print" class="btn-primary" style="flex:1.4;padding:10px;font-weight:700;font-size:14px;">🖨️ บันทึก และ สั่งพิมพ์เอกสาร (A5)</button>
        </div>
      </div>

      <!-- ฝั่งขวา: ตัวอย่างหน้าบิลแบบเรียลไทม์ (Live Preview) -->
      <div class="card-box" style="background:#f8fafc;position:sticky;top:0;">
        <div class="section-heading">ตัวอย่างหน้าเอกสาร (Live Preview)</div>
        <div id="cb-live-preview" style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:12px;font-size:11.5px;box-shadow:0 2px 8px rgba(0,0,0,0.06);"></div>
      </div>
    </div>
  `;
  
let customItems = [];

  function calcNetTotal() {
    const sub = customItems.reduce((s, it) => s + (Number(it.qty || 0) * Number(it.price || 0)), 0);
    const disc = Number(document.getElementById('cb-discount').value || 0);
    return Math.max(0, sub - disc);
  }

  function renderItemsTableAndPreview() {
    const tbody = document.getElementById('cb-items-tbody');
    tbody.innerHTML = customItems.map((it, idx) => {
      const lineTotal = Number(it.qty || 0) * Number(it.price || 0);
      return `
        <tr style="border-bottom:1px solid #e2e8f0;">
          <td style="padding:4px;"><input type="text" class="cb-inp-desc" data-idx="${idx}" value="${it.desc}" style="width:100%;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;font-size:12px;" /></td>
          <td style="padding:4px;"><input type="number" class="cb-inp-qty" data-idx="${idx}" value="${it.qty}" min="1" style="width:100%;padding:4px;border:1px solid #cbd5e1;border-radius:4px;text-align:center;font-size:12px;" /></td>
          <td style="padding:4px;"><input type="text" class="cb-inp-unit" data-idx="${idx}" value="${it.unit}" style="width:100%;padding:4px;border:1px solid #cbd5e1;border-radius:4px;text-align:center;font-size:12px;" /></td>
          <td style="padding:4px;"><input type="number" class="cb-inp-price" data-idx="${idx}" value="${it.price}" min="0" style="width:100%;padding:4px;border:1px solid #cbd5e1;border-radius:4px;text-align:right;font-size:12px;font-weight:700;" /></td>
          <td class="cb-line-total" style="padding:4px;text-align:right;font-weight:700;">${lineTotal.toLocaleString()}</td>
          <td style="padding:4px;text-align:center;"><button type="button" class="btn-danger cb-btn-rm-row" data-idx="${idx}" style="padding:2px 6px;font-size:11px;">X</button></td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.cb-inp-desc').forEach(el => el.addEventListener('input', (e) => {
      customItems[e.target.dataset.idx].desc = e.target.value;
      updateLivePreview();
    }));

    tbody.querySelectorAll('.cb-inp-qty').forEach(el => el.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.idx);
      customItems[idx].qty = parseFloat(e.target.value) || 0;
      const rowTotal = customItems[idx].qty * Number(customItems[idx].price || 0);
      e.target.closest('tr').querySelector('.cb-line-total').textContent = rowTotal.toLocaleString();
      updateLivePreview();
    }));

    tbody.querySelectorAll('.cb-inp-unit').forEach(el => el.addEventListener('input', (e) => {
      customItems[e.target.dataset.idx].unit = e.target.value;
      updateLivePreview();
    }));

    tbody.querySelectorAll('.cb-inp-price').forEach(el => el.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.idx);
      customItems[idx].price = parseFloat(e.target.value) || 0;
      const rowTotal = Number(customItems[idx].qty || 0) * customItems[idx].price;
      e.target.closest('tr').querySelector('.cb-line-total').textContent = rowTotal.toLocaleString();
      updateLivePreview();
    }));

    tbody.querySelectorAll('.cb-btn-rm-row').forEach(el => el.addEventListener('click', (e) => {
      customItems.splice(Number(e.target.dataset.idx), 1);
      renderItemsTableAndPreview();
    }));

    updateLivePreview();
  }


  function updateLivePreview() {
    const s = systemInfo.settings || {};
    const docTitle = document.getElementById('cb-doc-title').value;
    const autoPreviewNo = `WN-${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(savedBills.length + 1).padStart(3, '0')}`;
    const docNo = document.getElementById('cb-doc-number').value.trim() || autoPreviewNo;
    const docDate = formatThaiDateBE(document.getElementById('cb-doc-date').value);
    const custName = document.getElementById('cb-cust-name').value.trim() || '........................................';
    const custAddr = document.getElementById('cb-cust-address').value.trim() || '-';
    const custTax = document.getElementById('cb-cust-taxid').value.trim() || '-';
    const chkIn = formatThaiDateBE(document.getElementById('cb-checkin').value);
    const chkOut = formatThaiDateBE(document.getElementById('cb-checkout').value);
    const nights = document.getElementById('cb-nights').value || 1;
    const extraRem = document.getElementById('cb-extra-remark').value.trim();
    const disc = Number(document.getElementById('cb-discount').value || 0);
    const netTotal = calcNetTotal();

    const previewRows = customItems.map((it, i) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:3px 5px;text-align:center;">${i + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:3px 5px;">${it.desc || '-'}</td>
        <td style="border:1px solid #cbd5e1;padding:3px 5px;text-align:center;">${it.qty} ${it.unit}</td>
        <td style="border:1px solid #cbd5e1;padding:3px 5px;text-align:right;">${Number(it.price || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        <td style="border:1px solid #cbd5e1;padding:3px 5px;text-align:right;">${(Number(it.qty || 0) * Number(it.price || 0)).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
      </tr>
    `).join('');

    document.getElementById('cb-live-preview').innerHTML = `
      <div style="display:flex;justify-content:space-between;border-bottom:2px solid #0f766e;padding-bottom:4px;margin-bottom:5px;">
        <div>
          <div style="font-weight:800;color:#0f766e;font-size:13px;">${s.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท'}</div>
          <div style="font-size:10px;color:#475569;">${s.resort_address || ''}</div>
        </div>
        <div style="text-align:right;font-size:10.5px;">
          <div style="font-weight:800;color:#0f766e;">${docTitle}</div>
          <div>เลขที่: <b>${docNo}</b> | วันที่: <b>${docDate}</b></div>
        </div>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:4px 6px;border-radius:4px;margin-bottom:5px;font-size:11px;">
        <div><b>ชื่อลูกค้า:</b> ${custName}</div>
        <div><b>ที่อยู่:</b> ${custAddr} | <b>เลขผู้เสียภาษี:</b> ${custTax}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:11px;margin-bottom:5px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:3px;width:30px;">ที่</th>
            <th style="border:1px solid #cbd5e1;padding:3px;text-align:left;">รายการ</th>
            <th style="border:1px solid #cbd5e1;padding:3px;width:55px;">จำนวน</th>
            <th style="border:1px solid #cbd5e1;padding:3px;width:65px;text-align:right;">ราคา</th>
            <th style="border:1px solid #cbd5e1;padding:3px;width:70px;text-align:right;">รวมเงิน</th>
          </tr>
        </thead>
        <tbody>${previewRows}</tbody>
        <tfoot>
          ${disc > 0 ? `<tr><td colspan="4" style="border:1px solid #cbd5e1;padding:3px;text-align:right;color:#dc2626;">ส่วนลด</td><td style="border:1px solid #cbd5e1;padding:3px;text-align:right;color:#dc2626;">-${disc.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>` : ''}
          <tr style="background:#f0fdf4;font-weight:800;">
            <td colspan="4" style="border:1px solid #cbd5e1;padding:4px;text-align:right;color:#0f766e;">รวมเงินสุทธิ</td>
            <td style="border:1px solid #cbd5e1;padding:4px;text-align:right;color:#0f766e;">${netTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
          </tr>
        </tfoot>
      </table>
      <div style="font-size:10.5px;color:#334155;">
        <div><b>หมายเหตุ:</b> เข้าพักวันที่ ${chkIn} ออกวันที่ ${chkOut} รวมพัก ${nights} คืน</div>
        ${extraRem ? `<div><b>เพิ่มเติม:</b> ${extraRem}</div>` : ''}
      </div>
    `;
  }

  // ค้นหาลูกค้าเก่าจากฐานข้อมูลมาเติมอัตโนมัติ
  const cbCustInput = document.getElementById('cb-cust-name');
  const cbCustDrop = document.getElementById('cb-cust-dropdown');
  cbCustInput.addEventListener('input', async () => {
    updateLivePreview();
    const kw = cbCustInput.value.trim();
    if (kw.length < 2) return cbCustDrop.classList.add('hidden');
    const list = await window.wnApi.searchCustomers(kw);
    if (!list || list.length === 0) return cbCustDrop.classList.add('hidden');
    cbCustDrop.innerHTML = list.map(c => `
      <div class="cb-cus-opt" style="padding:6px 8px;border-bottom:1px solid #f1f5f9;cursor:pointer;font-size:12px;" data-cus='${JSON.stringify(c).replace(/'/g, "&#39;")}'>
        <b>${c.cust_name}</b> <span style="color:#64748b;font-size:11px;">(${c.cust_tax_id || '-'})</span>
      </div>
    `).join('');
    cbCustDrop.classList.remove('hidden');
    cbCustDrop.querySelectorAll('.cb-cus-opt').forEach(opt => {
      opt.addEventListener('click', () => {
        const c = JSON.parse(opt.dataset.cus);
        cbCustInput.value = c.cust_name || '';
        document.getElementById('cb-cust-address').value = c.cust_address || '';
        document.getElementById('cb-cust-taxid').value = c.cust_tax_id || '';
        cbCustDrop.classList.add('hidden');
        updateLivePreview();
      });
    });
  });

  ['cb-doc-title', 'cb-doc-number', 'cb-doc-date', 'cb-cust-taxid', 'cb-cust-address', 'cb-checkin', 'cb-checkout', 'cb-nights', 'cb-discount', 'cb-extra-remark'].forEach(id => {
    document.getElementById(id).addEventListener('input', updateLivePreview);
  });

  document.getElementById('cb-btn-add-from-db').addEventListener('click', () => {
    const val = document.getElementById('cb-quick-select').value;
    if (!val) return;
    const [kind, codeOrName, roomType, priceStr, unit] = val.split('|');
    const nights = Number(document.getElementById('cb-nights').value || 1);
    const desc = kind === 'ROOM' ? `ค่าห้องพัก ${codeOrName} (${roomType})` : `รายการเสริม: ${codeOrName}`;
    customItems.push({ desc, qty: kind === 'ROOM' ? nights : 1, unit: unit || 'ชุด', price: parseFloat(priceStr) || 0 });
    renderItemsTableAndPreview();
  });

  document.getElementById('cb-btn-add-blank').addEventListener('click', () => {
    customItems.push({ desc: '', qty: 1, unit: 'คืน', price: 0 });
    renderItemsTableAndPreview();
  });

  // โหลดประวัติบิลแยกเก่ากลับมาแก้ไข / พิมพ์ซ้ำ
  document.getElementById('cb-history-select').addEventListener('change', (e) => {
    const id = Number(e.target.value);
    const delBtn = document.getElementById('cb-btn-del-history');
    if (!id) {
      delBtn.classList.add('hidden');
      return;
    }
    const found = savedBills.find(x => Number(x.id) === id);
    if (!found) return;
    delBtn.classList.remove('hidden');
    document.getElementById('cb-edit-id').value = found.id;
    document.getElementById('cb-doc-title').value = found.doc_title || 'ใบเสร็จรับเงิน / RECEIPT';
    document.getElementById('cb-doc-number').value = found.doc_number || '';
    document.getElementById('cb-doc-date').value = found.doc_date || fmtDate(today);
    document.getElementById('cb-cust-name').value = found.customer_name || '';
    document.getElementById('cb-cust-taxid').value = found.customer_tax_id || '';
    document.getElementById('cb-cust-address').value = found.customer_address || '';
    document.getElementById('cb-checkin').value = found.check_in_date || fmtDate(today);
    document.getElementById('cb-checkout').value = found.check_out_date || fmtDate(tomorrow);
    document.getElementById('cb-nights').value = found.nights || 1;
    document.getElementById('cb-discount').value = found.discount_amount || 0;
    document.getElementById('cb-extra-remark').value = found.extra_remark || '';
    try { customItems = JSON.parse(found.items_json); } catch (err) { customItems = []; }
    renderItemsTableAndPreview();
  });

  document.getElementById('cb-btn-new').addEventListener('click', () => renderCustomBillsTab(area));

  document.getElementById('cb-btn-del-history').addEventListener('click', async () => {
    const id = Number(document.getElementById('cb-edit-id').value);
    if (!id || !(await wnConfirm('ต้องการลบประวัติบิลแยกใบนี้ใช่หรือไม่?'))) return;
    await window.wnApi.deleteCustomBill(id);
    renderCustomBillsTab(area);
  });

  async function handleSaveCustomBill(shouldPrint) {
    const custName = document.getElementById('cb-cust-name').value.trim();
    if (!custName) return alert('กรุณากรอกชื่อลูกค้า / บริษัท');
    const netTotal = calcNetTotal();
    const editId = document.getElementById('cb-edit-id').value ? Number(document.getElementById('cb-edit-id').value) : null;

    const docPayload = {
      id: editId,
      doc_number: document.getElementById('cb-doc-number').value.trim(),
      doc_title: document.getElementById('cb-doc-title').value,
      doc_date: document.getElementById('cb-doc-date').value,
      customer_name: custName,
      customer_tax_id: document.getElementById('cb-cust-taxid').value.trim(),
      customer_address: document.getElementById('cb-cust-address').value.trim(),
      check_in_date: document.getElementById('cb-checkin').value,
      check_out_date: document.getElementById('cb-checkout').value,
      nights: Number(document.getElementById('cb-nights').value || 1),
      items_json: JSON.stringify(customItems),
      discount_amount: Number(document.getElementById('cb-discount').value || 0),
      grand_total: netTotal,
      extra_remark: document.getElementById('cb-extra-remark').value.trim(),
      staff_name: currentUser ? currentUser.full_name : 'เจ้าหน้าที่'
    };

    const res = await window.wnApi.saveCustomBill(docPayload);
    if (!res.success) return;

    if (shouldPrint) {
      printCustomStandaloneBill({ ...docPayload, doc_number: res.doc_number }, customItems, systemInfo.settings);
    } else {
      alert(`บันทึกบิลแยกเลขที่ ${res.doc_number} เรียบร้อยแล้ว (ไม่กระทบยอดบัญชีหลัก)`);
    }
    renderCustomBillsTab(area);
  }

  document.getElementById('cb-btn-save-only').addEventListener('click', () => handleSaveCustomBill(false));
  document.getElementById('cb-btn-save-print').addEventListener('click', () => handleSaveCustomBill(true));

  renderItemsTableAndPreview();
}

function printCustomStandaloneBill(doc, items, settings) {
  const displayRows = [...items];
  if (displayRows.length < 6) {
    while (displayRows.length < 6) displayRows.push({ isEmpty: true });
  }
  const rowsHtml = displayRows.map((r, i) => r.isEmpty
    ? `<tr><td class="text-center" style="height:22px;">&nbsp;</td><td>&nbsp;</td><td class="text-center">&nbsp;</td><td class="text-right">&nbsp;</td><td class="text-right">&nbsp;</td></tr>`
    : `<tr>
        <td class="text-center">${i + 1}</td>
        <td>${r.desc}</td>
        <td class="text-center">${r.qty} ${r.unit || ''}</td>
        <td class="text-right">${Number(r.price || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        <td class="text-right">${(Number(r.qty || 0) * Number(r.price || 0)).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
      </tr>`
  ).join('');

  const netTotal = Number(doc.grand_total || 0);
  const disc = Number(doc.discount_amount || 0);
  const bahtText = typeof numberToThaiText === 'function' ? numberToThaiText(netTotal) : `${netTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท`;
  const billLogoSrc = settings.resort_bill_logo_data || settings.resort_logo_data || '';
  const logoHtml = billLogoSrc ? `<img src="${billLogoSrc}" style="width:68px;height:68px;object-fit:contain;border-radius:8px;flex-shrink:0;" />` : '';

  const bodyHtml = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f766e;padding-bottom:6px;margin-bottom:6px;">
      <div style="display:flex;align-items:center;gap:10px;">
        ${logoHtml}
        <div>
          <div style="font-size:18px;font-weight:700;color:#0f766e;line-height:1.2;">${settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท'}</div>
          <div style="font-size:11.5px;font-weight:700;color:#475569;">${settings.resort_name_en || ''}</div>
          <div style="font-size:11.5px;color:#334155;margin-top:2px;">${settings.resort_address || ''}</div>
          <div style="font-size:11.5px;color:#334155;">โทร: ${settings.resort_phone || '-'}</div>
          <div style="font-size:11.5px;color:#334155;">เลขประจำตัวผู้เสียภาษี: ${settings.resort_tax_id || '-'}</div>
        </div>
      </div>
      <div style="text-align:right;font-size:12px;">
        <div style="font-size:17px;font-weight:800;color:#0f766e;margin-bottom:3px;">${doc.doc_title || 'ใบเสร็จรับเงิน / RECEIPT'}</div>
        <div><b>เลขที่เอกสาร:</b> ${doc.doc_number}</div>
        <div><b>วันที่:</b> ${formatThaiDateBE(doc.doc_date)}</div>
      </div>
    </div>

    <div class="cust-box" style="padding:5px 9px;margin-bottom:6px;font-size:12.5px;">
      <div style="width:100%;line-height:1.35;">
        <div><b>ชื่อลูกค้า :</b> ${doc.customer_name}</div>
        <div><b>ที่อยู่ :</b> ${doc.customer_address || '-'}</div>
        <div><b>เลขประจำตัวผู้เสียภาษี :</b> ${doc.customer_tax_id || '-'}</div>
      </div>
    </div>

    <table class="bill-table" style="font-size:12.5px;margin-bottom:5px;">
      <thead>
        <tr>
          <th class="text-center" style="width:42px;">ลำดับ</th>
          <th>รายการห้องพักและบริการเสริม</th>
          <th class="text-center" style="width:72px;">จำนวน</th>
          <th class="text-right" style="width:90px;">ราคา/หน่วย</th>
          <th class="text-right" style="width:105px;">จำนวนเงิน</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        ${disc > 0 ? `<tr><td colspan="4" class="text-right" style="font-weight:700;color:#dc2626;">ส่วนลด (Discount)</td><td class="text-right" style="font-weight:700;color:#dc2626;">-${disc.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>` : ''}
        <tr>
          <td colspan="3" class="text-center" style="background:#f8fafc;font-weight:700;color:#334155;">(${bahtText})</td>
          <td class="text-right" style="background:#f8fafc;font-weight:700;color:#0f766e;">รวมเงินสุทธิ</td>
          <td class="text-right" style="background:#f8fafc;font-weight:800;color:#0f766e;font-size:13.5px;">${netTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        </tr>
      </tfoot>
    </table>

    <div class="remark-box" style="font-size:11.5px;line-height:1.35;margin-bottom:6px;">
      <div><b>หมายเหตุ:</b> เข้าพักวันที่ ${formatThaiDateBE(doc.check_in_date)} ออกวันที่ ${formatThaiDateBE(doc.check_out_date)} รวมพัก ${doc.nights || 1} คืน</div>
      ${doc.extra_remark ? `<div><b>เพิ่มเติม:</b> ${doc.extra_remark}</div>` : ''}
    </div>

    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:8px;padding:0 6px;">
      <div style="font-size:11.5px;color:#475569;font-style:italic;padding-bottom:4px;">ขอขอบพระคุณที่ใช้บริการ / Thank you for staying with us</div>
      <div class="sign-box" style="min-width:200px;font-size:12.5px;">
        <div class="sign-line" style="margin-top:26px;">(${doc.staff_name || 'เจ้าหน้าที่'})</div>
        <div>ผู้รับเงิน / ผู้ออกเอกสาร</div>
      </div>
    </div>
  `;

  openCleanPrintWindow(bodyHtml, items.length);
}
