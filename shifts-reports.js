// ================= โมดูลจัดการรอบปฏิบัติงาน (เช้า / บ่าย-ดึก) เอกสาร ร.ร.3-ร.ร.4 และรายงานการเงิน =================

// คำนวณวันทำการโรงแรมแบบลบ 6 ชั่วโมง (ตัดรอบวันใหม่เวลา 06:00 น. ตามมาตรฐานสากลโรงแรม)
function getHotelBusinessDateIso(dateObj = new Date()) {
  const shifted = new Date(dateObj.getTime() - 6 * 60 * 60 * 1000);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}-${String(shifted.getDate()).padStart(2, '0')}`;
}

// จัดรูปแบบเวลาเป็น 24 ชั่วโมง (00:00 - 23:59) ปราศจาก AM/PM
function formatTime24Only(dateTimeStr) {
  if (!dateTimeStr) return '-';
  const str = String(dateTimeStr).trim();
  const timeMatch = str.match(/(\d{2}:\d{2})/);
  if (timeMatch) return `${timeMatch[1]} น.`;
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    return `${d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false })} น.`;
  }
  return str;
}

// 1. หน้ารายงานสรุปยอดรอบปฏิบัติงาน เช้า - บ่าย/ดึก (เฉพาะ MANAGER และ CEO เท่านั้น)
async function renderShiftHistoryReportTab(area) {
  const role = String((currentUser && currentUser.role) || '').trim().toUpperCase();
  if (!['MANAGER', 'CEO'].includes(role)) {
    area.innerHTML = `<div style="padding:20px;color:#dc2626;font-weight:700;">คุณไม่มีสิทธิ์เข้าถึงหน้ารายงานย้อนหลัง (สำหรับ MANAGER และ CEO เท่านั้น)</div>`;
    return;
  }

  const todayStr = getHotelBusinessDateIso();

  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
      <div>
        <h2>รายงานสรุปยอดรอบปฏิบัติงาน (Shift Report)</h2>
        <div style="font-size:12.5px;color:#64748b;margin-top:2px;">
          รอบเช้า (07:30 - 17:00 น.) | รอบบ่าย-ดึก (17:00 - 07:30 น.) — เงินทอนตั้งต้นมาตรฐานประจำลิ้นชัก 1,000 บาท
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:8px;background:#fff;padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;flex-wrap:wrap;">
        <label style="font-size:12px;font-weight:600;">วันทำการ:</label>
        <input type="date" id="sh-rep-date" value="${todayStr}" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:5px;" />

        <label style="font-size:12px;font-weight:600;">รอบปฏิบัติงาน:</label>
        <select id="sh-rep-code" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:5px;">
          <option value="ALL">ทุกรอบในวันนี้ (รอบเช้า + รอบบ่าย-ดึก)</option>
          <option value="DAY">รอบเช้า (07:30 - 17:00 น.)</option>
          <option value="NIGHT">รอบบ่าย-ดึก (17:00 - 07:30 น.)</option>
        </select>

        <button type="button" id="btn-load-shift-rep" class="btn-primary" style="padding:6px 14px;">ดูสรุปยอดรอบ</button>
        <button type="button" id="btn-print-shift-handover" class="btn-secondary" style="padding:6px 14px;">พิมพ์ใบส่งมอบรอบ (A5)</button>
      </div>
    </div>

    <div id="shift-report-content"></div>
  `;

  let latestReportData = null;

  async function loadShiftReport() {
    const businessDate = document.getElementById('sh-rep-date').value;
    const shiftCode = document.getElementById('sh-rep-code').value;

    const res = await window.wnApi.getShiftReportHistory({
      businessDate,
      shiftCode,
      userRole: currentUser ? currentUser.role : 'CEO',
      userId: currentUser ? currentUser.id : null
    });
    latestReportData = res || {};
    const {
      shifts = [],
      summary = { net_cash: 0, net_transfer: 0, transfer_in: 0, transfer_out: 0, cash_in: 0, cash_out: 0, grand_net: 0 },
      byStaff = [],
      handovers = [],
      transactions = []
    } = latestReportData;

    const defaultFloat = Number((systemInfo && systemInfo.settings && systemInfo.settings.default_opening_cash) || 1000);
    const activeOrLatestShift = shifts.find(s => s.status === 'OPEN') || shifts[shifts.length - 1];
    const totalOpeningCash = shifts.length > 0
      ? Number(activeOrLatestShift.opening_cash || defaultFloat)
      : 0;

    const drawerCashNow = totalOpeningCash + Number(summary.net_cash || 0);
    const cashToClearOwner = Math.max(0, drawerCashNow - defaultFloat);

    const shiftCardsHtml = shifts.length === 0
      ? `<div style="padding:14px;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;color:#92400e;font-size:13px;margin-bottom:16px;">ไม่พบข้อมูลรอบปฏิบัติงานในวันที่เลือก</div>`
      : shifts.map(s => {
          const realShiftNo = s.local_id || s.id;
          const shiftLabel = s.shift_code === 'NIGHT' ? 'รอบบ่าย-ดึก (17:00 - 07:30 น.)' : 'รอบเช้า (07:30 - 17:00 น.)';
          const isOpen = s.status === 'OPEN';
          const opCash = Number(s.opening_cash || defaultFloat);
          const statusBadge = isOpen
            ? '<span style="background:#dcfce7;color:#166534;padding:3px 10px;border-radius:10px;font-size:11.5px;font-weight:700;">กำลังเปิดรอบ</span>'
            : '<span style="background:#e2e8f0;color:#334155;padding:3px 10px;border-radius:10px;font-size:11.5px;font-weight:700;">ปิดรอบแล้ว</span>';
          const closeBtnHtml = isOpen
            ? `<button type="button" class="btn-danger btn-close-this-shift" data-shift-id="${realShiftNo}" data-opening="${opCash}" style="padding:6px 12px;font-size:12px;margin-left:10px;">ปิดรอบ #${realShiftNo} & เคลียร์เงินส่งมอบ</button>`
            : '';

          return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:8px;font-size:13px;flex-wrap:wrap;gap:8px;">
              <div>
                <b>รอบปฏิบัติงานที่ #${realShiftNo}</b> — <span style="color:var(--primary-dark);font-weight:700;">${shiftLabel}</span> | ผู้เปิดรอบ: <b>${s.staff_name || '-'}</b>
                ${s.active_holder_name ? ` | ผู้ถือลิ้นชักปัจจุบัน: <b style="color:#0369a1;">${s.active_holder_name}</b>` : ''}
                <div style="font-size:12px;color:#475569;margin-top:3px;">
                  เปิดรอบ: ${s.opened_at || '-'} ${s.closed_at ? `| ปิดรอบ: ${s.closed_at}` : ''} | <b>เงินทอนตั้งต้น: ${opCash.toLocaleString()} บาท</b>
                </div>
              </div>
              <div style="display:flex;align-items:center;">
                ${statusBadge}
                ${closeBtnHtml}
              </div>
            </div>
          `;
        }).join('');

    const byStaffRowsHtml = byStaff.length === 0
      ? `<tr><td colspan="6" style="padding:14px;text-align:center;color:#64748b;">ยังไม่มีรายการรับ-จ่ายเงินจากลูกค้าในรอบนี้ (ยอดเงินทอนตั้งต้นในลิ้นชักพร้อมใช้งาน ${totalOpeningCash.toLocaleString()} บาท)</td></tr>`
      : byStaff.map(st => `
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:8px;"><b>${st.staff_name}</b></td>
            <td style="padding:8px;text-align:center;">${st.tx_count} รายการ</td>
            <td style="padding:8px;text-align:right;color:#166534;">+${Number(st.cash_in).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿</td>
            <td style="padding:8px;text-align:right;color:#dc2626;">-${Number(st.cash_out).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿</td>
            <td style="padding:8px;text-align:right;color:#1e40af;">+${Number(st.transfer_in).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿</td>
            <td style="padding:8px;text-align:right;font-weight:800;">${Number(st.net_total).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿</td>
          </tr>
        `).join('');

    const handoverHtml = handovers.length === 0 ? '' : `
      <div class="card-box" style="margin-bottom:18px;border-left:5px solid #0284c7;">
        <div class="section-heading">บันทึกการส่งมอบลิ้นชักเงินสดตอนสลับคนทำงานในรอบ</div>
        ${handovers.map(h => `
          <div style="padding:6px 0;border-bottom:1px dashed #cbd5e1;font-size:12.5px;">
            <b>[${h.created_at}]</b> ${h.reason}
          </div>
        `).join('')}
      </div>
    `;

    const txRowsHtml = transactions.length === 0
      ? `<tr><td colspan="8" style="padding:18px;text-align:center;color:#64748b;">ยังไม่มีรายการรับ-จ่ายเงินในช่วงรอบที่เลือก</td></tr>`
      : transactions.map((tx, idx) => {
          const isCash = tx.payment_channel === 'CASH';
          const isOut = tx.direction === 'OUT';
          const formattedAmt = `${isOut ? '-' : '+'}${Number(tx.amount).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿`;
          const cashColor = isOut ? '#dc2626' : '#166534';
          const transferColor = isOut ? '#dc2626' : '#1e40af';

          return `
            <tr style="border-bottom:1px solid #e2e8f0;">
              <td style="padding:8px;text-align:center;">${idx + 1}</td>
              <td style="padding:8px;font-size:12px;white-space:nowrap;">${formatTime24Only(tx.occurred_at)}</td>
              <td style="padding:8px;"><b>${tx.doc_number || '-'}</b></td>
              <td style="padding:8px;text-align:center;"><b>${tx.room_code || '-'}</b></td>
              <td style="padding:8px;">${tx.counterparty_name || '-'} <div style="font-size:11px;color:#64748b;">${tx.note || ''}</div></td>
              <td style="padding:8px;font-size:12px;"><b>${tx.staff_name || '-'}</b></td>
              <td style="padding:8px;text-align:right;font-weight:700;color:${isCash ? cashColor : '#cbd5e1'};">
                ${isCash ? formattedAmt : '-'}
              </td>
              <td style="padding:8px;text-align:right;font-weight:700;color:${!isCash ? transferColor : '#cbd5e1'};">
                ${!isCash ? formattedAmt : '-'}
              </td>
            </tr>
          `;
        }).join('');

    document.getElementById('shift-report-content').innerHTML = `
      <div style="margin-bottom:14px;">${shiftCardsHtml}</div>

      <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:12px;margin-bottom:18px;">
        <div class="card-box" style="border-left:5px solid #16a34a;">
          <div style="font-size:12.5px;color:#64748b;">เงินสดรวมในลิ้นชักตอนนี้</div>
          <div style="font-size:22px;font-weight:800;color:#166534;margin-top:4px;">${drawerCashNow.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
          <div style="font-size:11px;color:#475569;margin-top:4px;">ทอนตั้งต้น ${totalOpeningCash.toLocaleString()}฿ + รับสุทธิ ${Number(summary.net_cash).toLocaleString()}฿</div>
        </div>

        <div class="card-box" style="border-left:5px solid #dc2626;">
          <div style="font-size:12.5px;color:#64748b;">ยอดเงินสดเคลียร์ส่งเจ้าของ</div>
          <div style="font-size:22px;font-weight:800;color:#b91c1c;margin-top:4px;">${cashToClearOwner.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
          <div style="font-size:11px;color:#475569;margin-top:4px;">เหลือเงินทอนไว้ในลิ้นชัก ${defaultFloat.toLocaleString()}฿</div>
        </div>

        <div class="card-box" style="border-left:5px solid #2563eb;">
          <div style="font-size:12.5px;color:#64748b;">ยอดเงินโอนเข้าบัญชีธนาคาร</div>
          <div style="font-size:22px;font-weight:800;color:#1e40af;margin-top:4px;">${Number(summary.net_transfer).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
          <div style="font-size:11px;color:#475569;margin-top:4px;">โอนเข้า +${Number(summary.transfer_in).toLocaleString()}฿ | โอนออก -${Number(summary.transfer_out).toLocaleString()}฿</div>
        </div>

        <div class="card-box" style="border-left:5px solid var(--primary);">
          <div style="font-size:12.5px;color:#64748b;">ยอดขายสุทธิประจำรอบ (${transactions.length} รายการ)</div>
          <div style="font-size:22px;font-weight:800;color:var(--primary-dark);margin-top:4px;">${Number(summary.grand_net).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
          <div style="font-size:11px;color:#475569;margin-top:4px;">ไม่รวมเงินทอนตั้งต้น ${totalOpeningCash.toLocaleString()}฿</div>
        </div>
      </div>

      ${handoverHtml}

      <div class="card-box" style="margin-bottom:18px;">
        <div class="section-heading">สรุปยอดรับ-จ่ายแยกตามผู้ปฏิบัติงานในรอบ (ตรวจสอบรายบุคคล)</div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
              <th style="padding:8px;text-align:left;">ชื่อผู้รับเงิน / พนักงาน</th>
              <th style="padding:8px;text-align:center;">จำนวนรายการ</th>
              <th style="padding:8px;text-align:right;">รับเงินสด</th>
              <th style="padding:8px;text-align:right;">จ่าย/คืนมัดจำสด</th>
              <th style="padding:8px;text-align:right;">รับเงินโอน</th>
              <th style="padding:8px;text-align:right;">รวมยอดสุทธิ</th>
            </tr>
          </thead>
          <tbody>${byStaffRowsHtml}</tbody>
        </table>
      </div>

      <div class="card-box">
        <div class="section-heading">รายละเอียดรายการเงินเข้า-ออกทั้งหมดในรอบ (${formatThaiDateBE(businessDate)})</div>
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead>
              <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
                <th style="padding:8px;text-align:center;width:45px;">ที่</th>
                <th style="padding:8px;text-align:left;width:80px;">เวลา (24 ชม.)</th>
                <th style="padding:8px;text-align:left;width:120px;">เลขที่บิล</th>
                <th style="padding:8px;text-align:center;width:65px;">ห้อง</th>
                <th style="padding:8px;text-align:left;">ลูกค้า / รายละเอียด</th>
                <th style="padding:8px;text-align:left;width:140px;">ผู้ทำรายการ</th>
                <th style="padding:8px;text-align:right;width:115px;color:#166534;">เงินสด</th>
                <th style="padding:8px;text-align:right;width:115px;color:#1e40af;">เงินโอน</th>
              </tr>
            </thead>
            <tbody>${txRowsHtml}</tbody>
            <tfoot>
              <tr style="background:#f1f5f9;font-weight:800;border-top:2px solid #cbd5e1;">
                <td colspan="6" style="padding:9px;text-align:right;color:#0f766e;">รวมยอดสุทธิ (เงินสด / เงินโอน):</td>
                <td style="padding:9px;text-align:right;color:${Number(summary.net_cash) < 0 ? '#dc2626' : '#166534'};">
                  ${Number(summary.net_cash || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿
                </td>
                <td style="padding:9px;text-align:right;color:${Number(summary.net_transfer) < 0 ? '#dc2626' : '#1e40af'};">
                  ${Number(summary.net_transfer || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    `;

    document.querySelectorAll('.btn-close-this-shift').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetShiftId = parseInt(btn.dataset.shiftId, 10);
        const opCash = parseFloat(btn.dataset.opening) || defaultFloat;
        openCloseShiftModal(targetShiftId, {
          openingCash: opCash,
          standardFloat: defaultFloat,
          net_cash: summary.net_cash
        }, loadShiftReport);
      });
    });
  }

  document.getElementById('btn-load-shift-rep').addEventListener('click', loadShiftReport);
  document.getElementById('btn-print-shift-handover').addEventListener('click', () => {
    if (!latestReportData) return;
    printShiftHandoverA5(latestReportData, document.getElementById('sh-rep-date').value, document.getElementById('sh-rep-code').value, systemInfo.settings);
  });

  await loadShiftReport();
}

// 2. หน้าสรุปยอดส่งรอบปัจจุบัน & ปุ่มปิดรอบ (เฉพาะ STAFF, MANAGER และ CEO)
async function renderStaffShiftTab(area) {
  const role = String((currentUser && currentUser.role) || '').trim().toUpperCase();
  if (!['STAFF', 'MANAGER', 'CEO'].includes(role)) {
    area.innerHTML = `<div style="padding:20px;color:#dc2626;font-weight:700;">คุณไม่มีสิทธิ์เข้าถึงหน้าสรุปยอดส่งรอบปัจจุบัน (สำหรับ STAFF, MANAGER และ CEO เท่านั้น)</div>`;
    return;
  }

  const targetShiftId = currentShift ? (currentShift.local_id || currentShift.id) : 0;
  const data = await window.wnApi.getCurrentShiftSummary(targetShiftId);
  const { shift, totals = {}, ledgerTotals, bills = [] } = data || {};
  if (!shift) {
    area.innerHTML = `<div class="card-box" style="color:#b45309;font-weight:700;">⚠️ ยังไม่พบข้อมูลรอบปฏิบัติงานที่เปิดอยู่ในขณะนี้ (กรุณาเปิดรอบปฏิบัติงานที่เครื่องแม่ก่อนครับ)</div>`;
    return;
  }
  const realShiftNo = shift.local_id || shift.id;
  const defaultFloat = Number((systemInfo && systemInfo.settings && systemInfo.settings.default_opening_cash) || 1000);
  const openingCash = shift ? Number(shift.opening_cash || defaultFloat) : defaultFloat;

  const cashIn = ledgerTotals ? Number(ledgerTotals.ledger_cash_in || 0) : Number(totals.total_cash || 0);
  const cashOut = ledgerTotals ? Number(ledgerTotals.ledger_cash_out || 0) : 0;
  const netCashFlow = cashIn - cashOut;
  const drawerCashNow = openingCash + netCashFlow;
  const cashToClearOwner = Math.max(0, drawerCashNow - defaultFloat);

  const transferIn = ledgerTotals ? Number(ledgerTotals.ledger_transfer_in || 0) : Number(totals.total_transfer || 0);
  const transferOut = ledgerTotals ? Number(ledgerTotals.ledger_transfer_out || 0) : 0;
  const netTransfer = transferIn - transferOut;

  let billRows = bills.map(b => `
    <tr style="border-bottom:1px solid #e2e8f0;">
      <td style="padding:8px;"><b>${b.doc_number || '-'}</b></td>
      <td style="padding:8px;">ห้อง ${b.room_code}</td>
      <td style="padding:8px;">${b.customer_name}</td>
      <td style="padding:8px;">${b.payment_method === 'CASH' ? 'เงินสด' : (b.payment_method === 'TRANSFER' ? 'โอนเงิน' : 'ค้างชำระ')}</td>
      <td style="padding:8px;text-align:right;"><b>${Number(b.paid_amount).toLocaleString()}฿</b></td>
    </tr>
  `).join('');
  if (bills.length === 0) {
    billRows = `<tr><td colspan="5" style="padding:16px;text-align:center;color:#64748b;">ยังไม่มีรายการรับเงินจากลูกค้าในรอบปฏิบัติงานนี้ (เงินทอนตั้งต้นในลิ้นชัก ${openingCash.toLocaleString()} บาท)</td></tr>`;
  }

  const shiftLabel = shift && shift.shift_code === 'NIGHT' ? 'รอบบ่าย-ดึก (17:00 - 07:30 น.)' : 'รอบเช้า (07:30 - 17:00 น.)';

  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
      <div>
        <h2>สรุปยอดส่งรอบปัจจุบัน — รอบปฏิบัติงานที่ #${realShiftNo} (${shiftLabel})</h2>
        <div style="font-size:12.5px;color:#64748b;margin-top:2px;">
          ผู้เปิดรอบ: <b>${shift.staff_name}</b> | ผู้ถือลิ้นชักปัจจุบัน: <b style="color:#0369a1;">${shift.active_holder_name || shift.staff_name}</b> (แสดงยอดรวมทั้งรอบเพื่อตรวจนับร่วมกัน)
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        <button type="button" id="btn-print-staff-shift" class="btn-secondary">พิมพ์ใบสรุปยอดส่งมอบ (A5)</button>
        <button type="button" id="btn-close-shift-now" class="btn-danger">ปิดรอบปฏิบัติงาน & เคลียร์เงินส่งมอบ</button>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:12px;margin-bottom:18px;">
      <div class="card-box" style="border-left:5px solid #16a34a;">
        <div style="font-size:12.5px;color:#64748b;">เงินสดรวมในลิ้นชักตอนนี้</div>
        <div style="font-size:22px;font-weight:800;color:#166534;margin-top:4px;">${drawerCashNow.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
        <div style="font-size:11px;color:#475569;margin-top:4px;">ทอนตั้งต้น ${openingCash.toLocaleString()}฿ + รับสุทธิ ${netCashFlow.toLocaleString()}฿</div>
      </div>

      <div class="card-box" style="border-left:5px solid #dc2626;">
        <div style="font-size:12.5px;color:#64748b;">ยอดเงินสดเคลียร์ส่งเจ้าของ</div>
        <div style="font-size:22px;font-weight:800;color:#b91c1c;margin-top:4px;">${cashToClearOwner.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
        <div style="font-size:11px;color:#475569;margin-top:4px;">เหลือเงินทอนติดลิ้นชักไว้ ${defaultFloat.toLocaleString()}฿</div>
      </div>

      <div class="card-box" style="border-left:5px solid #2563eb;">
        <div style="font-size:12.5px;color:#64748b;">ยอดเงินโอนเข้าบัญชีธนาคาร</div>
        <div style="font-size:22px;font-weight:800;color:#1e40af;margin-top:4px;">${netTransfer.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
        <div style="font-size:11px;color:#475569;margin-top:4px;">โอนเข้า +${transferIn.toLocaleString()}฿ | โอนออก -${transferOut.toLocaleString()}฿</div>
      </div>

      <div class="card-box" style="border-left:5px solid var(--primary);">
        <div style="font-size:12.5px;color:#64748b;">ยอดขายสุทธิในรอบนี้ (${totals.total_bills || bills.length} บิล)</div>
        <div style="font-size:22px;font-weight:800;color:var(--primary-dark);margin-top:4px;">${(netCashFlow + netTransfer).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
        <div style="font-size:11px;color:#475569;margin-top:4px;">ไม่รวมเงินทอนตั้งต้น ${openingCash.toLocaleString()}฿</div>
      </div>
    </div>

    <div class="card-box">
      <div class="section-heading">รายการบิลทั้งหมดในรอบปฏิบัติงานปัจจุบัน</div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead><tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;"><th style="padding:8px;text-align:left;">เลขที่บิล</th><th style="padding:8px;text-align:left;">ห้องพัก</th><th style="padding:8px;text-align:left;">ชื่อลูกค้า</th><th style="padding:8px;text-align:left;">ช่องทางชำระ</th><th style="padding:8px;text-align:right;">ยอดชำระ</th></tr></thead>
        <tbody>${billRows}</tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-print-staff-shift').addEventListener('click', async () => {
    const bDate = shift.business_date || getHotelBusinessDateIso();
    const repData = await window.wnApi.getShiftReportHistory({ businessDate: bDate, shiftCode: shift.shift_code });
    printShiftHandoverA5(repData, bDate, shift.shift_code, systemInfo.settings);
  });

  document.getElementById('btn-close-shift-now').addEventListener('click', () => {
    openCloseShiftModal(realShiftNo, {
      openingCash,
      standardFloat: defaultFloat,
      net_cash: netCashFlow
    }, () => renderTabContent('tab-shift'));
  });
}

function openCloseShiftModal(shiftId, summaryData, onClosedCallback) {
  const floatAmt = Number(summaryData.standardFloat || 1000);
  const openingAmt = Number(summaryData.openingCash ?? floatAmt);
  const netCashFlow = Number(summaryData.net_cash || 0);
  const expectedInDrawer = openingAmt + netCashFlow;
  const cashToClear = Math.max(0, expectedInDrawer - floatAmt);

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-box" style="max-width:460px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px;">
        <h3 style="color:#dc2626;">ปิดรอบปฏิบัติงาน #${shiftId} & เคลียร์เงินส่งมอบ</h3>
        <button type="button" id="cls-sh-x" style="border:none;background:none;font-size:20px;cursor:pointer;">&times;</button>
      </div>

      <div style="background:#f8fafc;padding:12px;border-radius:8px;font-size:13px;margin-bottom:12px;border:1px solid #cbd5e1;line-height:1.8;">
        <div style="display:flex;justify-content:space-between;"><span>เงินทอนตั้งต้นประจำรอบ:</span><b>${openingAmt.toLocaleString()} บาท</b></div>
        <div style="display:flex;justify-content:space-between;"><span>ยอดรับ-จ่ายเงินสดสุทธิในรอบ:</span><b style="color:#166534;">${netCashFlow >= 0 ? '+' : ''}${netCashFlow.toLocaleString()} บาท</b></div>
        <hr style="margin:6px 0;border-color:#cbd5e1;" />
        <div style="display:flex;justify-content:space-between;font-size:14.5px;"><span>เงินสดรวมทั้งหมดในลิ้นชัก:</span><b>${expectedInDrawer.toLocaleString()} บาท</b></div>
        <div style="display:flex;justify-content:space-between;color:#0369a1;"><span>หัก เงินทอนเก็บไว้ในลิ้นชักรอบถัดไป:</span><b>-${floatAmt.toLocaleString()} บาท</b></div>
        <div style="display:flex;justify-content:space-between;font-size:16px;color:#b91c1c;background:#fee2e2;padding:6px 8px;border-radius:6px;margin-top:6px;">
          <b>ยอดเงินสดที่ต้องเคลียร์ส่งเจ้าของ:</b><b>${cashToClear.toLocaleString()} บาท</b>
        </div>
      </div>

      <div class="field-box">
        <label>กรอกยอดเงินสดรวมที่นับได้จริงในลิ้นชัก (รวมเงินทอน ${floatAmt.toLocaleString()}฿):</label>
        <input type="number" id="cls-sh-actual" value="${expectedInDrawer}" style="font-size:17px;font-weight:800;text-align:right;color:#0f766e;" />
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" id="cls-sh-cancel" class="btn-secondary">ยกเลิก</button>
        <button type="button" id="cls-sh-confirm" class="btn-danger">ยืนยันปิดรอบ & เคลียร์ยอด</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const closePopup = () => backdrop.remove();
  backdrop.querySelector('#cls-sh-x').addEventListener('click', closePopup);
  backdrop.querySelector('#cls-sh-cancel').addEventListener('click', closePopup);
  backdrop.querySelector('#cls-sh-confirm').addEventListener('click', async () => {
    const actual = parseFloat(backdrop.querySelector('#cls-sh-actual').value) || 0;
    const clearOut = Math.max(0, actual - floatAmt);
    const res = await window.wnApi.closeShift({ shiftId, closingCashActual: actual });
    closePopup();
    if (res.success) {
      alert(
        `ปิดรอบปฏิบัติงาน #${shiftId} เรียบร้อยแล้ว!\n` +
        `• เงินสดนับได้จริงในลิ้นชัก: ${actual.toLocaleString()} บาท\n` +
        `• เหลือเงินทอนไว้ในลิ้นชัก: ${floatAmt.toLocaleString()} บาท\n` +
        `• ยอดเงินสดเคลียร์ส่งเจ้าของ: ${clearOut.toLocaleString()} บาท\n` +
        `• ส่วนต่างจากระบบ: ${res.diff.toLocaleString()} บาท`
      );
      if (onClosedCallback) onClosedCallback();
    } else if (res.message) {
      alert(res.message);
    }
  });
}
// ฟังก์ชันย่อชื่อผู้ลงรายการ (ตัดนามสกุลออก เอาเฉพาะชื่อต้นสูงสุด 6 ตัวอักษร + ***)
function formatShortStaffName(fullName) {
  if (!fullName) return '-';
  const firstName = String(fullName).trim().split(/\s+/)[0];
  const chars = Array.from(firstName);
  if (chars.length > 6) {
    return chars.slice(0, 6).join('') + '***';
  }
  return firstName;
}

function printShiftHandoverA5(reportData, businessDate, shiftCode, settings) {
  const { shifts = [], summary = {}, byStaff = [], transactions = [] } = reportData || {};
  const shiftTitle = shiftCode === 'DAY' ? 'รอบเช้า (07:30 - 17:00 น.)' : (shiftCode === 'NIGHT' ? 'รอบบ่าย-ดึก (17:00 - 07:30 น.)' : 'รวมทุกรอบประจำวันทำการ');
  const rawNames = byStaff.length > 0 ? byStaff.map(s => s.staff_name) : shifts.map(s => s.staff_name);
  const staffNames = [...new Set(rawNames.filter(Boolean))].join(', ') || currentUser.full_name;

  const defaultFloat = Number((settings && settings.default_opening_cash) || 1000);
  const activeOrLatestShift = shifts.find(s => s.status === 'OPEN') || shifts[shifts.length - 1];
  const handoverStaffName = (activeOrLatestShift && (activeOrLatestShift.active_holder_name || activeOrLatestShift.staff_name)) || currentUser.full_name;

  const totalOpening = shifts.length > 0 ? Number(activeOrLatestShift.opening_cash || defaultFloat) : 0;
  const drawerTotal = totalOpening + Number(summary.net_cash || 0);
  const clearToOwner = Math.max(0, drawerTotal - defaultFloat);

  const txRowsHtml = transactions.length > 0
    ? transactions.map((t, idx) => {
        const isCash = t.payment_channel === 'CASH';
        const isOut = t.direction === 'OUT';
        const amt = Number(t.amount || 0);
        const formattedAmt = `${isOut ? '-' : ''}${amt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}`;
        const colorStyle = isOut ? 'color:#dc2626;' : 'color:#111827;';

        // จัดข้อความช่อง "รายการ" (ห้อง + รายละเอียดรายการเงิน ไม่แสดงชื่อลูกค้า)
        const roomLabel = (t.room_code && t.room_code !== '-') ? `<b>${t.room_code}</b> ` : '';
        let itemDesc = (t.note || '').trim();
        if (!itemDesc) {
          const catMap = {
            ROOM_PAYMENT: 'ค่าบริการห้องพัก',
            SHORT_TIME: 'พักชั่วคราว',
            DEPOSIT: 'มัดจำจองห้องพัก',
            KEY_DEPOSIT_IN: 'รับมัดจำกุญแจ',
            KEY_DEPOSIT_OUT: 'คืนมัดจำกุญแจ',
            KEY_DEPOSIT_REFUND: 'คืนมัดจำกุญแจ',
            EXTRA_FEE: 'ค่าบริการเสริม / ต่อเวลา',
            EXTEND_TIME: 'ต่อเวลาพักชั่วคราว',
            EXPENSE: 'รายจ่ายย่อย'
          };
          itemDesc = catMap[t.category] || 'รายการเงิน';
        }
        // แปลงคำอังกฤษในวงเล็บให้กระชับอ่านง่าย
        itemDesc = itemDesc
          .replace(/\(SHORT_TIME\)/gi, 'พักชั่วคราว')
          .replace(/\(OVERNIGHT\)/gi, 'ค้างคืน')
          .replace(/รับชำระค่าห้อง\s*พักชั่วคราว/g, 'พักชั่วคราว')
          .replace(/รับชำระค่าห้อง\s*ค้างคืน/g, 'ค่าบริการห้องพัก');

        return `
          <tr>
            <td class="text-center">${idx + 1}</td>
            <td style="white-space:nowrap;">${formatTime24Only(t.occurred_at)}</td>
            <td style="white-space:nowrap;">${formatShortStaffName(t.staff_name)}</td>
            <td>${roomLabel}${itemDesc}</td>
            <td class="text-right" style="font-weight:600;${!isCash ? colorStyle : 'color:#9ca3af;'}">
              ${!isCash ? formattedAmt : '-'}
            </td>
            <td class="text-right" style="font-weight:600;${isCash ? colorStyle : 'color:#9ca3af;'}">
              ${isCash ? formattedAmt : '-'}
            </td>
          </tr>
        `;
      }).join('')
    : `<tr><td colspan="6" class="text-center" style="color:#6b7280;">ไม่มีรายการรับ-จ่ายในรอบปฏิบัติงานนี้</td></tr>`;

  const bodyHtml = `
    <div style="border-bottom:2px solid #0f766e;padding-bottom:5px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div style="font-size:16px;font-weight:700;color:#0f766e;">ใบสรุปยอดส่งมอบรอบปฏิบัติงาน (SHIFT HANDOVER)</div>
        <div style="font-size:12px;color:#374151;">${settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท'}</div>
      </div>
      <div style="text-align:right;font-size:12px;">
        <div><b>วันทำการ:</b> ${formatThaiDateBE(businessDate)}</div>
        <div><b>รอบปฏิบัติงาน:</b> ${shiftTitle}</div>
      </div>
    </div>

    <div class="cust-box" style="margin-bottom:6px;font-size:12px;">
      <div><b>ผู้ปฏิบัติงานในรอบ:</b> ${staffNames}</div>
      <div><b>จำนวนรายการ:</b> ${transactions.length} รายการ</div>
    </div>

    <table class="bill-table" style="margin-bottom:8px;font-size:11.5px;">
      <thead>
        <tr style="background:#f8fafc;border-bottom:2px solid #cbd5e1;">
          <th style="padding:7px;text-align:center;width:36px;">ที่</th>
          <th style="padding:7px;text-align:left;width:72px;">เวลา</th>
          <th style="padding:7px;text-align:left;width:85px;">ผู้ลงรายการ</th>
          <th style="padding:7px;text-align:left;">รายการ</th>
          <th style="padding:7px;text-align:right;width:95px;color:#1e40af;">เงินโอน</th>
          <th style="padding:7px;text-align:right;width:95px;color:#166534;">เงินสด</th>
        </tr>
      </thead>
      <tbody>${txRowsHtml}</tbody>
      <tfoot>
        <tr style="background:#f1f5f9;font-weight:800;border-top:2px solid #cbd5e1;">
          <td colspan="4" style="padding:8px;text-align:right;color:#0f766e;">รวมยอดสุทธิประจำรายการ (เงินโอน / เงินสด):</td>
          <td style="padding:8px;text-align:right;color:${Number(summary.net_transfer) < 0 ? '#dc2626' : '#1e40af'};">
            ${Number(summary.net_transfer || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿
          </td>
          <td style="padding:8px;text-align:right;color:${Number(summary.net_cash) < 0 ? '#dc2626' : '#166534'};">
            ${Number(summary.net_cash || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿
          </td>
        </tr>
      </tfoot>
    </table>

    <table class="bill-table" style="margin-bottom:8px;font-size:12px;">
      <thead>
        <tr>
          <th>รายการสรุปยอดเงินประจำรอบปฏิบัติงาน</th>
          <th class="text-right" style="width:135px;">จำนวนเงิน (บาท)</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>1. เงินทอนตั้งต้นประจำลิ้นชัก (Opening Float)</td><td class="text-right">${totalOpening.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
        <tr><td>2. ยอดรับเงินสดรวม (Cash In) / หักคืนมัดจำ (-${Number(summary.cash_out || 0).toLocaleString()})</td><td class="text-right">${Number(summary.net_cash || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
        <tr style="background:#f8fafc;font-weight:700;"><td>3. เงินสดรวมทั้งหมดในลิ้นชัก (Total Cash in Drawer)</td><td class="text-right">${drawerTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
        <tr><td>4. หัก เงินทอนเก็บไว้ในลิ้นชักสำหรับรอบถัดไป</td><td class="text-right">-${defaultFloat.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
        <tr style="background:#f0fdf4;font-weight:800;"><td>5. ยอดเงินสดสุทธิที่เคลียร์ส่งมอบเจ้าของ (Cash Drop)</td><td class="text-right" style="color:#166534;font-size:13.5px;">${clearToOwner.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
        <tr><td>6. ยอดเงินโอนสุทธิเข้าบัญชีธนาคาร (Net Transfer)</td><td class="text-right" style="color:#1e40af;font-weight:700;">${Number(summary.net_transfer || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
      </tbody>
    </table>

    <div class="bill-footer" style="margin-top:10px;justify-content:space-around;">
      <div class="sign-box">
        <div class="sign-line">(${handoverStaffName})</div>
        <div>ผู้ส่งมอบรอบ / พนักงานเคาน์เตอร์</div>
      </div>
      <div class="sign-box">
        <div class="sign-line">(...................................................)</div>
        <div>ผู้รับมอบรอบ / เจ้าของรีสอร์ท</div>
      </div>
    </div>
  `;

  openCleanPrintWindow(bodyHtml, transactions.length + 4);
}


// 3. หน้าศูนย์รวมทะเบียนเอกสาร (ใบจอง • บิลในระบบ • บิลนอกระบบ & ทะเบียนผู้พัก ร.ร. 3 / ร.ร. 4)
async function renderDocumentsRr3Tab(area) {
  const todayStr = getHotelBusinessDateIso();
  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
      <div>
        <h2>ศูนย์รวมทะเบียนเอกสาร (ใบจอง • บิลในระบบ • บิลนอกระบบ & ร.ร. 3)</h2>
        <div style="font-size:12.5px;color:#64748b;margin-top:2px;">
          ตรวจสอบประวัติการจอง บิลใบเสร็จในระบบ บิลนอกระบบ ค้นหารายชื่อลูกค้า และสั่งพิมพ์เอกสารย้อนหลังได้ทันที
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;background:#fff;padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;flex-wrap:wrap;">
        <label style="font-size:12px;font-weight:600;">ตั้งแต่วันที่:</label>
        <input type="date" id="doc-start" value="${todayStr}" style="padding:5px;border:1px solid #cbd5e1;border-radius:5px;" />
        <label style="font-size:12px;font-weight:600;">ถึงวันที่:</label>
        <input type="date" id="doc-end" value="${todayStr}" style="padding:5px;border:1px solid #cbd5e1;border-radius:5px;" />
        <button type="button" id="btn-load-docs" class="btn-primary" style="padding:6px 14px;">ค้นหาเอกสาร</button>
        <button type="button" id="btn-print-rr3-all" class="btn-secondary" style="padding:6px 14px;">พิมพ์สมุด ร.ร. 3 / ร.ร. 4 (A4 แนวนอน)</button>
      </div>
    </div>

    <!-- แถบเลือกหมวดหมู่เอกสาร + ช่องค้นหาด่วน -->
    <div class="card-box" style="margin-bottom:12px;padding:12px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;" id="doc-filter-tabs">
          <button type="button" class="btn-primary doc-cat-btn" data-cat="ALL" style="padding:6px 12px;font-size:12.5px;">📋 ทั้งหมด (<span id="cnt-doc-all">0</span>)</button>
          <button type="button" class="btn-secondary doc-cat-btn" data-cat="BOOKING" style="padding:6px 12px;font-size:12.5px;">📅 ใบจอง WB- (<span id="cnt-doc-booking">0</span>)</button>
          <button type="button" class="btn-secondary doc-cat-btn" data-cat="RECEIPT" style="padding:6px 12px;font-size:12.5px;">🧾 ใบเสร็จในระบบ WN- (<span id="cnt-doc-receipt">0</span>)</button>
          <button type="button" class="btn-secondary doc-cat-btn" data-cat="CUSTOM" style="padding:6px 12px;font-size:12.5px;">📂 บิลนอกระบบ/บิลแยก (<span id="cnt-doc-custom">0</span>)</button>
        </div>
        <div style="flex:1;min-width:240px;max-width:340px;">
          <input type="text" id="doc-quick-search" placeholder="🔍 ค้นหาชื่อลูกค้า, เบอร์โทร, เลขบิล, เลขห้อง..." style="width:100%;padding:7px 10px;border:1.5px solid #0f766e;border-radius:6px;font-size:12.5px;" />
        </div>
      </div>
    </div>

    <div class="card-box">
      <div style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
              <th style="padding:8px;text-align:center;width:42px;">ที่</th>
              <th style="padding:8px;text-align:left;width:115px;">ประเภท / สถานะ</th>
              <th style="padding:8px;text-align:left;width:130px;">เลขที่เอกสาร</th>
              <th style="padding:8px;text-align:center;width:65px;">ห้อง</th>
              <th style="padding:8px;text-align:left;">ชื่อ-นามสกุลลูกค้า / เบอร์โทร</th>
              <th style="padding:8px;text-align:center;width:105px;">วันเข้าพัก / ออก</th>
              <th style="padding:8px;text-align:right;width:100px;">ยอดรวม (฿)</th>
              <th style="padding:8px;text-align:center;width:185px;">จัดการ / พิมพ์</th>
            </tr>
          </thead>
          <tbody id="doc-rr3-tbody"></tbody>
        </table>
      </div>
    </div>
  `;

  let selectedCategory = 'ALL';
  let mergedRecords = [];

  function renderFilteredTable() {
    const kw = (document.getElementById('doc-quick-search').value || '').trim().toLowerCase();
    const tbody = document.getElementById('doc-rr3-tbody');

    const filtered = mergedRecords.filter(item => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (!kw) return true;
      const hay = `${item.doc_number} ${item.customer_name} ${item.customer_phone} ${item.room_code}`.toLowerCase();
      return hay.includes(kw);
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="padding:20px;text-align:center;color:#64748b;">ไม่พบรายการเอกสารที่ตรงกับเงื่อนไข</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((item, idx) => {
      let badgeHtml = '';
      if (item.category === 'CUSTOM') {
        badgeHtml = `<span style="background:#ffedd5;color:#9a3412;padding:2px 7px;border-radius:10px;font-size:11px;font-weight:700;">นอกระบบ</span>`;
      } else if (item.status === 'CANCELLED') {
        badgeHtml = `<span style="background:#fee2e2;color:#991b1b;padding:2px 7px;border-radius:10px;font-size:11px;font-weight:700;">ยกเลิกแล้ว</span>`;
      } else if (item.category === 'BOOKING') {
        badgeHtml = `<span style="background:#fef3c7;color:#92400e;padding:2px 7px;border-radius:10px;font-size:11px;font-weight:700;">ใบจองรอพัก</span>`;
      } else {
        badgeHtml = `<span style="background:#dcfce7;color:#166534;padding:2px 7px;border-radius:10px;font-size:11px;font-weight:700;">ในระบบ</span>`;
      }

      const actionBtns = item.category === 'CUSTOM'
        ? `<button type="button" class="btn-primary btn-reprint-custom" data-idx="${idx}" style="padding:4px 10px;font-size:11.5px;">พิมพ์บิลแยก A5</button>`
        : `
          <button type="button" class="btn-primary btn-reprint-bill" data-id="${item.id}" style="padding:4px 9px;font-size:11.5px;">พิมพ์บิล A5</button>
          <button type="button" class="btn-secondary btn-reprint-rr3" data-id="${item.id}" style="padding:4px 9px;font-size:11.5px;">ใบ ร.ร. 3</button>
        `;

      return `
        <tr style="border-bottom:1px solid #e2e8f0;${item.status === 'CANCELLED' ? 'opacity:0.6;background:#fafafa;' : ''}">
          <td style="padding:8px;text-align:center;">${idx + 1}</td>
          <td style="padding:8px;">${badgeHtml}</td>
          <td style="padding:8px;"><b>${item.doc_number || '(ยังไม่ล็อกเลข)'}</b></td>
          <td style="padding:8px;text-align:center;"><b>${item.room_code || '-'}</b></td>
          <td style="padding:8px;">
            <b>${item.customer_name || '-'}</b>
            <div style="font-size:11px;color:#64748b;">โทร: ${item.customer_phone || '-'} ${item.staff_name ? `• ผู้ทำรายการ: ${item.staff_name}` : ''}</div>
          </td>
          <td style="padding:8px;text-align:center;font-size:12px;">
            ${formatThaiDateBE(item.check_in_date)}<br/>
            <span style="color:#64748b;">ถึง ${formatThaiDateBE(item.check_out_date)}</span>
          </td>
          <td style="padding:8px;text-align:right;font-weight:700;">${Number(item.grand_total || 0).toLocaleString()}฿</td>
          <td style="padding:8px;text-align:center;white-space:nowrap;">${actionBtns}</td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.btn-reprint-bill').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const res = await window.wnApi.lockAndPrintBill(id);
        if (res && res.success && (res.bills || res.bill)) {
          printBillA5Landscape(res.bills || res.bill, systemInfo.settings);
          loadDocList();
        }
      });
    });

    tbody.querySelectorAll('.btn-reprint-rr3').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const res = await window.wnApi.lockAndPrintBill(id);
        if (res && res.success && res.bill) {
          printRegistrationRr3Single(res.bill, systemInfo.settings);
          loadDocList();
        }
      });
    });

    tbody.querySelectorAll('.btn-reprint-custom').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = filtered[Number(btn.dataset.idx)];
        if (!item || !item.rawCustom) return;
        let parsedItems = [];
        try { parsedItems = JSON.parse(item.rawCustom.items_json || '[]'); } catch (e) {}
        if (typeof printCustomStandaloneBill === 'function') {
          printCustomStandaloneBill(item.rawCustom, parsedItems, systemInfo.settings);
        }
      });
    });
  }

  async function loadDocList() {
    const startDate = document.getElementById('doc-start').value;
    const endDate = document.getElementById('doc-end').value;

    let inSystem = [];
    let customDocs = [];
    if (window.wnApi.getAllDocuments) {
      const res = await window.wnApi.getAllDocuments({ startDate, endDate });
      inSystem = res.inSystem || [];
      customDocs = res.customDocs || [];
    } else {
      inSystem = await window.wnApi.getRr3List({ startDate, endDate });
      if (window.wnApi.getCustomBills) customDocs = await window.wnApi.getCustomBills();
    }

    const mappedInSystem = inSystem.map(b => ({
      id: b.id,
      category: (b.doc_type === 'BOOKING' || (b.doc_number || '').startsWith('WB-')) ? 'BOOKING' : 'RECEIPT',
      status: b.status || 'ACTIVE',
      doc_number: b.doc_number || '',
      room_code: b.room_code || '-',
      customer_name: b.customer_name || '',
      customer_phone: b.customer_phone || '',
      check_in_date: b.check_in_date || '',
      check_out_date: b.check_out_date || '',
      grand_total: Number(b.grand_total || 0),
      staff_name: b.staff_name || ''
    }));

    const mappedCustom = customDocs.map(c => ({
      id: c.id,
      category: 'CUSTOM',
      status: 'ACTIVE',
      doc_number: c.doc_number || '',
      room_code: 'บิลแยก',
      customer_name: c.customer_name || '',
      customer_phone: c.customer_phone || '',
      check_in_date: c.check_in_date || c.doc_date || '',
      check_out_date: c.check_out_date || c.doc_date || '',
      grand_total: Number(c.grand_total || 0),
      staff_name: c.staff_name || '',
      rawCustom: c
    }));

    mergedRecords = [...mappedInSystem, ...mappedCustom];

    document.getElementById('cnt-doc-all').textContent = mergedRecords.length;
    document.getElementById('cnt-doc-booking').textContent = mappedInSystem.filter(x => x.category === 'BOOKING').length;
    document.getElementById('cnt-doc-receipt').textContent = mappedInSystem.filter(x => x.category === 'RECEIPT').length;
    document.getElementById('cnt-doc-custom').textContent = mappedCustom.length;

    renderFilteredTable();
  }

  area.querySelectorAll('.doc-cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedCategory = btn.dataset.cat;
      area.querySelectorAll('.doc-cat-btn').forEach(b => {
        b.className = (b.dataset.cat === selectedCategory) ? 'btn-primary doc-cat-btn' : 'btn-secondary doc-cat-btn';
      });
      renderFilteredTable();
    });
  });

  document.getElementById('doc-quick-search').addEventListener('input', renderFilteredTable);
  document.getElementById('btn-load-docs').addEventListener('click', loadDocList);
  document.getElementById('btn-print-rr3-all').addEventListener('click', async () => {
    const startDate = document.getElementById('doc-start').value;
    const endDate = document.getElementById('doc-end').value;
    const rows = await window.wnApi.getRr3List({ startDate, endDate });
    printRr3SummaryTableA4(rows, startDate, endDate, systemInfo.settings);
  });

  await loadDocList();
}
