// ================= โมดูลเสริม: ระบบบัญชีรายรับ-รายจ่าย & งบกำไรขาดทุน (ADDON_ACCOUNTING_PL) =================

async function renderAccountingTab(area) {
  const todayStr = new Date().toISOString().split('T')[0];
  const firstDayOfMonth = todayStr.slice(0, 8) + '01';
  const accounts = await window.wnApi.getAllAccounts();
  const expenseAccounts = accounts.filter(a => a.account_type === 'EXPENSE' || a.account_code === '2102');
  const expOptions = expenseAccounts.map(a => `<option value="${a.account_code}">[${a.account_code}] ${a.account_name_th}</option>`).join('');

  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
      <h2>บัญชีรายรับ-รายจ่าย & งบกำไรขาดทุน (Profit & Loss)</h2>
      <div style="display:flex;align-items:center;gap:8px;background:#fff;padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;">
        <label style="font-size:12px;font-weight:600;">ตั้งแต่:</label>
        <input type="date" id="acc-start" value="${firstDayOfMonth}" style="padding:5px;border:1px solid #cbd5e1;border-radius:5px;" />
        <label style="font-size:12px;font-weight:600;">ถึง:</label>
        <input type="date" id="acc-end" value="${todayStr}" style="padding:5px;border:1px solid #cbd5e1;border-radius:5px;" />
        <button type="button" id="btn-load-pl" class="btn-primary" style="padding:6px 14px;">คำนวณงบการเงิน</button>
      </div>
    </div>

    <div class="card-box" style="margin-bottom:18px;border-left:5px solid #dc2626;">
      <div class="section-heading">+ บันทึกรายจ่ายของรีสอร์ท (ตัดลงสมุดบัญชีและงบกำไรขาดทุนทันที)</div>
      <div class="form-grid-3" style="align-items:end;">
        <div class="field-box"><label>หมวดค่าใช้จ่าย (ผังบัญชี)</label><select id="exp-acc-code">${expOptions}</select></div>
        <div class="field-box"><label>ช่องทางจ่าย</label><select id="exp-channel"><option value="CASH">เงินสดในลิ้นชัก</option><option value="TRANSFER">โอนจ่ายผ่านธนาคาร</option></select></div>
        <div class="field-box"><label>จำนวนเงิน (บาท) *</label><input type="number" id="exp-amount" min="1" placeholder="0.00" /></div>
        <div class="field-box" style="grid-column:span 2;"><label>รายละเอียด / ผู้รับเงิน *</label><input type="text" id="exp-note" placeholder="เช่น จ่ายค่าซักรีดผ้าปูที่นอน, ซื้อน้ำดื่ม, ค่าไฟประจำเดือน" /></div>
        <div class="field-box"><button type="button" id="btn-save-expense" class="btn-danger" style="width:100%;">บันทึกรายจ่าย</button></div>
      </div>
    </div>

    <div id="pl-summary-area"></div>
  `;

  async function loadAccountingData() {
    const startDate = document.getElementById('acc-start').value;
    const endDate = document.getElementById('acc-end').value;
    const pl = await window.wnApi.getProfitLossReport({ startDate, endDate });
    const ledgerRows = await window.wnApi.getLedgerList({ startDate, endDate });

    const plBreakdownHtml = pl.breakdown.map(b => `
      <tr style="border-bottom:1px solid #e2e8f0;">
        <td style="padding:7px;"><b>${b.account_code}</b></td>
        <td style="padding:7px;">${b.account_name_th}</td>
        <td style="padding:7px;">${b.account_type === 'REVENUE' ? '<span style="color:#16a34a;">รายได้</span>' : '<span style="color:#dc2626;">ค่าใช้จ่าย</span>'}</td>
        <td style="padding:7px;text-align:right;font-weight:700;">${Number(b.net_amount).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</td>
      </tr>
    `).join('');

    const ledgerHtml = ledgerRows.map(l => {
      const isVoided = l.ledger_status === 'VOIDED';
      const isIn = l.direction === 'IN';
      return `
        <tr style="border-bottom:1px solid #e2e8f0;opacity:${isVoided ? '0.5' : '1'};">
          <td style="padding:7px;font-size:12px;">${l.occurred_at}</td>
          <td style="padding:7px;"><b>[${l.account_code}]</b> ${l.account_name_th || l.category}</td>
          <td style="padding:7px;">${l.note || '-'} ${l.room_code ? `(ห้อง ${l.room_code})` : ''}</td>
          <td style="padding:7px;">${l.payment_channel}</td>
          <td style="padding:7px;text-align:right;font-weight:700;color:${isIn ? '#16a34a' : '#dc2626'};">${isIn ? '+' : '-'}${Number(l.amount).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
          <td style="padding:7px;text-align:center;">
            ${isVoided ? '<span style="color:#dc2626;font-size:11px;">ยกเลิกแล้ว</span>' : `<button class="btn-secondary" style="padding:2px 8px;font-size:11px;" onclick="window.voidLedgerAction('${l.tx_id}')">Void</button>`}
          </td>
        </tr>
      `;
    }).join('');

    document.getElementById('pl-summary-area').innerHTML = `
      <div class="form-grid-3" style="margin-bottom:18px;">
        <div class="card-box" style="border-left:5px solid #16a34a;"><div style="font-size:13px;color:#64748b;">รายได้รวม (Total Revenue)</div><div style="font-size:24px;font-weight:800;color:#166534;margin-top:4px;">${pl.total_revenue.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div></div>
        <div class="card-box" style="border-left:5px solid #dc2626;"><div style="font-size:13px;color:#64748b;">ค่าใช้จ่ายรวม (Total Expense)</div><div style="font-size:24px;font-weight:800;color:#991b1b;margin-top:4px;">${pl.total_expense.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div></div>
        <div class="card-box" style="border-left:5px solid var(--primary);"><div style="font-size:13px;color:#64748b;">กำไร / (ขาดทุน) สุทธิ (Net Profit)</div><div style="font-size:24px;font-weight:800;color:${pl.net_profit >= 0 ? '#166534' : '#dc2626'};margin-top:4px;">${pl.net_profit.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div></div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1.3fr;gap:18px;align-items:start;">
        <div class="card-box">
          <div class="section-heading">งบกำไรขาดทุนแยกตามผังบัญชี (P&L Statement)</div>
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead><tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;"><th style="padding:7px;text-align:left;">รหัส</th><th style="padding:7px;text-align:left;">ชื่อบัญชี</th><th style="padding:7px;text-align:left;">หมวด</th><th style="padding:7px;text-align:right;">ยอดสุทธิ</th></tr></thead>
            <tbody>${plBreakdownHtml}</tbody>
          </table>
        </div>
        <div class="card-box">
          <div class="section-heading">สมุดรายวันรับ-จ่าย (Append-Only Ledger)</div>
          <div style="max-height:380px;overflow:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
              <thead><tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;"><th style="padding:7px;text-align:left;">วัน-เวลา</th><th style="padding:7px;text-align:left;">บัญชี</th><th style="padding:7px;text-align:left;">รายละเอียด</th><th style="padding:7px;text-align:left;">ช่องทาง</th><th style="padding:7px;text-align:right;">จำนวนเงิน</th><th style="padding:7px;text-align:center;">จัดการ</th></tr></thead>
              <tbody>${ledgerHtml || '<tr><td colspan="6" style="padding:14px;text-align:center;color:#64748b;">ยังไม่มีรายการบัญชีในช่วงวันที่เลือก</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  window.voidLedgerAction = (txId) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-box" style="max-width:420px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px;">
          <h3 style="color:#dc2626;">ยกเลิกรายการบัญชี (Void)</h3>
          <button type="button" id="void-x" style="border:none;background:none;font-size:20px;cursor:pointer;">&times;</button>
        </div>
        <p style="font-size:12.5px;color:#475569;margin-bottom:10px;">ระบบจะออกรายการหักล้างให้อัตโนมัติเพื่อความโปร่งใส</p>
        <div class="field-box">
          <label>ระบุเหตุผลการยกเลิก *</label>
          <input type="text" id="void-reason-inp" value="บันทึกผิดหมวด / คีย์ซ้ำ" />
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button type="button" id="void-cancel" class="btn-secondary">ยกเลิก</button>
          <button type="button" id="void-confirm" class="btn-danger">ยืนยันยกเลิกรายการ</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const closePopup = () => backdrop.remove();
    backdrop.querySelector('#void-x').addEventListener('click', closePopup);
    backdrop.querySelector('#void-cancel').addEventListener('click', closePopup);
    backdrop.querySelector('#void-confirm').addEventListener('click', async () => {
      const reason = backdrop.querySelector('#void-reason-inp').value.trim() || 'ยกเลิกรายการบัญชี';
      const res = await window.wnApi.voidLedgerEntry({ txId, reason, staffId: currentUser.id, staffName: currentUser.full_name });
      closePopup();
      if (!res.success) alert(res.message); else await loadAccountingData();
    });
  };

  document.getElementById('btn-load-pl').addEventListener('click', loadAccountingData);
  document.getElementById('btn-save-expense').addEventListener('click', async () => {
    const amount = parseFloat(document.getElementById('exp-amount').value) || 0;
    const note = document.getElementById('exp-note').value.trim();
    if (amount <= 0 || !note) return alert('กรุณากรอกจำนวนเงินและรายละเอียดรายจ่ายให้ครบ');
    await window.wnApi.addExpenseLedger({
      business_date: document.getElementById('acc-end').value, shift_id: currentShift ? currentShift.id : null,
      account_code: document.getElementById('exp-acc-code').value, payment_channel: document.getElementById('exp-channel').value,
      amount, note, staff_id: currentUser.id, staff_name: currentUser.full_name
    });
    document.getElementById('exp-amount').value = '';
    document.getElementById('exp-note').value = '';
    await loadAccountingData();
  });

  await loadAccountingData();
}
