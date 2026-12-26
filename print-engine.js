// ================= ศูนย์รวมระบบจัดหน้าและสั่งพิมพ์เอกสาร (ถอดแบบจาก Wn_stay_App ต้นฉบับ 100%) =================

// แปลงตัวเลขเป็นคำอ่านภาษาไทย (บาทถ้วน)
function numberToThaiText(amount) {
  let num = parseFloat(amount);
  if (isNaN(num) || num === 0) return 'ศูนย์บาทถ้วน';
  const numStr = num.toFixed(2);
  const [bahtPart, satangPart] = numStr.split('.');
  const digits = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const positions = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];

  function convertChunk(str) {
    let res = '';
    const len = str.length;
    for (let i = 0; i < len; i++) {
      const d = parseInt(str[i], 10);
      const pos = (len - 1 - i) % 6;
      if (d !== 0) {
        if (pos === 1 && d === 1) res += 'สิบ';
        else if (pos === 1 && d === 2) res += 'ยี่สิบ';
        else if (pos === 0 && d === 1 && len > 1 && str[i - 1] !== '0') res += 'เอ็ด';
        else res += digits[d] + positions[pos];
      }
      if (pos === 0 && (len - 1 - i) > 0) res += 'ล้าน';
    }
    return res;
  }

  let result = '';
  const bahtNum = parseInt(bahtPart, 10);
  if (bahtNum > 0) result += convertChunk(bahtNum.toString()) + 'บาท';
  const satangNum = parseInt(satangPart, 10);
  if (satangNum > 0) result += convertChunk(satangNum.toString()) + 'สตางค์';
  else result += 'ถ้วน';
  return result;
}

// แปลงวันที่ YYYY-MM-DD เป็นรูปแบบไทย DD-MM-พ.ศ.
function formatThaiDateBE(isoDateStr) {
  if (!isoDateStr) return '-';
  const cleanDate = String(isoDateStr).split('T')[0];
  const parts = cleanDate.split('-');
  if (parts.length !== 3) return isoDateStr;
  const yearBE = Number(parts[0]) + 543;
  return `${parts[2]}-${parts[1]}-${yearBE}`;
}

// สร้างข้อความหมายเหตุอัตโนมัติตามรูปแบบต้นฉบับ
function buildAutoRemark(chkInISO, chkOutISO, nights) {
  if (!chkInISO || !chkOutISO) return '-';
  const n = Number(nights) || 1;
  const inThai = formatThaiDateBE(chkInISO);
  const outThai = formatThaiDateBE(chkOutISO);

  if (n <= 1) {
    return `เข้าพักวันที่ ${inThai} ออกวันที่ ${outThai} รวมพัก 1 คืน`;
  } else {
    const dOut = new Date(String(chkOutISO).split('T')[0]);
    dOut.setDate(dOut.getDate() - 1);
    const lastNightISO = `${dOut.getFullYear()}-${String(dOut.getMonth() + 1).padStart(2, '0')}-${String(dOut.getDate()).padStart(2, '0')}`;
    return `เข้าพักวันที่ ${inThai} ถึง ${formatThaiDateBE(lastNightISO)} ออกวันที่ ${outThai} รวมพัก ${n} คืน`;
  }
}

// ================= หน้าต่างตัวอย่างก่อนพิมพ์ + ระบบหมุนกระดาษอัตโนมัติ (แบบ V2.0.0.2) =================
function openCleanPrintWindow(bodyHtml, itemCount = 1) {
  const defaultMode = itemCount > 6 ? 'a5-portrait' : 'a5-landscape';

  // สไตล์ตารางและกล่องข้อมูลให้คมชัดทั้งในหน้าตัวอย่างและตอนพิมพ์จริง
  const docStyles = `
    .preview-doc-wrap { font-family: 'Sarabun', 'Tahoma', sans-serif; color: #111827; line-height: 1.35; }
    .preview-doc-wrap .cust-box { display: flex; justify-content: space-between; background: #f8fafc; padding: 6px 10px; border-radius: 6px; border: 1px solid #cbd5e1; margin-bottom: 8px; }
    .preview-doc-wrap .bill-table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    .preview-doc-wrap .bill-table th, .preview-doc-wrap .bill-table td { border: 1px solid #94a3b8; padding: 4px 7px; }
    .preview-doc-wrap .bill-table th { background: #f1f5f9; font-weight: 700; text-align: left; }
    .preview-doc-wrap .text-right { text-align: right !important; }
    .preview-doc-wrap .text-center { text-align: center !important; }
    .preview-doc-wrap .bill-footer { display: flex; justify-content: space-around; align-items: flex-end; margin-top: 14px; font-size: 12px; }
    .preview-doc-wrap .sign-box { text-align: center; min-width: 180px; }
    .preview-doc-wrap .sign-line { border-top: 1px solid #475569; padding-top: 4px; margin-top: 24px; font-weight: 600; }
  `;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.style.zIndex = '9999';
  backdrop.innerHTML = `
    <style>${docStyles}</style>
    <div class="modal-box" style="max-width:900px;width:96%;max-height:94vh;display:flex;flex-direction:column;padding:0;overflow:hidden;">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 18px;background:#1b4332;color:#fff;gap:10px;flex-wrap:wrap;">
        <div style="font-size:15px;font-weight:700;">🖨️ ตัวอย่างเอกสารก่อนพิมพ์ (Print Preview)</div>
        <div style="display:flex;align-items:center;gap:8px;">
          <label style="font-size:12.5px;color:#d1fae5;">ขนาด/แนวกระดาษ:</label>
          <select id="preview-paper-mode" style="height:30px;padding:0 10px;border-radius:6px;border:none;font-weight:700;font-size:12.5px;color:#1f2937;cursor:pointer;">
            <option value="a5-landscape" ${defaultMode === 'a5-landscape' ? 'selected' : ''}>🖨️ A5 แนวนอน (≤ 6 รายการ)</option>
            <option value="a5-portrait" ${defaultMode === 'a5-portrait' ? 'selected' : ''}>📄 A5 แนวตั้ง (หมุนลงกระดาษแนวนอนอัตโนมัติ)</option>
            <option value="a4-portrait">📄 A4 แนวตั้ง</option>
          </select>
          <button type="button" id="btn-close-preview-x" style="border:none;background:none;color:#fff;font-size:22px;cursor:pointer;line-height:1;margin-left:6px;">&times;</button>
        </div>
      </div>

      <div id="preview-scroll-area" style="padding:20px;overflow:auto;background:#cbd5e1;flex:1;">
        <div id="preview-paper-sheet" class="preview-doc-wrap mode-${defaultMode}" style="margin:0 auto;background:#fff;box-shadow:0 6px 20px rgba(0,0,0,0.2);box-sizing:border-box;">
          ${bodyHtml}
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 18px;background:#f8fafc;border-top:1px solid #cbd5e1;">
        <div id="preview-auto-note" style="font-size:12px;color:#b45309;font-weight:600;">
          ${itemCount > 6 ? '⚠️ รายการเกิน 6 แถว ระบบปรับเป็น A5 แนวตั้งให้อัตโนมัติ (พิมพ์ลงถาดกระดาษแนวนอนได้ทันที)' : '✅ รูปแบบมาตรฐาน A5 แนวนอน'}
        </div>
        <div style="display:flex;gap:10px;">
          <button type="button" id="btn-cancel-preview" class="btn-secondary" style="padding:7px 16px;">ปิดหน้าต่าง</button>
          <button type="button" id="btn-execute-print" class="btn-primary" style="padding:7px 22px;font-weight:700;background:#10b981;border-color:#059669;">🖨️ พิมพ์เอกสาร</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const paperSheet = backdrop.querySelector('#preview-paper-sheet');
  const modeSelect = backdrop.querySelector('#preview-paper-mode');

  const applySheetPreviewSize = (mode) => {
    paperSheet.className = `preview-doc-wrap mode-${mode}`;
    if (mode === 'a5-landscape') {
      paperSheet.style.width = '210mm';
      paperSheet.style.minHeight = '144mm';
      paperSheet.style.padding = '8mm 12mm';
    } else if (mode === 'a5-portrait') {
      paperSheet.style.width = '148mm';
      paperSheet.style.minHeight = '205mm';
      paperSheet.style.padding = '8mm 7mm';
    } else {
      paperSheet.style.width = '210mm';
      paperSheet.style.minHeight = '290mm';
      paperSheet.style.padding = '11mm 12mm';
    }
  };
  applySheetPreviewSize(defaultMode);

  modeSelect.addEventListener('change', (e) => {
    applySheetPreviewSize(e.target.value);
  });

  const closePreview = () => backdrop.remove();
  backdrop.querySelector('#btn-close-preview-x').addEventListener('click', closePreview);
  backdrop.querySelector('#btn-cancel-preview').addEventListener('click', closePreview);

  backdrop.querySelector('#btn-execute-print').addEventListener('click', () => {
    const selectedMode = modeSelect.value;
    let printArea = document.getElementById('print-area');
    if (!printArea) {
      printArea = document.createElement('div');
      printArea.id = 'print-area';
      document.body.appendChild(printArea);
    }

    printArea.innerHTML = `
      <style>
        ${docStyles}
        @media print {
          @page { size: A4 portrait !important; margin: 0 !important; }
          html, body {
            width: 210mm !important;
            height: 297mm !important;
            background: #fff !important;
            padding: 0 !important;
            margin: 0 !important;
            zoom: 100% !important;
            overflow: visible !important;
          }
          body > *:not(#print-area) { display: none !important; }
          #print-area {
            display: block !important;
            position: relative !important;
            left: 0 !important;
            top: 0 !important;
            width: 210mm !important;
            margin: 0 !important;
            padding: 0 !important;
            zoom: 100% !important;
          }
          .print-sheet-box {
            box-shadow: none !important;
            margin: 0 !important;
            box-sizing: border-box !important;
            background: #fff !important;
            zoom: 100% !important;
          }
          .mode-a5-landscape {
            width: 210mm !important;
            min-height: 148mm !important;
            padding: 8mm 12mm !important;
          }
          .mode-a5-portrait {
            width: 148mm !important;
            min-height: 210mm !important;
            padding: 8mm 7mm !important;
            transform: rotate(90deg) translateY(-100%) !important;
            transform-origin: top left !important;
          }
          .mode-a4-portrait {
            width: 210mm !important;
            min-height: 290mm !important;
            padding: 10mm 12mm !important;
          }
        }
      </style>
      <div class="preview-doc-wrap print-sheet-box mode-${selectedMode}">
        ${bodyHtml}
      </div>
    `;

    closePreview();
    setTimeout(() => {
      window.print();
    }, 200);
  });
}

// 1. พิมพ์ใบเสร็จรับเงิน (WN-) หรือ ใบจอง (WB-) รองรับทั้ง 1 ห้อง และจองเหมาหลายห้องในบิลเดียว
function printBillA5Landscape(billOrGroup, settings) {
  const bills = Array.isArray(billOrGroup) ? billOrGroup : [billOrGroup];
  const bill = bills[0];
  const isVoucher = bill.doc_type === 'BOOKING';
  const themeColor = isVoucher ? '#0369a1' : '#0f766e';
  const titleText = isVoucher ? 'ใบจอง / BOOKING VOUCHER' : 'ใบเสร็จรับเงิน / RECEIPT';
  const noLabel = isVoucher ? 'เลขที่ใบจอง' : 'เลขที่บิล';
  const signLabel = isVoucher ? 'ผู้รับจอง / ผู้ออกเอกสาร' : 'ผู้รับเงิน / ผู้ออกเอกสาร';

  const resortName = settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท';
  const resortAddr = settings.resort_address || '';
  let contactLine = settings.resort_phone ? `โทร: ${settings.resort_phone}` : '';
  if (settings.resort_tax_id) contactLine += ` | เลขประจำตัวผู้เสียภาษี: ${settings.resort_tax_id}`;

  const todayISO = new Date().toISOString().split('T')[0];
  const issueDateThai = formatThaiDateBE(todayISO);

  // สร้างแถวรายการครบทุกห้องที่จองในบิลนี้
  const rows = [];
  let idx = 1;
  const nights = Number(bill.nights) || 1;
  let rawGrandTotal = 0;

  bills.forEach(b => {
    const unitPrice = Number(b.room_rate) || 0;
    const roomTotal = unitPrice * nights;
    rawGrandTotal += roomTotal;

    rows.push(`
      <tr>
        <td class="text-center">${idx++}</td>
        <td>ค่าห้องพัก ห้อง ${b.room_code} (${b.room_type || ''})</td>
        <td class="text-center">${nights} คืน</td>
        <td class="text-right">${unitPrice.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        <td class="text-right">${roomTotal.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
      </tr>
    `);

    if (b.addon_details && Number(b.addon_total) > 0) {
      try {
        const items = JSON.parse(b.addon_details);
        if (Array.isArray(items)) {
          items.forEach(it => {
            const lineTotal = Number(it.price) * Number(it.qty);
            rawGrandTotal += lineTotal;
            rows.push(`
              <tr>
                <td class="text-center">${idx++}</td>
                <td>${it.name}</td>
                <td class="text-center">${it.qty}</td>
                <td class="text-right">${Number(it.price).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td class="text-right">${lineTotal.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              </tr>
            `);
          });
        }
      } catch (e) {
        const addAmt = Number(b.addon_total) || 0;
        rawGrandTotal += addAmt;
        rows.push(`
          <tr>
            <td class="text-center">${idx++}</td>
            <td>${b.addon_details}</td>
            <td class="text-center">1</td>
            <td class="text-right">${addAmt.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            <td class="text-right">${addAmt.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        `);
      }
    }
  });

  // เติมแถวว่างให้ครบตามสัดส่วน A5 แนวนอนของต้นฉบับ (ใบจอง 5 แถว, ใบเสร็จ 6 แถว)
  const minRows = isVoucher ? 5 : 6;
  while (rows.length < minRows) {
    rows.push(`
      <tr>
        <td class="text-center">&nbsp;</td>
        <td>&nbsp;</td>
        <td class="text-center">&nbsp;</td>
        <td class="text-right">&nbsp;</td>
        <td class="text-right">&nbsp;</td>
      </tr>
    `);
  }

  const discountAmt = Number(bill.discount_amount) || 0;
  const netGrandTotal = Math.max(0, rawGrandTotal - discountAmt);
  const paidAmt = Number(bill.paid_amount) || 0;
  const balanceAmt = Math.max(0, netGrandTotal - paidAmt);
  const thaiTextStr = `(${numberToThaiText(netGrandTotal)})`;

  // สร้างส่วนท้ายตาราง (tfoot) ให้ตรงกับต้นฉบับเป๊ะ
  let tfootHtml = '';
  if (isVoucher) {
    const spanCount = discountAmt > 0 ? 4 : 3;
    const bankInfo = `${settings.bank_name || 'กรุงไทย'}<br>${settings.bank_account_no ? 'เลขบัญชี: ' + settings.bank_account_no + '<br>' : ''}${settings.bank_account_name || ''}`;
    tfootHtml = `
      <tr>
        <td colspan="3" rowspan="${spanCount}" style="text-align:center; vertical-align:middle; background:#f9fafb; padding:4px 8px;">
          <div style="line-height:1.35;">
            <div style="font-size:11px; font-weight:700; color:#0077b6;">ยอดค้างชำระสุทธิ (โอนเข้าบัญชี)</div>
            <div style="font-size:14.5px; font-weight:800; color:#b91c1c;">${balanceAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
            <div style="font-size:10.5px; color:#334155; margin-top:2px;">${bankInfo}</div>
          </div>
        </td>
        <td class="text-right" style="font-weight:700; font-size:13px; white-space:nowrap;">รวมเงิน</td>
        <td class="text-right" style="font-weight:700; font-size:14.5px; color:#1f2937;">${rawGrandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
      </tr>
      ${discountAmt > 0 ? `
      <tr>
        <td class="text-right" style="font-weight:600; font-size:13px; color:#d97706; white-space:nowrap;">ส่วนลด</td>
        <td class="text-right" style="font-weight:700; font-size:14px; color:#d97706;">-${discountAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
      </tr>` : ''}
      <tr>
        <td class="text-right" style="font-weight:600; font-size:13px; color:#15803d; white-space:nowrap;">เงินมัดจำ</td>
        <td class="text-right" style="font-weight:700; font-size:14px; color:#15803d;">${paidAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
      </tr>
      <tr>
        <td class="text-right" style="font-weight:700; font-size:13px; color:#b91c1c; white-space:nowrap;">ค้างชำระ</td>
        <td class="text-right" style="font-weight:700; font-size:14.5px; color:#b91c1c;">${balanceAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
      </tr>
    `;
  } else {
    if (discountAmt > 0) {
      tfootHtml = `
        <tr>
          <td colspan="3" rowspan="3" style="text-align:center; vertical-align:middle; font-weight:600; font-size:13.5px; background:#f9fafb; color:#1f2937; padding:4px 8px;">
            ${thaiTextStr}
          </td>
          <td class="text-right" style="font-weight:700; font-size:13px; white-space:nowrap;">รวมเงิน</td>
          <td class="text-right" style="font-weight:700; font-size:14.5px; color:#1f2937;">${rawGrandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td class="text-right" style="font-weight:600; font-size:13px; color:#d97706; white-space:nowrap;">ส่วนลด</td>
          <td class="text-right" style="font-weight:700; font-size:14px; color:#d97706;">-${discountAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td class="text-right" style="font-weight:700; font-size:13px; white-space:nowrap;">ยอดสุทธิ</td>
          <td class="text-right" style="font-weight:700; font-size:15px; color:${themeColor};">${netGrandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        </tr>
      `;
    } else {
      tfootHtml = `
        <tr>
          <td colspan="3" style="text-align:center; vertical-align:middle; font-weight:600; font-size:13.5px; background:#f9fafb; color:#1f2937;">
            ${thaiTextStr}
          </td>
          <td class="text-right" style="font-weight:700; font-size:13px; white-space:nowrap;">ยอดสุทธิ</td>
          <td class="text-right" style="font-weight:700; font-size:15px; color:${themeColor};">${netGrandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        </tr>
      `;
    }
  }

  const autoRemarkText = buildAutoRemark(bill.check_in_date, bill.check_out_date, nights);
  const extraRemarkLine = bill.vehicle_plate ? `<div style="margin-top:2px; font-weight:500;">เพิ่มเติม: ทะเบียนรถ ${bill.vehicle_plate}</div>` : '';
  const billLogoSrc = settings.resort_bill_logo_data || settings.resort_logo_data;
  const logoHtml = billLogoSrc ? `<img src="${billLogoSrc}" style="width:42px;height:42px;object-fit:contain;border-radius:6px;flex-shrink:0;" />` : '';
    ? `<img src="${settings.resort_logo_data}" style="width:42px;height:42px;object-fit:contain;border-radius:6px;flex-shrink:0;" />`
    : '';

  const bodyHtml = `
    <div style="border-bottom: 2px solid ${themeColor}; padding-bottom: 4px; margin-bottom: 4px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
        <div style="flex:1; display:flex; align-items:center; gap:10px;">
          ${logoHtml}
          <div>
            <div style="font-size:17px; font-weight:700; color:${themeColor}; line-height:1.15;">${resortName}</div>
            <div style="font-size:12px; color:#374151; margin-top:2px; line-height:1.25;">${resortAddr}</div>
          </div>
        </div>
        <div style="white-space:nowrap; text-align:right; font-size:13.5px; line-height:1.45;">
          <div style="font-size:16.5px; font-weight:700; color:${themeColor}; line-height:1.15;">${titleText}</div>
          <div style="font-size:12px;">${noLabel}: <strong style="font-size:13.5px;">${bill.doc_number}</strong></div>
          <div style="font-size:12px;">วันที่ออกเอกสาร: <span>${issueDateThai}</span></div>
        </div>
      </div>
      <div style="font-size:12px; color:#1f2937; margin-top:2px; padding-top:2px; border-top:1px dashed #e5e7eb; width:100%; line-height:1.2;">
        ${contactLine}
      </div>
    </div>

    <div class="cust-box">
      <div style="width:100%; line-height:1.45;">
        <div style="margin-bottom:1px;">
          <strong>ลูกค้า:</strong> <span>${bill.customer_name}</span>
          ${bill.customer_phone ? `<span style="margin-left:10px;">(โทร: ${bill.customer_phone})</span>` : ''}
        </div>
        <div style="color:#374151; margin-bottom:1px;"><strong>ที่อยู่:</strong> ${bill.customer_address || ''}</div>
        <div style="color:#374151;"><strong>เลขประจำตัวผู้เสียภาษี:</strong> ${bill.customer_tax_id || ''}</div>
      </div>
    </div>

    <table class="bill-table">
      <thead>
        <tr>
          <th class="text-center col-no">ลำดับ</th>
          <th>รายการ (ห้องพัก / สินค้าและบริการ)</th>
          <th class="text-center col-qty">จำนวน</th>
          <th class="text-right col-price">ราคา/หน่วย</th>
          <th class="text-right col-total">จำนวนเงิน</th>
        </tr>
      </thead>
      <tbody>
        ${rows.join('')}
      </tbody>
      <tfoot>
        ${tfootHtml}
      </tfoot>
    </table>

    <div class="remark-box">
      <strong>หมายเหตุ:</strong> <span>${autoRemarkText}</span>
      ${extraRemarkLine}
    </div>

    <div class="bill-footer">
      <div style="color:#4b5563;">
        <div>ขอบคุณที่ใช้บริการ / Thank you for staying with us.</div>
      </div>
      <div class="sign-box">
        <div class="sign-line" style="font-weight:600; color:#111827;">(${bill.staff_name || 'ผู้ดูแลระบบ'})</div>
        <div style="margin-top:2px;">${signLabel}</div>
      </div>
    </div>
  `;

  openCleanPrintWindow(bodyHtml);
}

// 2. พิมพ์ใบลงทะเบียนเข้าพักรายบุคคล (แบบ ร.ร. 3) บนกระดาษ A5 แนวนอน
function printRegistrationRr3Single(bill, settings) {
  const resortName = settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท';
  const bodyHtml = `
    <div style="border-bottom: 2px solid #0f766e; padding-bottom: 5px; margin-bottom: 8px; display:flex; justify-content:space-between; align-items:center;">
      <div>
        <div style="font-size:17px; font-weight:700; color:#0f766e;">ใบทะเบียนผู้พัก (แบบ ร.ร. 3)</div>
        <div style="font-size:12.5px; color:#374151;">${resortName} | โทร: ${settings.resort_phone || '-'}</div>
      </div>
      <div style="text-align:right; font-size:13px;">
        <div><b>ห้องพักเลขที่:</b> <span style="font-size:16px; font-weight:700; color:#0f766e;">${bill.room_code}</span></div>
        <div><b>อ้างอิงบิล:</b> ${bill.doc_number || '-'}</div>
      </div>
    </div>

    <table class="bill-table" style="margin-bottom:10px;">
      <tr>
        <td style="width:50%; height:30px;"><b>ชื่อ-สกุลผู้พัก:</b> ${bill.customer_name}</td>
        <td style="width:50%; height:30px;"><b>เลขบัตรประชาชน / Passport:</b> ${bill.customer_tax_id || '.............................................'}</td>
      </tr>
      <tr>
        <td style="height:30px;"><b>สัญชาติ:</b> ${bill.nationality || 'ไทย'} &nbsp;&nbsp;|&nbsp;&nbsp; <b>อาชีพ:</b> ${bill.occupation || '........................'}</td>
        <td style="height:30px;"><b>เบอร์โทรศัพท์:</b> ${bill.customer_phone || '-'} &nbsp;&nbsp;|&nbsp;&nbsp; <b>ทะเบียนรถ:</b> ${bill.vehicle_plate || '-'}</td>
      </tr>
      <tr>
        <td colspan="2" style="height:30px;"><b>ที่อยู่ปัจจุบัน (ตำบล / อำเภอ / จังหวัด):</b> ${bill.customer_address || '....................................................................................................'}</td>
      </tr>
      <tr>
        <td style="height:30px;"><b>มาจากที่ไหน (ตำบล/จังหวัด):</b> ${bill.coming_from || '........................................'}</td>
        <td style="height:30px;"><b>จะไปที่ไหนต่อ (ตำบล/จังหวัด):</b> ${bill.going_to || '........................................'}</td>
      </tr>
      <tr>
        <td style="height:30px;"><b>วัน-เวลา ที่เข้ามาพัก:</b> ${formatThaiDateBE(bill.check_in_date)}</td>
        <td style="height:30px;"><b>กำหนดวันออกไป:</b> ${formatThaiDateBE(bill.check_out_date)} (${bill.nights} คืน)</td>
      </tr>
    </table>

    <div class="bill-footer" style="margin-top:16px; justify-content:space-around;">
      <div class="sign-box">
        <div class="sign-line">(${bill.customer_name})</div>
        <div style="margin-top:2px;">ลงชื่อผู้เข้าพัก</div>
      </div>
      <div class="sign-box">
        <div class="sign-line">(${bill.staff_name || 'เจ้าหน้าที่'})</div>
        <div style="margin-top:2px;">ผู้จัดการ / เจ้าหน้าที่</div>
      </div>
    </div>
  `;

  openCleanPrintWindow(bodyHtml);
}

// 3. พิมพ์สมุดทะเบียนผู้พักรวมส่งอำเภอ (ตาราง ร.ร. 3) ขนาด A4 แนวนอน
function printRr3SummaryTableA4(rows, startDate, endDate, settings) {
  let bodyRows = '';
  rows.forEach((r, idx) => {
    bodyRows += `
      <tr>
        <td class="text-center">${idx + 1}</td>
        <td class="text-center">${formatThaiDateBE(r.check_in_date)}</td>
        <td class="text-center"><b>${r.room_code}</b></td>
        <td>${r.customer_name}</td>
        <td class="text-center">${r.nationality || 'ไทย'}</td>
        <td>${r.customer_tax_id || '-'}</td>
        <td>${r.customer_address || '-'}</td>
        <td>${r.occupation || '-'}</td>
        <td>${r.coming_from || '-'}</td>
        <td>${r.going_to || '-'}</td>
        <td class="text-center">${r.vehicle_plate || '-'}</td>
        <td class="text-center">${formatThaiDateBE(r.check_out_date)}</td>
      </tr>
    `;
  });

  if (rows.length === 0) {
    bodyRows = `<tr><td colspan="12" class="text-center">ไม่พบรายการผู้เข้าพักในช่วงวันที่เลือก</td></tr>`;
  }

  const fullHtml = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="UTF-8" />
      <style>
        @page { size: A4 landscape; margin: 7mm; }
        * { box-sizing: border-box; font-family: 'Prompt', 'Sarabun', 'Tahoma', sans-serif; }
        body { margin: 0; padding: 0; color: #000; background: #fff; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #000; padding: 4px 6px; font-size: 11px; }
        th { background: #f1f5f9; }
        .text-center { text-align: center; }
      </style>
    </head>
    <body>
      <div class="text-center" style="margin-bottom:8px;">
        <div style="font-size:17px;font-weight:bold;">ทะเบียนผู้พัก (แบบ ร.ร. 3) — ${settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท'}</div>
        <div style="font-size:12px;">ที่อยู่: ${settings.resort_address || '-'} | ประจำวันที่ ${formatThaiDateBE(startDate)} ถึง ${formatThaiDateBE(endDate)}</div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:32px;">ที่</th>
            <th style="width:80px;">วันเข้าพัก</th>
            <th style="width:50px;">ห้อง</th>
            <th>ชื่อตัวและชื่อสกุล</th>
            <th style="width:50px;">สัญชาติ</th>
            <th style="width:110px;">เลขบัตรประชาชน / Passport</th>
            <th>ที่อยู่ปัจจุบัน</th>
            <th style="width:70px;">อาชีพ</th>
            <th style="width:80px;">มาจากไหน</th>
            <th style="width:80px;">จะไปไหน</th>
            <th style="width:70px;">ทะเบียนรถ</th>
            <th style="width:80px;">วันออกไป</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </body>
    </html>
  `;

  window.wnApi.printHtmlA5({ htmlContent: fullHtml });
}
