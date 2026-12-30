// ================= โมดูลรายงานผู้บริหารระดับสูง (CEO DASHBOARD - แยกไฟล์อิสระ) =================

function getCeoBusinessDateIso(dateObj = new Date()) {
  const shifted = new Date(dateObj.getTime() - 6 * 60 * 60 * 1000);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}-${String(shifted.getDate()).padStart(2, '0')}`;
}

function getThaiHolidayName(year, month, day) {
  const mmdd = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const ymd = `${year}-${mmdd}`;
  const fixedHolidays = {
    '01-01': 'วันขึ้นปีใหม่', '04-06': 'วันจักรี',
    '04-13': 'วันสงกรานต์', '04-14': 'วันสงกรานต์', '04-15': 'วันสงกรานต์',
    '05-01': 'วันแรงงานแห่งชาติ', '05-04': 'วันฉัตรมงคล',
    '06-03': 'วันเฉลิมฯ พระบรมราชินี', '07-28': 'วันเฉลิมฯ รัชกาลที่ 10',
    '08-12': 'วันแม่แห่งชาติ', '10-13': 'วันนวมินทรมหาราช',
    '10-23': 'วันปิยมหาราช', '12-05': 'วันพ่อแห่งชาติ',
    '12-10': 'วันรัฐธรรมนูญ', '12-31': 'วันสิ้นปี'
  };
  if (fixedHolidays[mmdd]) return fixedHolidays[mmdd];

  const lunarHolidays = {
    '2025-02-12': 'วันมาฆบูชา', '2025-05-11': 'วันวิสาขบูชา', '2025-07-10': 'วันอาสาฬหบูชา', '2025-07-11': 'วันเข้าพรรษา',
    '2026-03-03': 'วันมาฆบูชา', '2026-05-31': 'วันวิสาขบูชา', '2026-07-29': 'วันอาสาฬหบูชา', '2026-07-30': 'วันเข้าพรรษา',
    '2027-02-21': 'วันมาฆบูชา', '2027-05-20': 'วันวิสาขบูชา', '2027-07-18': 'วันอาสาฬหบูชา', '2027-07-19': 'วันเข้าพรรษา',
    '2028-02-10': 'วันมาฆบูชา', '2028-05-08': 'วันวิสาขบูชา', '2028-07-06': 'วันอาสาฬหบูชา', '2028-07-07': 'วันเข้าพรรษา',
    '2029-02-27': 'วันมาฆบูชา', '2029-05-27': 'วันวิสาขบูชา', '2029-07-25': 'วันอาสาฬหบูชา', '2029-07-26': 'วันเข้าพรรษา',
    '2030-02-17': 'วันมาฆบูชา', '2030-05-16': 'วันวิสาขบูชา', '2030-07-14': 'วันอาสาฬหบูชา', '2030-07-15': 'วันเข้าพรรษา'
  };
  return lunarHolidays[ymd] || null;
}

function resolvePeriodRange(period, dayVal, monthVal, yearVal) {
  const monthNames = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  if (period === 'MONTH') {
    const y = Number(yearVal);
    const m = Number(monthVal);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      startDate: `${y}-${String(m).padStart(2, '0')}-01`,
      endDate: `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
      label: `เดือน${monthNames[m - 1]} พ.ศ. ${y + 543}`
    };
  }
  if (period === 'YEAR') {
    const y = Number(yearVal);
    return {
      startDate: `${y}-01-01`,
      endDate: `${y}-12-31`,
      label: `ประจำปี พ.ศ. ${y + 543}`
    };
  }
  return {
    startDate: dayVal,
    endDate: dayVal,
    label: `วันที่ ${formatThaiDateBE(dayVal)}`
  };
}

// ฟังก์ชันหลักเปิดหน้า CEO Dashboard (4 แท็บย่อยในหน้าเดียว)
async function renderCeoReportTab(area) {
  const role = String((currentUser && currentUser.role) || '').trim().toUpperCase();
  if (role !== 'CEO') {
    area.innerHTML = `<div style="padding:20px;color:#dc2626;font-weight:700;">คุณไม่มีสิทธิ์เข้าถึงรายงานผู้บริหาร (สำหรับ CEO เท่านั้น)</div>`;
    return;
  }

  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
      <div>
        <h2 style="margin:0;color:#064e3b;">📊 แดชบอร์ดผู้บริหารระดับสูง (CEO Executive Dashboard)</h2>
        <div style="font-size:12px;color:#64748b;">วิเคราะห์รายได้รายโซน/ห้องพัก กราฟแนวโน้ม หนี้ค้างชำระ และตรวจสอบส่วนลดรายบุคคล</div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;background:#e2e8f0;padding:5px;border-radius:10px;">
        <button type="button" class="ceo-subtab-btn btn-primary" data-sub="ZONE" style="padding:7px 14px;font-size:12.5px;">1. รายได้แยกโซน & ห้องพัก</button>
        <button type="button" class="ceo-subtab-btn btn-secondary" data-sub="CHART" style="padding:7px 14px;font-size:12.5px;">2. กราฟวิเคราะห์ & เทียบปี</button>
        <button type="button" class="ceo-subtab-btn btn-secondary" data-sub="UNPAID" style="padding:7px 14px;font-size:12.5px;">3. ยอดค้างชำระ (หนี้คงค้าง)</button>
        <button type="button" class="ceo-subtab-btn btn-secondary" data-sub="DISCOUNT" style="padding:7px 14px;font-size:12.5px;">4. ตรวจสอบส่วนลดรายบุคคล</button>
      </div>
    </div>
    <div id="ceo-subtab-container"></div>
  `;

  const container = document.getElementById('ceo-subtab-container');
  const subBtns = area.querySelectorAll('.ceo-subtab-btn');

  async function switchCeoSubTab(subKey) {
    subBtns.forEach(b => {
      const active = b.dataset.sub === subKey;
      b.classList.toggle('btn-primary', active);
      b.classList.toggle('btn-secondary', !active);
    });
    if (subKey === 'ZONE') return renderCeoZoneSubTab(container);
    if (subKey === 'CHART') return renderCeoChartSubTab(container);
    if (subKey === 'UNPAID') return renderCeoUnpaidSubTab(container);
    if (subKey === 'DISCOUNT') return renderCeoDiscountSubTab(container);
  }

  subBtns.forEach(b => b.addEventListener('click', () => switchCeoSubTab(b.dataset.sub)));
  await switchCeoSubTab('ZONE');
}

// =========================================================================
// แท็บย่อย 1: สรุปรายได้แยกโซน (คลิกดูรายห้องในโซน + ห้องสูงสุด/ต่ำสุดในโซน)
// =========================================================================
async function renderCeoZoneSubTab(box) {
  const now = new Date();
  const todayStr = getCeoBusinessDateIso();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const monthNames = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const monthOpts = monthNames.map((m, i) => `<option value="${i + 1}" ${i + 1 === curMonth ? 'selected' : ''}>${m}</option>`).join('');
  const yearOpts = Array.from({ length: 6 }, (_, i) => curYear - i).map(y => `<option value="${y}">${y + 543} (${y})</option>`).join('');

  box.innerHTML = `
    <div class="card-box" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
      <div style="font-weight:800;color:#0f766e;">เลือกช่วงเวลาวิเคราะห์รายได้โซนและห้องพัก:</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <select id="z-period" style="padding:6px 10px;border:1.5px solid #0f766e;border-radius:6px;font-weight:700;">
          <option value="DAY">รายวัน (เลือกวันที่)</option>
          <option value="MONTH" selected>รายเดือน (ทั้งเดือน)</option>
          <option value="YEAR">รายปี (ทั้งปี)</option>
        </select>
        <input type="date" id="z-day" value="${todayStr}" class="hidden" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;" />
        <select id="z-month" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;">${monthOpts}</select>
        <select id="z-year" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;">${yearOpts}</select>
        <button type="button" id="z-btn-load" class="btn-primary" style="padding:6px 16px;">แสดงรายงาน</button>
      </div>
    </div>
    <div id="z-result-area"></div>
  `;

  const pSel = document.getElementById('z-period');
  pSel.addEventListener('change', () => {
    document.getElementById('z-day').classList.toggle('hidden', pSel.value !== 'DAY');
    document.getElementById('z-month').classList.toggle('hidden', pSel.value !== 'MONTH');
    document.getElementById('z-year').classList.toggle('hidden', pSel.value === 'DAY');
  });

  async function loadZoneData() {
    const period = pSel.value;
    const { startDate, endDate, label } = resolvePeriodRange(
      period,
      document.getElementById('z-day').value,
      document.getElementById('z-month').value,
      document.getElementById('z-year').value
    );

    const data = await window.wnApi.getCeoReport({ startDate, endDate });
    const { summary = {}, byRoom = [] } = data || {};
    const totalRev = Number(summary.total_revenue || 0);
    const totalRooms = Number(summary.total_rooms || byRoom.length || 1);
    const daysInPeriod = Number(summary.days_span || 1);

    let avgTitle = 'รายได้เฉลี่ยต่อห้อง (วันนั้น)';
    let avgVal = totalRooms > 0 ? totalRev / totalRooms : 0;
    let avgUnit = 'บาท / ห้อง';
    if (period === 'MONTH') {
      avgTitle = 'รายได้เฉลี่ยต่อวัน (ในเดือนนี้)';
      avgVal = daysInPeriod > 0 ? totalRev / daysInPeriod : 0;
      avgUnit = 'บาท / วัน';
    } else if (period === 'YEAR') {
      avgTitle = 'รายได้เฉลี่ยต่อเดือน (ในปีนี้)';
      avgVal = totalRev / 12;
      avgUnit = 'บาท / เดือน';
    }

    const zoneMap = {};
    byRoom.forEach(r => {
      const zName = r.zone || 'ไม่ระบุโซน';
      if (!zoneMap[zName]) zoneMap[zName] = { zone: zName, rooms: [], overnight: 0, short: 0, stays: 0, revenue: 0 };
      zoneMap[zName].rooms.push(r);
      zoneMap[zName].overnight += Number(r.overnight_count || 0);
      zoneMap[zName].short += Number(r.short_count || 0);
      zoneMap[zName].stays += Number(r.stay_count || 0);
      zoneMap[zName].revenue += Number(r.room_revenue || 0);
    });

    const zoneList = Object.values(zoneMap).sort((a, b) => b.revenue - a.revenue);
    const topZone = zoneList.length > 0 && zoneList[0].revenue > 0 ? zoneList[0] : null;
    const sortedAllRooms = [...byRoom].sort((a, b) => Number(b.room_revenue || 0) - Number(a.room_revenue || 0));
    const topRoomAll = sortedAllRooms.length > 0 && Number(sortedAllRooms[0].room_revenue || 0) > 0 ? sortedAllRooms[0] : null;

    const zoneRowsHtml = zoneList.map((z, idx) => {
      const rCount = z.rooms.length || 1;
      const avgPerRoomInZone = z.revenue / rCount;
      const isTopZ = topZone && z.zone === topZone.zone;
      return `
        <tr style="border-bottom:1px solid #e2e8f0;${isTopZ ? 'background:#fefce8;' : ''}">
          <td style="padding:10px;">
            <b>${z.zone}</b> (${rCount} ห้อง)
            ${isTopZ ? '<span style="background:#f59e0b;color:#fff;padding:2px 7px;border-radius:10px;font-size:10.5px;font-weight:800;margin-left:4px;">🏆 โซนรายได้สูงสุด</span>' : ''}
          </td>
          <td style="padding:10px;text-align:center;">${z.overnight} คืน / ${z.short} รอบ</td>
          <td style="padding:10px;text-align:center;"><b>${z.stays} ครั้ง</b></td>
          <td style="padding:10px;text-align:right;color:#0369a1;font-weight:700;">${avgPerRoomInZone.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿/ห้อง</td>
          <td style="padding:10px;text-align:right;font-weight:800;color:#0f766e;font-size:14px;">${z.revenue.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</td>
          <td style="padding:10px;text-align:center;">
            <button type="button" class="btn-primary btn-inspect-zone" data-zidx="${idx}" style="padding:5px 12px;font-size:12px;">🔍 เจาะดูรายห้องในโซน</button>
          </td>
        </tr>
      `;
    }).join('');

    document.getElementById('z-result-area').innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:12px;margin-bottom:16px;">
        <div class="card-box" style="border-left:5px solid #0f766e;">
          <div style="font-size:12px;color:#64748b;">รายได้รวม (${label})</div>
          <div style="font-size:21px;font-weight:900;color:#0f766e;margin-top:4px;">${totalRev.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</div>
          <div style="font-size:11px;color:#475569;">เงินสด ${Number(summary.total_cash || 0).toLocaleString()}฿ | โอน ${Number(summary.total_transfer || 0).toLocaleString()}฿</div>
        </div>

        <div class="card-box" style="border-left:5px solid #0284c7;background:#f0f9ff;">
          <div style="font-size:12px;font-weight:700;color:#0369a1;">${avgTitle}</div>
          <div style="font-size:21px;font-weight:900;color:#075985;margin-top:4px;">${avgVal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</div>
          <div style="font-size:11px;color:#475569;">หน่วย: <b>${avgUnit}</b></div>
        </div>

        <div class="card-box" style="border-left:5px solid #f59e0b;background:#fffbeb;">
          <div style="font-size:12px;font-weight:700;color:#b45309;">🏆 โซนที่ทำรายได้สูงสุด</div>
          <div style="font-size:19px;font-weight:900;color:#92400e;margin-top:4px;">
            ${topZone ? `${topZone.zone} (${topZone.revenue.toLocaleString()}฿)` : 'ยังไม่มีข้อมูล'}
          </div>
          <div style="font-size:11px;color:#475569;">อัตราเข้าพักรวม: <b>${Number(summary.occupancy_rate || 0).toFixed(1)}%</b></div>
        </div>

        <div class="card-box" style="border-left:5px solid #16a34a;background:#f0fdf4;">
          <div style="font-size:12px;font-weight:700;color:#166534;">🏆 ห้องที่ทำรายได้สูงสุด</div>
          <div style="font-size:19px;font-weight:900;color:#14532d;margin-top:4px;">
            ${topRoomAll ? `ห้อง ${topRoomAll.room_code} (${Number(topRoomAll.room_revenue).toLocaleString()}฿)` : 'ยังไม่มีข้อมูล'}
          </div>
          <div style="font-size:11px;color:#475569;">${topRoomAll ? `อยู่โซน: ${topRoomAll.zone}` : ''}</div>
        </div>
      </div>

      <div class="card-box">
        <div class="section-heading">ตารางสรุปรายได้แยกตามโซน (${label}) — กดปุ่ม "เจาะดูรายห้อง" เพื่อวิเคราะห์แต่ละห้อง</div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
              <th style="padding:9px;text-align:left;">ชื่อโซน / อาคาร</th>
              <th style="padding:9px;text-align:center;">ค้างคืน / ชั่วคราว</th>
              <th style="padding:9px;text-align:center;">รวมเข้าพัก</th>
              <th style="padding:9px;text-align:right;">ค่าเฉลี่ยต่อห้องในโซน</th>
              <th style="padding:9px;text-align:right;">รายได้รวมของโซน</th>
              <th style="padding:9px;text-align:center;width:170px;">ดูรายละเอียด</th>
            </tr>
          </thead>
          <tbody>${zoneRowsHtml}</tbody>
        </table>
      </div>
    `;

    document.querySelectorAll('.btn-inspect-zone').forEach(btn => {
      btn.addEventListener('click', () => {
        const zObj = zoneList[Number(btn.dataset.zidx)];
        if (!zObj) return;

        const rSorted = [...zObj.rooms].sort((a, b) => Number(b.room_revenue || 0) - Number(a.room_revenue || 0));
        const rCount = rSorted.length || 1;
        const zoneAvg = zObj.revenue / rCount;
        const bestRoom = rSorted[0];
        const worstRoom = rSorted[rSorted.length - 1];

        const rRows = rSorted.map(rm => {
          const rev = Number(rm.room_revenue || 0);
          const isBest = bestRoom && rm.room_code === bestRoom.room_code && rev > 0;
          const isWorst = worstRoom && rm.room_code === worstRoom.room_code && rSorted.length > 1;
          const badge = isBest
            ? `<span style="background:#dcfce7;color:#166534;padding:2px 7px;border-radius:8px;font-size:11px;font-weight:800;">🏆 สูงสุดในโซน</span>`
            : (isWorst ? `<span style="background:#fee2e2;color:#b91c1c;padding:2px 7px;border-radius:8px;font-size:11px;font-weight:800;">⚠️ ต่ำสุดในโซน (ควรตรวจเช็ก)</span>` : '');

          return `
            <tr style="border-bottom:1px solid #e2e8f0;${isWorst ? 'background:#fef2f2;' : (isBest ? 'background:#f0fdf4;' : '')}">
              <td style="padding:8px;"><b>ห้อง ${rm.room_code}</b> ${badge}</td>
              <td style="padding:8px;text-align:center;">${Number(rm.overnight_count || 0)} คืน</td>
              <td style="padding:8px;text-align:center;">${Number(rm.short_count || 0)} รอบ</td>
              <td style="padding:8px;text-align:center;"><b>${rm.stay_count} ครั้ง</b></td>
              <td style="padding:8px;text-align:right;font-weight:800;">${rev.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</td>
            </tr>
          `;
        }).join('');

        const backdrop = document.createElement('div');
        backdrop.className = 'modal-backdrop';
        backdrop.style.zIndex = '99995';
        backdrop.innerHTML = `
          <div class="modal-box" style="max-width:680px;border-top:5px solid #0f766e;">
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;">
              <div>
                <h3 style="margin:0;color:#0f766e;">เจาะลึกรายได้รายห้อง: ${zObj.zone} (มีทั้งหมด ${rCount} ห้อง)</h3>
                <div style="font-size:12px;color:#64748b;">ช่วงเวลา: ${label}</div>
              </div>
              <button type="button" id="z-modal-close" style="border:none;background:none;font-size:22px;cursor:pointer;">&times;</button>
            </div>

            <div style="max-height:45vh;overflow-y:auto;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:12px;">
              <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead>
                  <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
                    <th style="padding:8px;text-align:left;">ห้องพัก</th>
                    <th style="padding:8px;text-align:center;">ค้างคืน</th>
                    <th style="padding:8px;text-align:center;">ชั่วคราว</th>
                    <th style="padding:8px;text-align:center;">รวมเข้าพัก</th>
                    <th style="padding:8px;text-align:right;">รายได้รวม</th>
                  </tr>
                </thead>
                <tbody>${rRows}</tbody>
              </table>
            </div>

            <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #cbd5e1;">
              <div>
                <div style="font-size:11.5px;color:#64748b;">ค่าเฉลี่ยรวมทุกห้องใน ${zObj.zone}</div>
                <div style="font-size:16px;font-weight:900;color:#0369a1;">${zoneAvg.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿/ห้อง</div>
              </div>
              <div>
                <div style="font-size:11.5px;color:#166534;font-weight:700;">🏆 ห้องทำรายได้สูงสุดของโซน</div>
                <div style="font-size:16px;font-weight:900;color:#15803d;">
                  ${bestRoom ? `ห้อง ${bestRoom.room_code} (${Number(bestRoom.room_revenue || 0).toLocaleString()}฿)` : '-'}
                </div>
              </div>
              <div>
                <div style="font-size:11.5px;color:#b91c1c;font-weight:700;">⚠️ ห้องทำรายได้น้อยสุดของโซน</div>
                <div style="font-size:16px;font-weight:900;color:#dc2626;">
                  ${worstRoom ? `ห้อง ${worstRoom.room_code} (${Number(worstRoom.room_revenue || 0).toLocaleString()}฿)` : '-'}
                </div>
              </div>
            </div>
          </div>
        `;
        document.body.appendChild(backdrop);
        backdrop.querySelector('#z-modal-close').addEventListener('click', () => backdrop.remove());
      });
    });
  }

  document.getElementById('z-btn-load').addEventListener('click', loadZoneData);
  await loadZoneData();
}
// =========================================================================
// แท็บย่อย 2: กราฟวิเคราะห์รายได้ (วันศุกร์-เสาร์/วันหยุดไทยสีแดง) + สรุปใต้กราฟ
// =========================================================================
async function renderCeoChartSubTab(box) {
  const curDateObj = new Date();
  const curY = curDateObj.getFullYear();
  const curM = curDateObj.getMonth() + 1;
  const monthNamesFull = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const yearOptions = Array.from({ length: 6 }, (_, i) => curY - i).map(y => `<option value="${y}">${y + 543} (${y})</option>`).join('');
  const monthOptions = monthNamesFull.map((name, idx) => `<option value="${idx + 1}" ${idx + 1 === curM ? 'selected' : ''}>${name}</option>`).join('');

  box.innerHTML = `
    <div class="card-box" style="border-top:4px solid #0f766e;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
        <div>
          <h3 style="margin:0;color:#0f766e;">📈 กราฟวิเคราะห์แนวโน้มรายได้ & สัดส่วนบริการเสริม</h3>
          <div style="font-size:12px;color:#64748b;">แท่งสีแดง = วันศุกร์-เสาร์ และวันหยุดนักขัตฤกษ์ไทย | แท่งสีเขียว = วันธรรมดา</div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <select id="ceo-chart-mode" style="padding:6px 10px;border:1.5px solid #0f766e;border-radius:6px;font-weight:700;font-size:12.5px;">
            <option value="MONTHLY">1. รายได้รายวันในเดือน (วันที่ 1 - 31)</option>
            <option value="YEARLY">2. รายได้รายเดือนทั้งปี (ม.ค. - ธ.ค.)</option>
            <option value="COMPARE">3. เปรียบเทียบย้อนหลังหลายปี (2 - 5 ปี)</option>
          </select>
          <select id="ceo-chart-month" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px;">${monthOptions}</select>
          <select id="ceo-chart-year" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px;">${yearOptions}</select>
          <select id="ceo-compare-years" class="hidden" style="padding:6px 10px;border:1.5px solid #0284c7;border-radius:6px;font-weight:700;font-size:12.5px;">
            <option value="2">เทียบย้อนหลัง 2 ปี</option>
            <option value="3" selected>เทียบย้อนหลัง 3 ปี</option>
            <option value="4">เทียบย้อนหลัง 4 ปี</option>
            <option value="5">เทียบย้อนหลัง 5 ปี</option>
          </select>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1.65fr 0.85fr;gap:16px;align-items:start;">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px;">
          <div style="display:flex;justify-content:flex-end;margin-bottom:6px;">
            <button type="button" id="btn-zoom-main-chart" class="btn-secondary" style="padding:4px 10px;font-size:11.5px;font-weight:700;">🔍 ขยายเต็มจอ</button>
          </div>
          <div id="ceo-main-chart-box" style="overflow-x:auto;"></div>
          <div id="ceo-chart-bottom-summary" style="margin-top:12px;"></div>
        </div>

        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px;">
          <div style="display:flex;justify-content:flex-end;margin-bottom:6px;">
            <button type="button" id="btn-zoom-pie-chart" class="btn-secondary" style="padding:4px 10px;font-size:11.5px;font-weight:700;">🔍 ขยายเต็มจอ</button>
          </div>
          <div id="ceo-addon-pie-box"></div>
        </div>
      </div>
    </div>
  `;

  function openZoom(title, htmlContent) {
    let zoomPct = 100;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.style.cssText = 'z-index:99998;background:rgba(15,23,42,0.75);padding:14px;';
    backdrop.innerHTML = `
      <div class="modal-box" style="width:96vw;max-width:1500px;height:90vh;display:flex;flex-direction:column;padding:16px;border-top:5px solid #0f766e;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #cbd5e1;padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;color:#0f766e;">${title}</h3>
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" id="zm-out" class="btn-secondary" style="padding:5px 12px;font-weight:800;">➖ ย่อ</button>
            <span id="zm-lbl" style="font-size:13px;font-weight:800;min-width:52px;text-align:center;">100%</span>
            <button type="button" id="zm-in" class="btn-secondary" style="padding:5px 12px;font-weight:800;">➕ ขยาย</button>
            <button type="button" id="zm-cls" class="btn-danger" style="padding:5px 14px;font-weight:700;">ปิดหน้าต่าง</button>
          </div>
        </div>
        <div style="flex:1;overflow:auto;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;">
          <div id="zm-tgt" style="width:100%;transition:width 0.15s ease;">${htmlContent}</div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    const tgt = backdrop.querySelector('#zm-tgt');
    const lbl = backdrop.querySelector('#zm-lbl');
    backdrop.querySelector('#zm-in').addEventListener('click', () => { zoomPct = Math.min(220, zoomPct + 20); tgt.style.width = `${zoomPct}%`; lbl.textContent = `${zoomPct}%`; });
    backdrop.querySelector('#zm-out').addEventListener('click', () => { zoomPct = Math.max(80, zoomPct - 20); tgt.style.width = `${zoomPct}%`; lbl.textContent = `${zoomPct}%`; });
    backdrop.querySelector('#zm-cls').addEventListener('click', () => backdrop.remove());
  }

  document.getElementById('btn-zoom-main-chart').addEventListener('click', () => openZoom('กราฟวิเคราะห์รายได้ (ขยายเต็มจอ)', document.getElementById('ceo-main-chart-box').innerHTML));
  document.getElementById('btn-zoom-pie-chart').addEventListener('click', () => openZoom('สัดส่วนบริการเสริม 100% (ขยายเต็มจอ)', document.getElementById('ceo-addon-pie-box').innerHTML));

  async function drawCharts() {
    const mode = document.getElementById('ceo-chart-mode').value;
    const month = Number(document.getElementById('ceo-chart-month').value);
    const year = Number(document.getElementById('ceo-chart-year').value);
    const compareYears = Number(document.getElementById('ceo-compare-years').value);

    document.getElementById('ceo-chart-month').classList.toggle('hidden', mode !== 'MONTHLY');
    document.getElementById('ceo-compare-years').classList.toggle('hidden', mode !== 'COMPARE');

    const res = await window.wnApi.getCeoAnalytics({ mode, year, month, compareYears });
    const { stackedSeries = [], yearlyCompare = [], addonRows = [] } = res || {};

    const { startDate, endDate } = resolvePeriodRange(mode === 'MONTHLY' ? 'MONTH' : 'YEAR', '', month, year);
    const repData = await window.wnApi.getCeoReport({ startDate, endDate });
    const sortedR = [...(repData?.byRoom || [])].sort((a, b) => Number(b.room_revenue || 0) - Number(a.room_revenue || 0));
    const bestRoom = sortedR.length > 0 && Number(sortedR[0].room_revenue || 0) > 0 ? sortedR[0] : null;

    const mainBox = document.getElementById('ceo-main-chart-box');
    const bottomSummary = document.getElementById('ceo-chart-bottom-summary');
    const pieBox = document.getElementById('ceo-addon-pie-box');

    if (mode === 'COMPARE') {
      const mShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
      const yrColors = ['#94a3b8', '#38bdf8', '#f59e0b', '#8b5cf6', '#0f766e'];
      const maxVal = Math.max(1000, ...yearlyCompare.flatMap(y => y.months));
      const svgW = 760, svgH = 260, padL = 55, padB = 30, padT = 22, chartH = svgH - padB - padT;
      const groupW = (svgW - padL - 20) / 12;
      const barW = Math.min(16, (groupW - 8) / yearlyCompare.length);

      let barsSvg = '';
      for (let m = 0; m < 12; m++) {
        const gx = padL + m * groupW + 4;
        yearlyCompare.forEach((yc, yIdx) => {
          const val = yc.months[m] || 0;
          const bh = (val / maxVal) * chartH;
          const bx = gx + yIdx * (barW + 2);
          const by = padT + chartH - bh;
          barsSvg += `<rect x="${bx}" y="${by}" width="${barW}" height="${bh}" fill="${yrColors[yIdx % yrColors.length]}" rx="2"><title>ปี ${yc.yearBE} ${mShort[m]}: ${val.toLocaleString()} บาท</title></rect>`;
        });
        barsSvg += `<text x="${gx + (groupW / 2) - 4}" y="${svgH - 10}" font-size="11" text-anchor="middle" fill="#475569">${mShort[m]}</text>`;
      }

      mainBox.innerHTML = `
        <div style="font-size:13.5px;font-weight:800;color:#1e293b;margin-bottom:8px;">เปรียบเทียบรายได้รายเดือนย้อนหลัง ${yearlyCompare.length} ปี</div>
        <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%;height:auto;background:#fff;border-radius:6px;border:1px solid #e2e8f0;">
          <line x1="${padL}" y1="${padT + chartH}" x2="${svgW - 10}" y2="${padT + chartH}" stroke="#cbd5e1" />
          ${barsSvg}
        </svg>
      `;

      bottomSummary.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(${yearlyCompare.length}, 1fr);gap:8px;">
          ${yearlyCompare.map((yc, idx) => {
            const prev = idx > 0 ? yearlyCompare[idx - 1].yearTotal : 0;
            let badge = '';
            if (idx > 0 && prev > 0) {
              const pct = ((yc.yearTotal - prev) / prev) * 100;
              badge = `<span style="font-size:11px;font-weight:800;color:${pct >= 0 ? '#166534' : '#dc2626'};"> (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)</span>`;
            }
            return `
              <div style="background:#fff;border:1px solid #cbd5e1;border-left:4px solid ${yrColors[idx % yrColors.length]};padding:8px 10px;border-radius:6px;">
                <div style="font-size:11.5px;color:#64748b;">ปี พ.ศ. ${yc.yearBE} (เฉลี่ย ${(yc.yearTotal / 12).toLocaleString('th-TH', { maximumFractionDigits: 0 })}฿/เดือน)</div>
                <div style="font-size:15px;font-weight:800;color:#1e293b;">${yc.yearTotal.toLocaleString()} ฿${badge}</div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else {
      const maxTotal = Math.max(1000, ...stackedSeries.map(s => s.total));
      const count = stackedSeries.length;
      const svgW = Math.max(760, count * 34 + 70);
      const svgH = 275, padL = 50, padB = 34, padT = 26, chartH = svgH - padB - padT;
      const slotW = (svgW - padL - 15) / count;
      const barW = Math.min(26, slotW - 6);
      const dayThaiShort = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

      let barsSvg = '';
      let weekendHolidaySum = 0;
      let weekdaySum = 0;

      stackedSeries.forEach((item, sIdx) => {
        const bx = padL + sIdx * slotW + (slotW - barW) / 2;
        const val = Number(item.total || 0);
        const bh = (val / maxTotal) * chartH;
        const by = padT + chartH - bh;

        let isRed = false, subLbl = '', tip = '';
        if (mode === 'MONTHLY') {
          const dNum = Number(item.label);
          const dow = new Date(year, month - 1, dNum).getDay();
          const hName = getThaiHolidayName(year, month, dNum);
          isRed = (dow === 5 || dow === 6 || Boolean(hName));
          subLbl = dayThaiShort[dow];
          tip = hName ? ` (${hName})` : (dow === 5 || dow === 6 ? ` (คืนวัน${dayThaiShort[dow]})` : '');
          if (isRed) weekendHolidaySum += val; else weekdaySum += val;
        }

        const fillCol = isRed ? '#dc2626' : '#0f766e';
        const lblCol = isRed ? '#dc2626' : '#475569';

        if (val > 0) {
          barsSvg += `<rect x="${bx}" y="${by}" width="${barW}" height="${bh}" fill="${fillCol}" rx="3"><title>${mode === 'MONTHLY' ? 'วันที่ ' + item.label + tip : item.label}: ${val.toLocaleString()} บาท</title></rect>`;
          barsSvg += `<text x="${bx + barW / 2}" y="${by - 5}" font-size="9.5" font-weight="800" text-anchor="middle" fill="${fillCol}">${val.toLocaleString()}</text>`;
        }
        barsSvg += `<text x="${bx + barW / 2}" y="${svgH - 16}" font-size="10.5" font-weight="800" text-anchor="middle" fill="${lblCol}">${item.label}</text>`;
        if (subLbl) barsSvg += `<text x="${bx + barW / 2}" y="${svgH - 5}" font-size="9" font-weight="700" text-anchor="middle" fill="${lblCol}">${subLbl}</text>`;
      });

      const periodSum = stackedSeries.reduce((s, x) => s + Number(x.total || 0), 0);
      const periodAvg = count > 0 ? periodSum / count : 0;
      const avgUnitTxt = mode === 'MONTHLY' ? 'บาท / วัน' : 'บาท / เดือน';

      mainBox.innerHTML = `
        <div style="font-size:13.5px;font-weight:800;color:#1e293b;margin-bottom:6px;">
          ${mode === 'MONTHLY' ? `รายได้รายวัน — เดือน${monthNamesFull[month - 1]} ${year + 543}` : `รายได้รายเดือน (12 เดือน) — ปี ${year + 543}`}
        </div>
        <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%;min-width:${svgW}px;height:auto;background:#fff;border-radius:6px;border:1px solid #e2e8f0;">
          <line x1="${padL}" y1="${padT + chartH}" x2="${svgW - 10}" y2="${padT + chartH}" stroke="#cbd5e1" />
          ${barsSvg}
        </svg>
      `;

      bottomSummary.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;background:#fff;padding:10px 12px;border-radius:8px;border:1px solid #cbd5e1;">
          <div>
            <div style="font-size:11.5px;color:#64748b;">รายได้รวมช่วงที่เลือก</div>
            <div style="font-size:16px;font-weight:900;color:#0f766e;">${periodSum.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</div>
            ${mode === 'MONTHLY' ? `<div style="font-size:10.5px;color:#dc2626;">ศุกร์-เสาร์/หยุด: ${weekendHolidaySum.toLocaleString()}฿ | ธรรมดา: ${weekdaySum.toLocaleString()}฿</div>` : ''}
          </div>
          <div>
            <div style="font-size:11.5px;color:#0369a1;font-weight:700;">รายได้เฉลี่ยของช่วงที่เลือก</div>
            <div style="font-size:16px;font-weight:900;color:#0284c7;">${periodAvg.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ${avgUnitTxt}</div>
          </div>
          <div>
            <div style="font-size:11.5px;color:#b45309;font-weight:700;">🏆 ห้องที่ทำรายได้สูงสุดในช่วงนี้</div>
            <div style="font-size:16px;font-weight:900;color:#92400e;">
              ${bestRoom ? `ห้อง ${bestRoom.room_code} (${Number(bestRoom.room_revenue).toLocaleString()}฿)` : 'ยังไม่มีข้อมูล'}
            </div>
          </div>
        </div>
      `;
    }

    const addonTotalSum = addonRows.reduce((s, a) => s + Number(a.total_amount || 0), 0);
    const pieColors = ['#0f766e', '#f97316', '#0ea5e9', '#a855f7', '#eab308', '#ec4899'];
    if (addonTotalSum <= 0) {
      pieBox.innerHTML = `
        <div style="font-size:13.5px;font-weight:800;color:#1e293b;margin-bottom:8px;">สัดส่วนรายได้บริการเสริม (100%)</div>
        <div style="padding:30px 10px;text-align:center;color:#64748b;font-size:12.5px;background:#fff;border-radius:6px;border:1px solid #e2e8f0;">
          ยังไม่มีรายการบริการเสริมในช่วงเวลาที่เลือก
        </div>
      `;
    } else {
      let accPct = 0;
      const gradParts = [];
      const tableRows = addonRows.map((a, idx) => {
        const amt = Number(a.total_amount || 0);
        const pct = (amt / addonTotalSum) * 100;
        const col = pieColors[idx % pieColors.length];
        gradParts.push(`${col} ${accPct.toFixed(1)}% ${(accPct + pct).toFixed(1)}%`);
        accPct += pct;
        return `
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:5px;"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${col};margin-right:5px;"></span>${a.item_name}</td>
            <td style="padding:5px;text-align:center;">${a.tx_count}</td>
            <td style="padding:5px;text-align:right;font-weight:700;">${pct.toFixed(1)}%</td>
          </tr>
        `;
      }).join('');

      pieBox.innerHTML = `
        <div style="font-size:13.5px;font-weight:800;color:#1e293b;margin-bottom:8px;">สัดส่วนบริการเสริม (100% ของช่วงที่เลือก)</div>
        <div style="display:flex;flex-direction:column;align-items:center;background:#fff;padding:12px;border-radius:6px;border:1px solid #e2e8f0;">
          <div style="width:140px;height:140px;border-radius:50%;background:conic-gradient(${gradParts.join(', ')});display:flex;align-items:center;justify-content:center;margin-bottom:10px;">
            <div style="width:82px;height:82px;border-radius:50%;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;">
              <span style="font-size:10px;color:#64748b;">รวมเสริม</span>
              <b style="font-size:12.5px;color:#0f766e;">${addonTotalSum.toLocaleString()}฿</b>
            </div>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
            <thead><tr style="background:#f1f5f9;"><th style="padding:5px;text-align:left;">รายการเสริม</th><th style="padding:5px;text-align:center;">ครั้ง</th><th style="padding:5px;text-align:right;">สัดส่วน</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
        </div>
      `;
    }
  }

  ['ceo-chart-mode', 'ceo-chart-month', 'ceo-chart-year', 'ceo-compare-years'].forEach(id => {
    document.getElementById(id).addEventListener('change', drawCharts);
  });
  await drawCharts();
}
// =========================================================================
// แท็บย่อย 3: รายงานยอดค้างชำระ / หนี้คงค้าง (การ์ดยอดสะสม + กรอง วัน/เดือน/ปี)
// =========================================================================
async function renderCeoUnpaidSubTab(box) {
  const now = new Date();
  const todayStr = getCeoBusinessDateIso();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const monthNames = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const monthOpts = monthNames.map((m, i) => `<option value="${i + 1}" ${i + 1 === curMonth ? 'selected' : ''}>${m}</option>`).join('');
  const yearOpts = Array.from({ length: 6 }, (_, i) => curYear - i).map(y => `<option value="${y}">${y + 543} (${y})</option>`).join('');

  box.innerHTML = `
    <div id="u-top-card" style="margin-bottom:14px;"></div>

    <div class="card-box" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
      <div style="font-weight:800;color:#b91c1c;">กรองรายการค้างชำระตามช่วงเวลา:</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <select id="u-period" style="padding:6px 10px;border:1.5px solid #dc2626;border-radius:6px;font-weight:700;">
          <option value="ALL">แสดงยอดค้างสะสมทั้งหมด</option>
          <option value="DAY">เฉพาะรายวัน (เลือกวันที่)</option>
          <option value="MONTH">เฉพาะรายเดือน (ทั้งเดือน)</option>
          <option value="YEAR">เฉพาะรายปี (ทั้งปี)</option>
        </select>
        <input type="date" id="u-day" value="${todayStr}" class="hidden" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;" />
        <select id="u-month" class="hidden" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;">${monthOpts}</select>
        <select id="u-year" class="hidden" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;">${yearOpts}</select>
        <button type="button" id="u-btn-load" class="btn-primary" style="padding:6px 16px;">ค้นหา</button>
      </div>
    </div>

    <div id="u-table-area"></div>
  `;

  const pSel = document.getElementById('u-period');
  pSel.addEventListener('change', () => {
    document.getElementById('u-day').classList.toggle('hidden', pSel.value !== 'DAY');
    document.getElementById('u-month').classList.toggle('hidden', pSel.value !== 'MONTH');
    document.getElementById('u-year').classList.toggle('hidden', pSel.value === 'ALL' || pSel.value === 'DAY');
  });

  async function loadUnpaidData() {
    const data = await window.wnApi.getCeoReport({ startDate: todayStr, endDate: todayStr });
    const allUnpaid = data?.unpaidList || [];
    const totalAllUnpaid = allUnpaid.reduce((s, u) => s + Number(u.balance_due || 0), 0);

    document.getElementById('u-top-card').innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:14px;">
        <div class="card-box" style="border-left:6px solid #dc2626;background:#fef2f2;">
          <div style="font-size:13px;font-weight:700;color:#b91c1c;">💸 ยอดหนี้คงค้างชำระสะสมทั้งหมดในระบบ (ณ ปัจจุบัน)</div>
          <div style="font-size:26px;font-weight:900;color:#991b1b;margin-top:4px;">${totalAllUnpaid.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
          <div style="font-size:12px;color:#7f1d1d;">จำนวนรายการที่ยังไม่ปิดยอด: <b>${allUnpaid.length} รายการ</b></div>
        </div>
        <div class="card-box" style="border-left:6px solid #f59e0b;background:#fffbeb;" id="u-filtered-summary-card"></div>
      </div>
    `;

    const period = pSel.value;
    let filtered = allUnpaid;
    let filterTitle = 'ทั้งหมดในระบบ';
    if (period !== 'ALL') {
      const { startDate, endDate, label } = resolvePeriodRange(
        period,
        document.getElementById('u-day').value,
        document.getElementById('u-month').value,
        document.getElementById('u-year').value
      );
      filterTitle = label;
      filtered = allUnpaid.filter(u => u.check_in_date >= startDate && u.check_in_date <= endDate);
    }

    const filteredSum = filtered.reduce((s, u) => s + Number(u.balance_due || 0), 0);
    document.getElementById('u-filtered-summary-card').innerHTML = `
      <div style="font-size:13px;font-weight:700;color:#b45309;">ยอดค้างชำระตามช่วงที่กรอง (${filterTitle})</div>
      <div style="font-size:26px;font-weight:900;color:#92400e;margin-top:4px;">${filteredSum.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
      <div style="font-size:12px;color:#78350f;">พบจำนวน: <b>${filtered.length} รายการ</b></div>
    `;

    const rowsHtml = filtered.length === 0
      ? `<tr><td colspan="7" style="padding:18px;text-align:center;color:#166534;">ไม่มีรายการค้างชำระในช่วงเวลาที่เลือก</td></tr>`
      : filtered.map((u, idx) => {
          const dIn = new Date(`${u.check_in_date}T00:00:00`);
          const agingDays = Math.max(0, Math.floor((Date.now() - dIn.getTime()) / (1000 * 60 * 60 * 24)));
          const ageBadge = agingDays >= 7
            ? `<span style="background:#fee2e2;color:#b91c1c;padding:2px 7px;border-radius:8px;font-size:11px;font-weight:700;">ค้าง ${agingDays} วัน</span>`
            : `<span style="background:#fef3c7;color:#92400e;padding:2px 7px;border-radius:8px;font-size:11px;font-weight:700;">${agingDays === 0 ? 'วันนี้' : `ค้าง ${agingDays} วัน`}</span>`;
          return `
            <tr style="border-bottom:1px solid #e2e8f0;">
              <td style="padding:9px;text-align:center;">${idx + 1}</td>
              <td style="padding:9px;"><b>ห้อง ${u.room_code || '-'}</b> <div style="font-size:11px;color:#64748b;">${u.doc_number || ''}</div></td>
              <td style="padding:9px;"><b>${u.customer_name}</b> <div style="font-size:11.5px;color:#475569;">โทร: ${u.customer_phone || '-'}</div></td>
              <td style="padding:9px;text-align:center;">${formatThaiDateBE(u.check_in_date)}</td>
              <td style="padding:9px;text-align:center;">${ageBadge}</td>
              <td style="padding:9px;text-align:right;">${Number(u.paid_amount || 0).toLocaleString()}฿ / ${Number(u.grand_total || 0).toLocaleString()}฿</td>
              <td style="padding:9px;text-align:right;font-weight:900;color:#dc2626;font-size:14px;">${Number(u.balance_due || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</td>
            </tr>
          `;
        }).join('');

    document.getElementById('u-table-area').innerHTML = `
      <div class="card-box">
        <div class="section-heading">รายละเอียดลูกค้าค้างชำระ (${filterTitle})</div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#fef2f2;border-bottom:2px solid #fecaca;">
              <th style="padding:9px;text-align:center;width:45px;">ที่</th>
              <th style="padding:9px;text-align:left;width:115px;">ห้อง / เลขบิล</th>
              <th style="padding:9px;text-align:left;">ชื่อลูกค้า / เบอร์โทรติดตาม</th>
              <th style="padding:9px;text-align:center;width:110px;">วันเข้าพัก</th>
              <th style="padding:9px;text-align:center;width:95px;">ค้างมาแล้ว</th>
              <th style="padding:9px;text-align:right;width:135px;">ชำระแล้ว / ยอดเต็ม</th>
              <th style="padding:9px;text-align:right;width:130px;color:#b91c1c;">ยอดค้างชำระ</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  document.getElementById('u-btn-load').addEventListener('click', loadUnpaidData);
  await loadUnpaidData();
}

// =========================================================================
// แท็บย่อย 4: รายงานตรวจสอบการให้ส่วนลดแยกเป็นรายบุคคล & บิลยกเลิก
// =========================================================================
async function renderCeoDiscountSubTab(box) {
  const now = new Date();
  const todayStr = getCeoBusinessDateIso();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const monthNames = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const monthOpts = monthNames.map((m, i) => `<option value="${i + 1}" ${i + 1 === curMonth ? 'selected' : ''}>${m}</option>`).join('');
  const yearOpts = Array.from({ length: 6 }, (_, i) => curYear - i).map(y => `<option value="${y}">${y + 543} (${y})</option>`).join('');

  box.innerHTML = `
    <div class="card-box" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
      <div style="font-weight:800;color:#b45309;">เลือกช่วงเวลาตรวจสอบการให้ส่วนลดแยกตามผู้ทำรายการ:</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <select id="d-period" style="padding:6px 10px;border:1.5px solid #d97706;border-radius:6px;font-weight:700;">
          <option value="DAY">รายวัน (เลือกวันที่)</option>
          <option value="MONTH" selected>รายเดือน (ทั้งเดือน)</option>
          <option value="YEAR">รายปี (ทั้งปี)</option>
        </select>
        <input type="date" id="d-day" value="${todayStr}" class="hidden" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;" />
        <select id="d-month" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;">${monthOpts}</select>
        <select id="d-year" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;">${yearOpts}</select>
        <button type="button" id="d-btn-load" class="btn-primary" style="padding:6px 16px;">ตรวจสอบ</button>
      </div>
    </div>
    <div id="d-result-area"></div>
  `;

  const pSel = document.getElementById('d-period');
  pSel.addEventListener('change', () => {
    document.getElementById('d-day').classList.toggle('hidden', pSel.value !== 'DAY');
    document.getElementById('d-month').classList.toggle('hidden', pSel.value !== 'MONTH');
    document.getElementById('d-year').classList.toggle('hidden', pSel.value === 'DAY');
  });

  async function loadDiscountData() {
    const { startDate, endDate, label } = resolvePeriodRange(
      pSel.value,
      document.getElementById('d-day').value,
      document.getElementById('d-month').value,
      document.getElementById('d-year').value
    );

    const data = await window.wnApi.getCeoReport({ startDate, endDate });
    const list = data?.discountAndCancelled || [];

    const staffMap = {};
    let totalDiscountAll = 0;
    let totalCancelledAll = 0;

    list.forEach(item => {
      const sName = item.staff_name || 'ไม่ระบุชื่อผู้ทำรายการ';
      if (!staffMap[sName]) {
        staffMap[sName] = { staff_name: sName, discount_count: 0, discount_sum: 0, cancel_count: 0 };
      }
      const disc = Number(item.discount_amount || 0);
      if (disc > 0 && item.status !== 'CANCELLED') {
        staffMap[sName].discount_count += 1;
        staffMap[sName].discount_sum += disc;
        totalDiscountAll += disc;
      }
      if (item.status === 'CANCELLED') {
        staffMap[sName].cancel_count += 1;
        totalCancelledAll += 1;
      }
    });

    const staffList = Object.values(staffMap).sort((a, b) => b.discount_sum - a.discount_sum);
    const activeDiscounters = staffList.filter(s => s.discount_sum > 0);
    const maxDiscounter = activeDiscounters.length > 0 ? activeDiscounters[0] : null;
    const minDiscounter = activeDiscounters.length > 0 ? activeDiscounters[activeDiscounters.length - 1] : null;

    const staffRowsHtml = staffList.length === 0
      ? `<tr><td colspan="4" style="padding:14px;text-align:center;color:#64748b;">ไม่มีพนักงานให้ส่วนลดหรือยกเลิกบิลในช่วงเวลานี้</td></tr>`
      : staffList.map(st => {
          const isMax = maxDiscounter && st.staff_name === maxDiscounter.staff_name;
          return `
            <tr style="border-bottom:1px solid #e2e8f0;${isMax ? 'background:#fffbeb;' : ''}">
              <td style="padding:9px;">
                <b>${st.staff_name}</b>
                ${isMax ? '<span style="background:#dc2626;color:#fff;padding:2px 7px;border-radius:8px;font-size:10.5px;font-weight:800;margin-left:5px;">ออกส่วนลดสูงสุด</span>' : ''}
              </td>
              <td style="padding:9px;text-align:center;">${st.discount_count} ครั้ง</td>
              <td style="padding:9px;text-align:center;">${st.cancel_count} ใบ</td>
              <td style="padding:9px;text-align:right;font-weight:800;color:#dc2626;">-${st.discount_sum.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</td>
            </tr>
          `;
        }).join('');

    const detailRowsHtml = list.length === 0
      ? `<tr><td colspan="7" style="padding:14px;text-align:center;color:#64748b;">ไม่มีรายการในระบบ</td></tr>`
      : list.map((item, idx) => {
          const isCancelled = item.status === 'CANCELLED';
          const badge = isCancelled
            ? `<span style="background:#fee2e2;color:#b91c1c;padding:2px 8px;border-radius:8px;font-size:11px;font-weight:700;">ยกเลิกบิล</span>`
            : `<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:8px;font-size:11px;font-weight:700;">ให้ส่วนลด</span>`;
          return `
            <tr style="border-bottom:1px solid #e2e8f0;">
              <td style="padding:8px;text-align:center;">${idx + 1}</td>
              <td style="padding:8px;"><b>${item.doc_number || `#${item.id}`}</b></td>
              <td style="padding:8px;text-align:center;"><b>${item.room_code || '-'}</b></td>
              <td style="padding:8px;">${item.customer_name}</td>
              <td style="padding:8px;text-align:center;">${badge}</td>
              <td style="padding:8px;text-align:right;color:#dc2626;font-weight:700;">-${Number(item.discount_amount || 0).toLocaleString()}฿</td>
              <td style="padding:8px;font-weight:700;">${item.staff_name || '-'}</td>
            </tr>
          `;
        }).join('');

    document.getElementById('d-result-area').innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:12px;margin-bottom:16px;">
        <div class="card-box" style="border-left:5px solid #d97706;background:#fffbeb;">
          <div style="font-size:12px;font-weight:700;color:#b45309;">ส่วนลดรวมทั้งหมด (${label})</div>
          <div style="font-size:22px;font-weight:900;color:#92400e;margin-top:4px;">-${totalDiscountAll.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</div>
          <div style="font-size:11.5px;color:#475569;">บิลที่ถูกยกเลิกทั้งหมด: <b>${totalCancelledAll} ใบ</b></div>
        </div>

        <div class="card-box" style="border-left:5px solid #dc2626;background:#fef2f2;">
          <div style="font-size:12px;font-weight:700;color:#b91c1c;">ผู้ที่ออกส่วนลดมากที่สุด</div>
          <div style="font-size:18px;font-weight:900;color:#991b1b;margin-top:4px;">
            ${maxDiscounter ? `${maxDiscounter.staff_name} (-${maxDiscounter.discount_sum.toLocaleString()}฿)` : 'ไม่มีข้อมูล'}
          </div>
          <div style="font-size:11.5px;color:#475569;">${maxDiscounter ? `จำนวน ${maxDiscounter.discount_count} ครั้ง` : ''}</div>
        </div>

        <div class="card-box" style="border-left:5px solid #0284c7;background:#f0f9ff;">
          <div style="font-size:12px;font-weight:700;color:#0369a1;">ผู้ที่ให้ส่วนลดน้อยที่สุด (ในกลุ่มที่ออกส่วนลด)</div>
          <div style="font-size:18px;font-weight:900;color:#075985;margin-top:4px;">
            ${minDiscounter ? `${minDiscounter.staff_name} (-${minDiscounter.discount_sum.toLocaleString()}฿)` : 'ไม่มีข้อมูล'}
          </div>
          <div style="font-size:11.5px;color:#475569;">${minDiscounter ? `จำนวน ${minDiscounter.discount_count} ครั้ง` : ''}</div>
        </div>
      </div>

      <div class="card-box" style="margin-bottom:16px;">
        <div class="section-heading">สรุปยอดการให้ส่วนลดแยกตามรายบุคคล (${label})</div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
              <th style="padding:9px;text-align:left;">ชื่อผู้ทำรายการ / พนักงาน</th>
              <th style="padding:9px;text-align:center;">จำนวนครั้งที่ให้ส่วนลด</th>
              <th style="padding:9px;text-align:center;">จำนวนบิลที่ยกเลิก</th>
              <th style="padding:9px;text-align:right;">รวมยอดส่วนลดที่ให้</th>
            </tr>
          </thead>
          <tbody>${staffRowsHtml}</tbody>
        </table>
      </div>

      <div class="card-box">
        <div class="section-heading">รายการบิลที่ให้ส่วนลดและถูกยกเลิกทั้งหมด (${list.length} รายการ)</div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#fffbeb;border-bottom:2px solid #fde68a;">
              <th style="padding:8px;text-align:center;width:45px;">ที่</th>
              <th style="padding:8px;text-align:left;width:125px;">เลขที่บิล</th>
              <th style="padding:8px;text-align:center;width:70px;">ห้อง</th>
              <th style="padding:8px;text-align:left;">ชื่อลูกค้า</th>
              <th style="padding:8px;text-align:center;width:95px;">ประเภท</th>
              <th style="padding:8px;text-align:right;width:110px;">ส่วนลด</th>
              <th style="padding:8px;text-align:left;width:160px;">ผู้ทำรายการ</th>
            </tr>
          </thead>
          <tbody>${detailRowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  document.getElementById('d-btn-load').addEventListener('click', loadDiscountData);
  await loadDiscountData();
}
