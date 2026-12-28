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
function openCleanPrintWindow(bodyHtml, itemCount = 1, forcedMode = null) {
  const defaultMode = forcedMode || (itemCount > 6 ? 'a5-portrait' : 'a5-landscape');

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
            <option value="a6-top-left" ${defaultMode === 'a6-top-left' ? 'selected' : ''}>📐 A6 ชิดบนซ้าย (ร.ร. 3 / กลับด้านพิมพ์ A4 &amp; A5)</option>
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
          ${defaultMode === 'a6-top-left'
            ? '📐 ขนาดไม่เกิน A6 ชิดมุมบนซ้าย (ใส่กระดาษ A4 หรือ A5 แนวนอน และกลับด้านพิมพ์ได้ทุกมุม)'
            : (itemCount > 6 ? '⚠️ รายการเกิน 6 แถว ระบบปรับเป็น A5 แนวตั้งให้อัตโนมัติ (พิมพ์ลงถาดกระดาษแนวนอนได้ทันที)' : '✅ รูปแบบมาตรฐาน A5 แนวนอน')}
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
    if (mode === 'a6-top-left') {
      paperSheet.style.width = '105mm';
      paperSheet.style.minHeight = '148mm';
      paperSheet.style.maxHeight = '148mm';
      paperSheet.style.padding = '5mm 6mm';

    } else if (mode === 'a5-landscape') {
      paperSheet.style.width = '210mm';
      paperSheet.style.minHeight = '144mm';
      paperSheet.style.maxHeight = 'none';
      paperSheet.style.padding = '8mm 12mm';
    } else if (mode === 'a5-portrait') {
      paperSheet.style.width = '148mm';
      paperSheet.style.minHeight = '205mm';
      paperSheet.style.maxHeight = 'none';
      paperSheet.style.padding = '8mm 7mm';
    } else {
      paperSheet.style.width = '210mm';
      paperSheet.style.minHeight = '290mm';
      paperSheet.style.maxHeight = 'none';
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
          .mode-a6-top-left {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 105mm !important;
            height: 148mm !important;
            max-height: 148mm !important;
            padding: 5mm 6mm !important;
            margin: 0 !important;
            overflow: hidden !important;
          }

          .mode-a5-landscape {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 210mm !important;
            min-height: 148mm !important;
            padding: 8mm 12mm !important;
            margin: 0 !important;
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

// 1. พิมพ์ใบเสร็จรับเงิน (สเปกมาตรฐาน 6 บรรทัดเต็ม + บาทตัวอักษรภาษาไทย) และ ใบจอง (QR Code + ยอดค้างชำระ)
function printBillA5Landscape(billOrList, settings) {
  const bills = Array.isArray(billOrList) ? billOrList : [billOrList];
  const first = bills[0];
  const isReceipt = first.doc_type === 'RECEIPT';

  // ฟังก์ชันแปลงตัวเลขเป็นบาทตัวอักษรภาษาไทยในตัว (รับรองออกภาษาไทย 100%)
  const toThaiBaht = (amount) => {
    const num = Number(amount || 0);
    if (isNaN(num) || num === 0) return 'ศูนย์บาทถ้วน';
    const txtNum = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
    const txtDigit = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];
    const convertInt = (nStr) => {
      let res = '';
      const len = nStr.length;
      for (let i = 0; i < len; i++) {
        const d = parseInt(nStr[i], 10);
        const pos = len - i - 1;
        const modPos = pos % 6;
        if (d !== 0) {
          if (modPos === 1 && d === 1) res += 'สิบ';
          else if (modPos === 1 && d === 2) res += 'ยี่สิบ';
          else if (modPos === 0 && d === 1 && len > 1 && nStr[i - 1] !== '0') res += 'เอ็ด';
          else res += txtNum[d] + txtDigit[modPos];
        }
        if (pos > 0 && modPos === 0) res += 'ล้าน';
      }
      return res;
    };
    const [intPart, decPart] = num.toFixed(2).split('.');
    let bahtStr = parseInt(intPart, 10) > 0 ? convertInt(intPart) + 'บาท' : '';
    if (decPart === '00') {
      bahtStr += 'ถ้วน';
    } else {
      bahtStr += convertInt(decPart) + 'สตางค์';
    }
    return bahtStr;
  };

  const rows = [];
  bills.forEach(b => {
  const stayLabel = b.stay_mode === 'SHORT_TIME' ? ' (พักชั่วคราว)' : '';
  const roomLineTotal = Number(b.room_rate) * Number(b.nights);
  rows.push({
    desc: `ค่าห้องพัก ${b.room_code} (${b.room_type})${stayLabel}`,
      qty: b.nights,
      unitPrice: Number(b.room_rate),
      total: roomLineTotal
    });

    if (b.addon_details) {
      try {
        const items = JSON.parse(b.addon_details);
        items.forEach(it => {
          rows.push({
            desc: `รายการเสริม: ${it.name}`,
            qty: it.qty,
            unitPrice: Number(it.price),
            total: Number(it.price) * Number(it.qty)
          });
        });
      } catch (e) {
        if (Number(b.addon_total) > 0) {
          rows.push({ desc: 'ค่าบริการเสริม / ของเบ็ดเตล็ด', qty: 1, unitPrice: Number(b.addon_total), total: Number(b.addon_total) });
        }
      }
    } else if (Number(b.addon_total) > 0) {
      rows.push({ desc: 'ค่าบริการเสริม / ของเบ็ดเตล็ด', qty: 1, unitPrice: Number(b.addon_total), total: Number(b.addon_total) });
    }
  });

  // เติมบรรทัดว่างให้ครบ 6 บรรทัดเสมอ (หากรายการไม่เกิน 6 แถว)
  const displayRows = [...rows];
  if (displayRows.length < 6) {
    while (displayRows.length < 6) {
      displayRows.push({ isEmpty: true });
    }
  }

  const rowsHtml = displayRows.map((r, idx) => {
    if (r.isEmpty) {
      return `
        <tr>
          <td class="text-center" style="height:22px;">&nbsp;</td>
          <td>&nbsp;</td>
          <td class="text-center">&nbsp;</td>
          <td class="text-right">&nbsp;</td>
          <td class="text-right">&nbsp;</td>
        </tr>
      `;
    }
    return `
      <tr>
        <td class="text-center">${idx + 1}</td>
        <td>${r.desc}</td>
        <td class="text-center">${r.qty}</td>
        <td class="text-right">${r.unitPrice.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        <td class="text-right">${r.total.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
      </tr>
    `;
  }).join('');

  const totalBillAmt = rows.reduce((s, r) => s + Number(r.total || 0), 0);
  const totalDiscount = bills.reduce((s, b) => s + Number(b.discount_amount || 0), 0);
  const netGrandTotal = Math.max(0, totalBillAmt - totalDiscount);
  const paidAmt = bills.reduce((s, b) => s + Number(b.paid_amount || 0), 0);
  const balanceDue = Math.max(0, netGrandTotal - paidAmt);
  const totalKeyDeposit = bills.reduce((s, b) => s + Number(b.key_deposit_amount || 0), 0);

  const billLogoSrc = settings.resort_bill_logo_data || settings.resort_logo_data || '';
  const logoHtml = billLogoSrc ? `<img src="${billLogoSrc}" style="width:68px;height:68px;object-fit:contain;border-radius:8px;flex-shrink:0;" />` : '';
  const docDateOnly = first.created_at ? formatThaiDateBE(String(first.created_at).split(' ')[0]) : formatThaiDateBE(new Date());
  const roomListStr = bills.map(x => x.room_code).join(', ');
  const keyDepositNote = totalKeyDeposit > 0
    ? ` | รับเงินประกันกุญแจ ${totalKeyDeposit.toLocaleString('th-TH')} บาท (คืนเมื่อเช็กเอาต์)`
    : '';

  if (isReceipt) {
    // ==================== 1. ใบเสร็จรับเงิน / RECEIPT ====================
    const bahtText = toThaiBaht(netGrandTotal);

    const bodyHtml = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f766e;padding-bottom:6px;margin-bottom:6px;">
        <div style="display:flex;align-items:center;gap:10px;">
          ${logoHtml}
          <div>
            <div style="font-size:18px;font-weight:700;color:#0f766e;line-height:1.2;">${settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท'}</div>
            <div style="font-size:11.5px;font-weight:700;color:#475569;">${settings.resort_name_en || ''}</div>
            <div style="font-size:11.5px;color:#334155;margin-top:2px;">${settings.resort_address || ''}</div>
            <div style="font-size:11.5px;color:#334155;">โทร: ${settings.resort_phone || '-'} | เลขประจำตัวผู้เสียภาษี: ${settings.resort_tax_id || '-'}</div>
          </div>
        </div>
        <div style="text-align:right;font-size:12px;">
          <div style="font-size:18px;font-weight:800;color:#0f766e;margin-bottom:3px;letter-spacing:0.3px;">ใบเสร็จรับเงิน / RECEIPT</div>
          <div><b>เลขที่เอกสาร:</b> ${first.doc_number}</div>
          <div><b>วันที่:</b> ${docDateOnly}</div>
        </div>
      </div>

      <div class="cust-box" style="padding:5px 9px;margin-bottom:6px;font-size:12.5px;">
        <div style="width:100%;line-height:1.35;">
          <div><b>ชื่อลูกค้า :</b> ${first.customer_name}</div>
          <div><b>ที่อยู่ :</b> ${first.customer_address || '-'}</div>
          <div><b>เลขประจำตัวผู้เสียภาษี :</b> ${first.customer_tax_id || '-'}</div>
        </div>
      </div>

      <table class="bill-table" style="font-size:12.5px;margin-bottom:5px;">
        <thead>
          <tr>
            <th class="text-center" style="width:42px;">ลำดับ</th>
            <th>รายการห้องพักและบริการเสริม</th>
            <th class="text-center" style="width:55px;">จำนวน</th>
            <th class="text-right" style="width:90px;">ราคา/หน่วย</th>
            <th class="text-right" style="width:105px;">จำนวนเงิน</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          ${totalDiscount > 0 ? `
          <tr>
            <td colspan="4" class="text-right" style="font-weight:700;color:#dc2626;">ส่วนลด (Discount)</td>
            <td class="text-right" style="font-weight:700;color:#dc2626;">-${totalDiscount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
          </tr>` : ''}
          <tr>
			<td colspan="3" class="text-center" style="background:#f8fafc;font-weight:700;color:#334155;">(${bahtText})</td>
            <td class="text-right" style="background:#f8fafc;font-weight:700;color:#0f766e;">รวมเงินสุทธิ</td>
            <td class="text-right" style="background:#f8fafc;font-weight:800;color:#0f766e;font-size:13.5px;">${netGrandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
          </tr>
        </tfoot>
      </table>

      <div class="remark-box" style="font-size:12px;line-height:1.35;margin-bottom:6px;">
        <b>หมายเหตุ:</b> เข้าพักวันที่ ${formatThaiDateBE(first.check_in_date)} ออกวันที่ ${formatThaiDateBE(first.check_out_date)} รวมพัก ${first.nights || 1} คืน 
      </div>

      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:8px;padding:0 6px;">
        <div style="font-size:11.5px;color:#475569;font-style:italic;padding-bottom:4px;">
          ขอขอบพระคุณที่ใช้บริการ /Thank you for staying with us
        </div>
        <div class="sign-box" style="min-width:200px;font-size:12.5px;">
          <div class="sign-line" style="margin-top:30px;">(${first.staff_name || 'เจ้าหน้าที่'})</div>
          <div>ผู้รับเงิน / ผู้ออกเอกสาร</div>
        </div>
      </div>
    `;

    openCleanPrintWindow(bodyHtml, rows.length);
    return;
  }

  // ==================== 2. ใบยืนยันการจองห้องพัก (BOOKING / WB-) ====================
  const qrImgHtml = settings.resort_qr_data
    ? `<img src="${settings.resort_qr_data}" style="width:74px;height:74px;object-fit:contain;border:1px solid #cbd5e1;border-radius:6px;background:#fff;padding:2px;" />`
    : '';
  const qrPaymentBoxHtml = (qrImgHtml || settings.bank_account_no)
    ? `
      <div style="display:flex;align-items:center;gap:10px;border:1.5px solid #0f766e;background:#f0fdf4;border-radius:8px;padding:6px 10px;">
        ${qrImgHtml}
        <div style="font-size:10.5px;line-height:1.35;">
          ${settings.bank_name ? `<div style="display:inline-block;background:#0ea5e9;color:#fff;font-weight:700;padding:1px 7px;border-radius:4px;font-size:10px;margin-bottom:2px;">${settings.bank_name}</div>` : ''}
          <div style="color:#0f766e;font-weight:700;">สแกนชำระยอดค้างสุทธิ</div>
          <div style="font-size:14px;font-weight:800;color:#dc2626;">${balanceDue.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
          <div style="color:#334155;">เลขบัญชี: <b>${settings.bank_account_no || '-'}</b></div>
          <div style="color:#475569;">${settings.bank_account_name || ''}</div>
        </div>
      </div>
    `
    : `<div></div>`;

  const bookingBodyHtml = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #b45309;padding-bottom:6px;margin-bottom:6px;">
      <div style="display:flex;align-items:center;gap:10px;">
        ${logoHtml}
        <div>
          <div style="font-size:16px;font-weight:700;color:#0f766e;line-height:1.2;">${settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท'}</div>
          <div style="font-size:10.5px;font-weight:700;color:#475569;">${settings.resort_name_en || ''}</div>
          <div style="font-size:10.5px;color:#334155;margin-top:2px;">${settings.resort_address || ''}</div>
          <div style="font-size:10.5px;color:#334155;">โทร: ${settings.resort_phone || '-'}</div>
          <div style="font-size:10.5px;color:#334155;">เลขประจำตัวผู้เสียภาษี: ${settings.resort_tax_id || '-'}</div>
        </div>
      </div>
      <div style="text-align:right;font-size:11.5px;">
        <div style="font-size:14.5px;font-weight:800;color:#b45309;margin-bottom:3px;">ใบยืนยันการจอง / BOOKING</div>
        <div><b>เลขที่เอกสาร:</b> ${first.doc_number}</div>
        <div><b>วันที่:</b> ${docDateOnly}</div>
      </div>
    </div>

    <div class="cust-box" style="padding:5px 9px;margin-bottom:6px;font-size:12.5px;">
      <div style="width:100%;line-height:1.35;">
        <div><b>ชื่อผู้จอง / เจ้าภาพ:</b> ${first.customer_name} &nbsp;&nbsp;&nbsp; <b>โทร:</b> ${first.customer_phone || '-'}</div>
        <div><b>ที่อยู่:</b> ${first.customer_address || '-'}</div>
      </div>
    </div>

    <table class="bill-table" style="font-size:12.5px;margin-bottom:5px;">
      <thead>
        <tr>
          <th class="text-center" style="width:42px;">ลำดับ</th>
          <th>รายการห้องพักและบริการเสริม</th>
          <th class="text-center" style="width:72px;">จำนวน</th>
          <th class="text-right" style="width:90px;">ราคา/หน่วย</th>
          <th class="text-right" style="width:105px;">จำนวนเงิน (บาท)</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-top:4px;">
      ${qrPaymentBoxHtml}
      <table style="border-collapse:collapse;font-size:12px;min-width:220px;margin-left:auto;">
        <tr>
          <td style="padding:3px 8px;text-align:right;font-weight:700;color:#334155;">รวมเงิน</td>
          <td style="padding:3px 8px;text-align:right;font-weight:700;border:1px solid #94a3b8;min-width:95px;">${totalBillAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        </tr>
        ${totalDiscount > 0 ? `
        <tr>
          <td style="padding:3px 8px;text-align:right;font-weight:700;color:#dc2626;">ส่วนลด</td>
          <td style="padding:3px 8px;text-align:right;font-weight:700;color:#dc2626;border:1px solid #94a3b8;">-${totalDiscount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        </tr>` : ''}
        <tr>
          <td style="padding:3px 8px;text-align:right;font-weight:700;color:#0f766e;">เงินมัดจำ</td>
          <td style="padding:3px 8px;text-align:right;font-weight:700;color:#0f766e;border:1px solid #94a3b8;">${paidAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        </tr>
        <tr style="background:#fef2f2;">
          <td style="padding:4px 8px;text-align:right;font-weight:800;color:#dc2626;">ค้างชำระ</td>
          <td style="padding:4px 8px;text-align:right;font-weight:800;color:#dc2626;border:1px solid #94a3b8;font-size:13px;">${balanceDue.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
        </tr>
      </table>
    </div>

    <div class="remark-box" style="font-size:11px;line-height:1.35;margin-top:5px;">
      <b>หมายเหตุ:</b> เข้าพักวันที่ ${formatThaiDateBE(first.check_in_date)} ออกวันที่ ${formatThaiDateBE(first.check_out_date)} รวมพัก ${first.nights || 1} คืน${keyDepositNote}
    </div>

    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:8px;padding:0 6px;">
      <div style="font-size:11.5px;color:#475569;font-style:italic;padding-bottom:4px;">
        ขอขอบพระคุณที่ใช้บริการ ${settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท'}
      </div>
      <div class="sign-box" style="min-width:200px;font-size:11.5px;">
        <div class="sign-line" style="margin-top:20px;">(${first.staff_name || 'เจ้าหน้าที่'})</div>
        <div>ผู้รับจอง / ผู้ออกเอกสาร</div>
      </div>
    </div>
  `;

  openCleanPrintWindow(bookingBodyHtml, rows.length);
}

// 2. พิมพ์ใบลงทะเบียนเข้าพักรายบุคคล (แบบ ร.ร. 3) หัวบิลโลโก้+ที่อยู่ + ขยายตัวหนังสือลูกค้าให้อ่านสบายตา (A6 แนวตั้ง ชิดบนซ้าย)
function printRegistrationRr3Single(bill, settings) {
  const resortNameTh = settings.resort_name_th || 'วรรณา การ์เด้น รีสอร์ท';
  const resortNameEn = settings.resort_name_en || 'WANNA GARDEN RESORT';
  const billLogoSrc = settings.resort_bill_logo_data || settings.resort_logo_data || '';
  const logoHtml = billLogoSrc
    ? `<img src="${billLogoSrc}" style="width:44px;height:44px;object-fit:contain;border-radius:8px;flex-shrink:0;" />`
    : '';

  const checkInTime = bill.created_at ? formatTime24Only(bill.created_at) : formatTime24Only(new Date());
  const dot = (val, widthPx = 110) => val
    ? `<span style="border-bottom:1px dotted #334155;padding:0 4px;font-weight:700;color:#0f172a;">${val}</span>`
    : `<span style="display:inline-block;border-bottom:1px dotted #475569;width:${widthPx}px;">&nbsp;</span>`;

  const bodyHtml = `
    <div style="display:flex;align-items:center;gap:8px;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin-bottom:4px;">
      ${logoHtml}
      <div style="flex:1;min-width:0;">
        <div style="font-size:12.5px;font-weight:700;color:#0f766e;line-height:1.15;">${resortNameTh}</div>
        <div style="font-size:9px;font-weight:700;color:#475569;letter-spacing:0.3px;">${resortNameEn}</div>
        <div style="font-size:9px;color:#334155;line-height:1.2;margin-top:1px;">${settings.resort_address || ''}</div>
        <div style="font-size:9px;color:#334155;">โทร: ${settings.resort_phone || '-'}</div>
      </div>
    </div>

    <div style="border-bottom:1.5px solid #1e293b;padding-bottom:3px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;">
      <div style="font-size:12.5px;font-weight:700;color:#0f172a;">ใบทะเบียนผู้เข้าพัก (แบบ ร.ร. 3)</div>
      <div style="text-align:right;font-size:10px;line-height:1.2;">
        <div><b>ห้องพัก</b> <span style="font-size:12.5px;font-weight:700;color:#0f766e;">${bill.room_code || '....'}</span></div>
        <div><b>เลขที่</b> ${bill.doc_number || '..............'}</div>
      </div>
    </div>

    <div style="font-size:12px;line-height:2.5;color:#1e293b;">
      <div>ชื่อผู้เข้าพัก ${dot(bill.customer_name, 240)}</div>
      <div>เลขบัตร ปชช./Passport ${dot(bill.customer_tax_id, 170)}</div>
      <div>สัญชาติ ${dot(bill.nationality || 'ไทย', 60)} อาชีพ ${dot(bill.occupation, 150)}</div>
      <div>ที่อยู่ ${dot(bill.customer_address, 300)}</div>
	  ${!bill.customer_address ? `<div style="border-bottom:1px dotted #475569;height:20px;margin-bottom:2px;"></div>` : ''}
      <div>เบอร์โทร ${dot(bill.customer_phone, 100)} ทะเบียนรถ ${dot(bill.vehicle_plate, 85)}</div>
      <div>มาจาก ${dot(bill.coming_from, 100)} ไปที่ไหน ${dot(bill.going_to, 100)}</div>
      <div>เข้าพัก ${dot(formatThaiDateBE(bill.check_in_date), 100)} เวลา ${dot(checkInTime, 50)}</div>
      <div>วันออก ${dot(formatThaiDateBE(bill.check_out_date), 100)} (${bill.nights || 1} คืน)</div>
    </div>

    <div style="display:flex;justify-content:space-between;margin-top:16px;padding:0 4px;font-size:11.5px;text-align:center;">
      <div>
        <div style="border-bottom:1px dotted #334155;width:135px;margin:0 auto 2px auto;height:15px;"></div>
        <div>ลงนามผู้เข้าพัก</div>
        <div style="color:#475569;">(${bill.customer_name || '.................................'})</div>
      </div>
      <div>
        <div style="border-bottom:1px dotted #334155;width:135px;margin:0 auto 2px auto;height:15px;"></div>
        <div>ลงนามผู้จัดการ / เจ้าหน้าที่</div>
        <div style="color:#475569;">(${bill.staff_name || '.................................'})</div>
      </div>
    </div>
  `;

  openCleanPrintWindow(bodyHtml, 1, 'a6-top-left');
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
