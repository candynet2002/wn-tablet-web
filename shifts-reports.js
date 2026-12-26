// ================= โมดูลจัดการกะงาน (เช้า-บ่าย) และรายงานสรุปผล (รองรับเงินทอน 1,000฿ + สลับคน + สรุปแยกบุคคล) =================

function getLocalDateIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 1. หน้ารายงานสรุปยอดกะงาน เช้า - บ่าย/ดึก (เฉพาะ CEO และ SYSADMIN เท่านั้น)
async function renderShiftHistoryReportTab(area) {
  if (currentUser && currentUser.role === 'STAFF') {
    area.innerHTML = `<div style="padding:20px;color:#dc2626;font-weight:700;">คุณไม่มีสิทธิ์เข้าถึงหน้ารายงานย้อนหลัง (สำหรับผู้บริหารเท่านั้น)</div>`;
    return;
  }

  const todayStr = getLocalDateIso();

  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
      <div>
        <h2>รายงานสรุปยอดกะงาน (กะเช้า / กะบ่าย-ดึก)</h2>
        <div style="font-size:12.5px;color:#64748b;margin-top:2px;">
          กะเช้า (07:30-17:00 น.) | กะบ่าย-ดึก (17:00-07:30 น.) — เงินทอนตั้งต้นมาตรฐานประจำลิ้นชัก 1,000 บาท
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:8px;background:#fff;padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;flex-wrap:wrap;">
        <label style="font-size:12px;font-weight:600;">วันที่:</label>
        <input type="date" id="sh-rep-date" value="${todayStr}" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:5px;" />

        <label style="font-size:12px;font-weight:600;">ช่วงกะ:</label>
        <select id="sh-rep-code" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:5px;">
          <option value="ALL">ทุกกะในวันนี้ (เช้า + บ่าย/ดึก)</option>
          <option value="DAY">กะเช้า (07:30 - 17:00 น.)</option>
          <option value="NIGHT">กะบ่าย-ดึก (17:00 - 07:30 น.)</option>
        </select>

        <button type="button" id="btn-load-shift-rep" class="btn-primary" style="padding:6px 14px;">ดูสรุปยอดกะ</button>
        <button type="button" id="btn-print-shift-handover" class="btn-secondary" style="padding:6px 14px;">พิมพ์ใบส่งมอบกะ (A5)</button>
      </div>
    </div>

    <div id="shift-report-content"></div>
  `;

  let latestReportData = null;

  async function loadShiftReport() {
    const businessDate = document.getElementById('sh-rep-date').value;
    const shiftCode = document.getElementById('sh-rep-code').value;

    const res = await window.wnApi.getShiftReportHistory({ businessDate, shiftCode });
    latestReportData = res || {};
    const {
      shifts = [],
      summary = { net_cash: 0, net_transfer: 0, transfer_in: 0, transfer_out: 0, cash_in: 0, cash_out: 0, grand_net: 0 },
      byStaff = [],
      handovers = [],
      transactions = []
    } = latestReportData;

    const defaultFloat = Number((systemInfo && systemInfo.settings && systemInfo.settings.default_opening_cash) || 1000);
    // โค้ดใหม่: ยึดเงินทอนก้อนเดียวของลิ้นชัก (ไม่นำกะที่ปิดแล้วมาบวกซ้ำ)
    const activeOrLatestShift = shifts.find(s => s.status === 'OPEN') || shifts[shifts.length - 1];
    const totalOpeningCash = shifts.length > 0
      ? Number(activeOrLatestShift.opening_cash || defaultFloat)
      : 0;

    const drawerCashNow = totalOpeningCash + Number(summary.net_cash || 0);
    const cashToClearOwner = Math.max(0, drawerCashNow - defaultFloat);

    const shiftCardsHtml = shifts.length === 0
      ? `<div style="padding:14px;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;color:#92400e;font-size:13px;margin-bottom:16px;">ไม่พบข้อมูลกะงานในวันที่เลือก</div>`
      : shifts.map(s => {
          const shiftLabel = s.shift_code === 'NIGHT' ? 'กะบ่าย-ดึก (17:00 - 07:30 น.)' : 'กะเช้า (07:30 - 17:00 น.)';
          const isOpen = s.status === 'OPEN';
          const opCash = Number(s.opening_cash || defaultFloat);
          const statusBadge = isOpen
            ? '<span style="background:#dcfce7;color:#166534;padding:3px 10px;border-radius:10px;font-size:11.5px;font-weight:700;">กำลังเปิดกะ</span>'
            : '<span style="background:#e2e8f0;color:#334155;padding:3px 10px;border-radius:10px;font-size:11.5px;font-weight:700;">ปิดกะแล้ว</span>';
          const closeBtnHtml = isOpen
            ? `<button type="button" class="btn-danger btn-close-this-shift" data-shift-id="${s.id}" data-opening="${opCash}" style="padding:6px 12px;font-size:12px;margin-left:10px;">ปิดกะ #${s.id} & เคลียร์เงินส่งมอบ</button>`
            : '';

          return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:8px;font-size:13px;flex-wrap:wrap;gap:8px;">
              <div>
                <b>กะที่ #${s.id}</b> — <span style="color:var(--primary-dark);font-weight:700;">${shiftLabel}</span> | ผู้เปิดกะ: <b>${s.staff_name}</b>
                ${s.active_holder_name ? ` | ผู้ถือลิ้นชักปัจจุบัน: <b style="color:#0369a1;">${s.active_holder_name}</b>` : ''}
                <div style="font-size:12px;color:#475569;margin-top:3px;">
                  เปิดกะ: ${s.opened_at} ${s.closed_at ? `| ปิดกะ: ${s.closed_at}` : ''} | <b>เงินทอนตั้งต้น: ${opCash.toLocaleString()} บาท</b>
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
      ? `<tr><td colspan="6" style="padding:14px;text-align:center;color:#64748b;">ยังไม่มีรายการรับ-จ่ายเงินจากลูกค้าในกะนี้ (ยอดเงินทอนตั้งต้นในลิ้นชักพร้อมใช้งาน ${totalOpeningCash.toLocaleString()} บาท)</td></tr>`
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
        <div class="section-heading">บันทึกการส่งมอบลิ้นชักเงินสดตอนสลับคนทำงานในกะ</div>
        ${handovers.map(h => `
          <div style="padding:6px 0;border-bottom:1px dashed #cbd5e1;font-size:12.5px;">
            <b>[${h.created_at}]</b> ${h.reason}
          </div>
        `).join('')}
      </div>
    `;

    const txRowsHtml = transactions.length === 0
      ? `<tr><td colspan="8" style="padding:18px;text-align:center;color:#64748b;">ยังไม่มีรายการรับ-จ่ายเงินในช่วงกะที่เลือก</td></tr>`
      : transactions.map((tx, idx) => {
          const isCash = tx.payment_channel === 'CASH';
          const isOut = tx.direction === 'OUT';
          const formattedAmt = `${isOut ? '-' : '+'}${Number(tx.amount).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿`;
          const cashColor = isOut ? '#dc2626' : '#166534';
          const transferColor = isOut ? '#dc2626' : '#1e40af';

          return `
            <tr style="border-bottom:1px solid #e2e8f0;">
              <td style="padding:8px;text-align:center;">${idx + 1}</td>
              <td style="padding:8px;font-size:12px;white-space:nowrap;">${(tx.occurred_at || '').slice(11, 16)} น.</td>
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
          <div style="font-size:12.5px;color:#64748b;">ยอดขายสุทธิประจำกะ (${transactions.length} รายการ)</div>
          <div style="font-size:22px;font-weight:800;color:var(--primary-dark);margin-top:4px;">${Number(summary.grand_net).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
          <div style="font-size:11px;color:#475569;margin-top:4px;">ไม่รวมเงินทอนตั้งต้น ${totalOpeningCash.toLocaleString()}฿</div>
        </div>
      </div>

      ${handoverHtml}

      <div class="card-box" style="margin-bottom:18px;">
        <div class="section-heading">สรุปยอดรับ-จ่ายแยกตามผู้ปฏิบัติงานในกะ (ตรวจสอบรายบุคคล)</div>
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
        <div class="section-heading">รายละเอียดรายการเงินเข้า-ออกทั้งหมดในกะ (${formatThaiDateBE(businessDate)})</div>
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead>
              <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
                <th style="padding:8px;text-align:center;width:45px;">ที่</th>
                <th style="padding:8px;text-align:left;width:75px;">เวลา</th>
                <th style="padding:8px;text-align:left;width:120px;">เลขที่บิล</th>
                <th style="padding:8px;text-align:left;width:70px;">ห้อง</th>
                <th style="padding:8px;text-align:left;">ลูกค้า / รายละเอียด</th>
                <th style="padding:8px;text-align:left;width:140px;">ผู้ทำรายการ</th>
                <th style="padding:8px;text-align:center;width:80px;">ช่องทาง</th>
                <th style="padding:8px;text-align:right;width:110px;">จำนวนเงิน</th>
              </tr>
            </thead>
            <tbody>${txRowsHtml}</tbody>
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

// 2. หน้าสรุปยอดส่งกะปัจจุบัน & ปุ่มปิดกะ (STAFF ONLY — เห็นเฉพาะกะปัจจุบันของตัวเอง+เพื่อนร่วมกะ ห้ามดูย้อนหลัง)
// 2. หน้าสรุปยอดส่งกะปัจจุบัน & ปุ่มปิดกะ (STAFF ONLY — เห็นเฉพาะกะปัจจุบันของตัวเอง+เพื่อนร่วมกะ ห้ามดูย้อนหลัง)
async function renderStaffShiftTab(area) {
  const data = await window.wnApi.getCurrentShiftSummary(currentShift.id);
  const { shift, totals = {}, ledgerTotals, bills = [] } = data || {};
  if (!shift) {
    area.innerHTML = `<div class="card-box" style="color:#b45309;font-weight:700;">⚠️ ยังไม่พบข้อมูลกะทำงานที่เปิดอยู่ในขณะนี้ (กรุณาเปิดกะที่เครื่องแม่ก่อนครับ)</div>`;
    return;
  }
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
    billRows = `<tr><td colspan="5" style="padding:16px;text-align:center;color:#64748b;">ยังไม่มีรายการรับเงินจากลูกค้าในกะทำงานนี้ (เงินทอนตั้งต้นในลิ้นชัก ${openingCash.toLocaleString()} บาท)</td></tr>`;
  }

  const shiftLabel = shift && shift.shift_code === 'NIGHT' ? 'กะบ่าย-ดึก (17:00 - 07:30 น.)' : 'กะเช้า (07:30 - 17:00 น.)';

  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
      <div>
        <h2>สรุปยอดส่งกะปัจจุบัน — กะที่ #${shift.id} (${shiftLabel})</h2>
        <div style="font-size:12.5px;color:#64748b;margin-top:2px;">
          ผู้เปิดกะ: <b>${shift.staff_name}</b> | ผู้ถือลิ้นชักปัจจุบัน: <b style="color:#0369a1;">${shift.active_holder_name || shift.staff_name}</b> (แสดงยอดรวมทั้งกะเพื่อตรวจนับร่วมกัน)
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        <button type="button" id="btn-print-staff-shift" class="btn-secondary">พิมพ์ใบส่งมอบกะ (A5)</button>
        <button type="button" id="btn-close-shift-now" class="btn-danger">ปิดกะทำงาน & เคลียร์เงินส่งมอบ</button>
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
        <div style="font-size:12.5px;color:#64748b;">ยอดขายสุทธิในกะนี้ (${totals.total_bills} บิล)</div>
        <div style="font-size:22px;font-weight:800;color:var(--primary-dark);margin-top:4px;">${(netCashFlow + netTransfer).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
        <div style="font-size:11px;color:#475569;margin-top:4px;">ไม่รวมเงินทอนตั้งต้น ${openingCash.toLocaleString()}฿</div>
      </div>
    </div>

    <div class="card-box">
      <div class="section-heading">รายการบิลทั้งหมดในกะปัจจุบัน (รวมรายการที่รับร่วมกันในกะ)</div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead><tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;"><th style="padding:8px;text-align:left;">เลขที่บิล</th><th style="padding:8px;text-align:left;">ห้องพัก</th><th style="padding:8px;text-align:left;">ชื่อลูกค้า</th><th style="padding:8px;text-align:left;">ช่องทางชำระ</th><th style="padding:8px;text-align:right;">ยอดชำระ</th></tr></thead>
        <tbody>${billRows}</tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-print-staff-shift').addEventListener('click', async () => {
    const bDate = shift.business_date || getLocalDateIso();
    const repData = await window.wnApi.getShiftReportHistory({ businessDate: bDate, shiftCode: shift.shift_code });
    printShiftHandoverA5(repData, bDate, shift.shift_code, systemInfo.settings);
  });

  document.getElementById('btn-close-shift-now').addEventListener('click', () => {
    openCloseShiftModal(currentShift.id, {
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
        <h3 style="color:#dc2626;">ปิดกะทำงาน #${shiftId} & เคลียร์เงินส่งมอบ</h3>
        <button type="button" id="cls-sh-x" style="border:none;background:none;font-size:20px;cursor:pointer;">&times;</button>
      </div>

      <div style="background:#f8fafc;padding:12px;border-radius:8px;font-size:13px;margin-bottom:12px;border:1px solid #cbd5e1;line-height:1.8;">
        <div style="display:flex;justify-content:space-between;"><span>เงินทอนตั้งต้นประจำกะ:</span><b>${openingAmt.toLocaleString()} บาท</b></div>
        <div style="display:flex;justify-content:space-between;"><span>ยอดรับ-จ่ายเงินสดสุทธิในกะ:</span><b style="color:#166534;">${netCashFlow >= 0 ? '+' : ''}${netCashFlow.toLocaleString()} บาท</b></div>
        <hr style="margin:6px 0;border-color:#cbd5e1;" />
        <div style="display:flex;justify-content:space-between;font-size:14.5px;"><span>เงินสดรวมทั้งหมดในลิ้นชัก:</span><b>${expectedInDrawer.toLocaleString()} บาท</b></div>
        <div style="display:flex;justify-content:space-between;color:#0369a1;"><span>หัก เงินทอนเก็บไว้ในลิ้นชักกะถัดไป:</span><b>-${floatAmt.toLocaleString()} บาท</b></div>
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
        <button type="button" id="cls-sh-confirm" class="btn-danger">ยืนยันปิดกะ & เคลียร์ยอด</button>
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
        `ปิดกะ #${shiftId} เรียบร้อยแล้ว!\n` +
        `• เงินสดนับได้จริงในลิ้นชัก: ${actual.toLocaleString()} บาท\n` +
        `• เหลือเงินทอนไว้ในลิ้นชัก: ${floatAmt.toLocaleString()} บาท\n` +
        `• ยอดเงินสดเคลียร์ส่งเจ้าของ: ${clearOut.toLocaleString()} บาท\n` +
        `• ส่วนต่างจากระบบ: ${res.diff.toLocaleString()} บาท`
      );
      if (onClosedCallback) onClosedCallback();
    }
  });
}

function printShiftHandoverA5(reportData, businessDate, shiftCode, settings) {
  const { shifts, summary, byStaff = [], transactions } = reportData;
  const shiftTitle = shiftCode === 'DAY' ? 'กะเช้า (07:30 - 17:00 น.)' : (shiftCode === 'NIGHT' ? 'กะบ่าย-ดึก (17:00 - 07:30 น.)' : 'รวมทุกกะประจำวัน');
  const rawNames = byStaff.length > 0 ? byStaff.map(s => s.staff_name) : shifts.map(s => s.staff_name);
  const staffNames = [...new Set(rawNames.filter(Boolean))].join(', ') || currentUser.full_name;

  const defaultFloat = Number((settings && settings.default_opening_cash) || 1000);
  const activeOrLatestShift = shifts.find(s => s.status === 'OPEN') || shifts[shifts.length - 1];
  // ชื่อพนักงานคนสุดท้ายที่ถือลิ้นชัก / กดส่งมอบเงิน (ชื่อเดียว)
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

        return `
          <tr>
            <td class="text-center">${idx + 1}</td>
            <td>${(t.occurred_at || '').slice(11, 16)} น.</td>
            <td>${t.doc_number || '-'}</td>
            <td class="text-center"><b>${t.room_code || '-'}</b></td>
            <td>${t.counterparty_name || '-'} ${t.note ? `<span style="color:#4b5563;font-size:11px;">(${t.note})</span>` : ''}</td>
            <td>${t.staff_name || '-'}</td>
            <td class="text-right" style="font-weight:600;${isCash ? colorStyle : 'color:#9ca3af;'}">
              ${isCash ? formattedAmt : '-'}
            </td>
            <td class="text-right" style="font-weight:600;${!isCash ? colorStyle : 'color:#9ca3af;'}">
              ${!isCash ? formattedAmt : '-'}
            </td>
          </tr>
        `;
      }).join('')
    : `<tr><td colspan="8" class="text-center" style="color:#6b7280;">ไม่มีรายการรับ-จ่ายในรอบกะนี้</td></tr>`;

  const bodyHtml = `
    <div style="border-bottom:2px solid #0f766e;padding-bottom:5px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div style="font-size:16px;font-weight:700;color:#0f766e;">ใบสรุปยอดส่งมอบกะทำงาน (SHIFT HANDOVER)</div>
        <div style="font-size:12px;color:#374151;">${settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท'}</div>
      </div>
      <div style="text-align:right;font-size:12px;">
        <div><b>วันที่:</b> ${formatThaiDateBE(businessDate)}</div>
        <div><b>รอบกะ:</b> ${shiftTitle}</div>
      </div>
    </div>

    <div class="cust-box" style="margin-bottom:6px;font-size:12px;">
      <div><b>ผู้ปฏิบัติงานในกะ:</b> ${staffNames}</div>
      <div><b>จำนวนรายการ:</b> ${transactions.length} รายการ</div>
    </div>

    <table class="bill-table" style="margin-bottom:8px;font-size:11.5px;">
        <thead>
          <tr style="background:#f8fafc;border-bottom:2px solid #cbd5e1;">
            <th style="padding:10px;text-align:center;width:45px;">ที่</th>
            <th style="padding:10px;text-align:left;width:75px;">เวลา</th>
            <th style="padding:10px;text-align:left;width:120px;">เลขที่บิล</th>
            <th style="padding:10px;text-align:center;width:60px;">ห้อง</th>
            <th style="padding:10px;text-align:left;">ลูกค้า / รายละเอียด</th>
            <th style="padding:10px;text-align:left;width:140px;">ผู้ทำรายการ</th>
            <th style="padding:10px;text-align:right;width:110px;color:#166534;">เงินสด</th>
            <th style="padding:10px;text-align:right;width:110px;color:#1e40af;">เงินโอน</th>
          </tr>
        </thead>
        <tbody>${txRowsHtml}</tbody>
        <tfoot>
          <tr style="background:#f1f5f9;font-weight:800;border-top:2px solid #cbd5e1;">
            <td colspan="6" style="padding:10px;text-align:right;color:#0f766e;">รวมยอดสุทธิประจำรายการ (เงินสด / เงินโอน):</td>
            <td style="padding:10px;text-align:right;color:${Number(summary.net_cash) < 0 ? '#dc2626' : '#166534'};">
              ${Number(summary.net_cash || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿
            </td>
            <td style="padding:10px;text-align:right;color:${Number(summary.net_transfer) < 0 ? '#dc2626' : '#1e40af'};">
              ${Number(summary.net_transfer || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}฿
            </td>
          </tr>
        </tfoot>
    </table>

    <table class="bill-table" style="margin-bottom:8px;font-size:12px;">
      <thead>
        <tr>
          <th>รายการสรุปยอดเงินประจำกะ</th>
          <th class="text-right" style="width:135px;">จำนวนเงิน (บาท)</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>1. เงินทอนตั้งต้นประจำลิ้นชัก (Opening Float)</td><td class="text-right">${totalOpening.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
        <tr><td>2. ยอดรับเงินสดรวม (Cash In) / หักคืนมัดจำ (-${Number(summary.cash_out).toLocaleString()})</td><td class="text-right">${Number(summary.net_cash).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
        <tr style="background:#f8fafc;font-weight:700;"><td>3. เงินสดรวมทั้งหมดในลิ้นชัก (Total Cash in Drawer)</td><td class="text-right">${drawerTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
        <tr><td>4. หัก เงินทอนเก็บไว้ในลิ้นชักสำหรับกะถัดไป</td><td class="text-right">-${defaultFloat.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
        <tr style="background:#f0fdf4;font-weight:800;"><td>5. ยอดเงินสดสุทธิที่เคลียร์ส่งมอบเจ้าของ (Cash Drop)</td><td class="text-right" style="color:#166534;font-size:13.5px;">${clearToOwner.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
        <tr><td>6. ยอดเงินโอนสุทธิเข้าบัญชีธนาคาร (Net Transfer)</td><td class="text-right" style="color:#1e40af;font-weight:700;">${Number(summary.net_transfer).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td></tr>
      </tbody>
    </table>

    <div class="bill-footer" style="margin-top:10px;justify-content:space-around;">
      <div class="sign-box">
        <div class="sign-line">(${handoverStaffName})</div>
        <div>ผู้ส่งมอบกะ / พนักงานเคาน์เตอร์</div>
      </div>
      <div class="sign-box">
        <div class="sign-line">(...................................................)</div>
        <div>ผู้รับมอบกะ / เจ้าของรีสอร์ท</div>
      </div>
    </div>
  `;

  openCleanPrintWindow(bodyHtml, transactions.length + 4);
}

// 3. หน้ารายงานรายได้ & สมุดทะเบียนผู้พัก ร.ร. 3 (CEO / SYSADMIN ONLY)
async function renderCeoReportTab(area) {
  const todayStr = getLocalDateIso();
  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
      <h2>รายงานสรุปรายได้ & สมุดทะเบียนผู้พัก (ร.ร. 3) ส่งอำเภอ</h2>
      <div style="display:flex;align-items:center;gap:8px;background:#fff;padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;">
        <label style="font-size:12px;font-weight:600;">ตั้งแต่:</label><input type="date" id="rep-start" value="${todayStr}" style="padding:5px;border:1px solid #cbd5e1;border-radius:5px;" />
        <label style="font-size:12px;font-weight:600;">ถึง:</label><input type="date" id="rep-end" value="${todayStr}" style="padding:5px;border:1px solid #cbd5e1;border-radius:5px;" />
        <button type="button" id="btn-load-report" class="btn-primary" style="padding:6px 14px;">ดูรายงาน</button>
        <button type="button" id="btn-print-rr3-table" class="btn-secondary" style="padding:6px 14px;">พิมพ์สมุด ร.ร. 3 (A4 แนวนอน)</button>
      </div>
    </div>
    <div id="ceo-report-body"></div>
  `;

  async function loadReportData() {
    const startDate = document.getElementById('rep-start').value;
    const endDate = document.getElementById('rep-end').value;
    const data = await window.wnApi.getCeoReport({ startDate, endDate });
    const { summary, byRoom } = data;
    let roomRows = byRoom.map(r => `
      <tr style="border-bottom:1px solid #e2e8f0;">
        <td style="padding:8px;"><b>ห้อง ${r.room_code}</b></td>
        <td style="padding:8px;">${r.zone}</td>
        <td style="padding:8px;text-align:center;">${r.stay_count} ครั้ง</td>
        <td style="padding:8px;text-align:right;"><b>${Number(r.room_revenue).toLocaleString()} บาท</b></td>
      </tr>
    `).join('');

    document.getElementById('ceo-report-body').innerHTML = `
      <div class="form-grid-3" style="margin-bottom:18px;">
        <div class="card-box" style="border-left:5px solid #16a34a;"><div style="font-size:13px;color:#64748b;">รายได้เงินสดรวม (Cash)</div><div style="font-size:24px;font-weight:800;color:#166534;margin-top:4px;">${Number(summary.total_cash).toLocaleString()} บาท</div></div>
        <div class="card-box" style="border-left:5px solid #2563eb;"><div style="font-size:13px;color:#64748b;">รายได้เงินโอนรวม (Transfer)</div><div style="font-size:24px;font-weight:800;color:#1e40af;margin-top:4px;">${Number(summary.total_transfer).toLocaleString()} บาท</div></div>
        <div class="card-box" style="border-left:5px solid var(--primary);"><div style="font-size:13px;color:#64748b;">รายได้สุทธิรวมทั้งหมด (${summary.total_bills} รายการ)</div><div style="font-size:24px;font-weight:800;color:var(--primary-dark);margin-top:4px;">${Number(summary.total_revenue).toLocaleString()} บาท</div></div>
      </div>
      <div class="card-box">
        <div class="section-heading">สรุปรายได้แยกตามห้องพัก (${startDate} ถึง ${endDate})</div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead><tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;"><th style="padding:8px;text-align:left;">ห้องพัก</th><th style="padding:8px;text-align:left;">โซน</th><th style="padding:8px;text-align:center;">จำนวนครั้งที่เข้าพัก</th><th style="padding:8px;text-align:right;">ยอดรายได้รวม</th></tr></thead>
          <tbody>${roomRows}</tbody>
        </table>
      </div>
    `;
  }

  document.getElementById('btn-load-report').addEventListener('click', loadReportData);
  document.getElementById('btn-print-rr3-table').addEventListener('click', async () => {
    const startDate = document.getElementById('rep-start').value;
    const endDate = document.getElementById('rep-end').value;
    const rows = await window.wnApi.getRr3List({ startDate, endDate });
    printRr3SummaryTableA4(rows, startDate, endDate, systemInfo.settings);
  });
  await loadReportData();
}
