// ================= โมดูลจัดการฐานข้อมูลลูกค้า (ตารางเต็มจอ + หน้าต่างลอย Modal Popup) =================

async function renderCustomersTab(area) {
  const customers = await window.wnApi.getAllCustomers();

  function buildRowsHtml(list) {
    if (!list || list.length === 0) {
      return `<tr><td colspan="7" style="padding:22px;text-align:center;color:#64748b;">ไม่พบข้อมูลลูกค้าที่ค้นหา</td></tr>`;
    }
    return list.map(c => `
      <tr style="border-bottom:1px solid #e2e8f0;">
        <td style="padding:9px 10px;white-space:nowrap;"><b>${c.cus_id}</b></td>
        <td style="padding:9px 10px;"><b>${c.cust_name}</b></td>
        <td style="padding:9px 10px;white-space:nowrap;">${c.cust_phone || '-'}</td>
        <td style="padding:9px 10px;white-space:nowrap;">${c.cust_tax_id || '-'}</td>
        <td style="padding:9px 10px;">${c.cust_address || '-'}</td>
        <td style="padding:9px 10px;text-align:center;white-space:nowrap;">${c.visit_count || 1} ครั้ง</td>
        <td style="padding:9px 10px;text-align:center;white-space:nowrap;">
          <button type="button" class="btn-secondary btn-edit-cus" data-id="${c.id}" style="padding:4px 10px;font-size:12px;">แก้ไข</button>
          <button type="button" class="btn-danger btn-del-cus" data-id="${c.id}" data-name="${c.cust_name}" style="padding:4px 10px;font-size:12px;">ลบ</button>
        </td>
      </tr>
    `).join('');
  }

  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
      <h2>ฐานข้อมูลลูกค้า (Customer Directory) — ทั้งหมด ${customers.length} ราย</h2>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" id="btn-open-new-cus" class="btn-primary" style="padding:8px 14px;font-size:13px;">+ เพิ่มลูกค้าใหม่</button>
        <button type="button" id="btn-cus-import" class="btn-secondary" style="padding:8px 12px;font-size:12.5px;">นำเข้าลูกค้าเก่า (SQLite / CSV)</button>
        <button type="button" id="btn-cus-export" class="btn-secondary" style="padding:8px 12px;font-size:12.5px;">ส่งออกรายชื่อลูกค้า (CSV)</button>
      </div>
    </div>

    <!-- แถบค้นหา (ไม่มีข้อความค้าง เปิดมาแสดงทั้งหมดทันที) -->
    <div class="card-box" style="margin-bottom:14px;padding:12px 16px;">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <input type="text" id="cus-search-box" value="" autocomplete="off" placeholder="พิมพ์ชื่อ, เบอร์โทร หรือรหัส CUS- เพื่อค้นหา (ปล่อยว่างแล้วกดค้นหาเพื่อดูทั้งหมด)..." style="flex:1;min-width:260px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;" />
        <button type="button" id="btn-cus-search" class="btn-primary" style="padding:8px 18px;font-size:13px;">ค้นหา</button>
        <button type="button" id="btn-cus-show-all" class="btn-secondary" style="padding:8px 14px;font-size:13px;">แสดงทั้งหมด (${customers.length})</button>
      </div>
    </div>

    <!-- ตารางรายชื่อลูกค้าแบบเต็มความกว้างหน้าจอ -->
    <div class="card-box">
      <div style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;">
              <th style="padding:10px;text-align:left;width:95px;">รหัสลูกค้า</th>
              <th style="padding:10px;text-align:left;width:220px;">ชื่อ-นามสกุล / บริษัท</th>
              <th style="padding:10px;text-align:left;width:125px;">เบอร์โทร</th>
              <th style="padding:10px;text-align:left;width:145px;">เลขบัตร / ผู้เสียภาษี</th>
              <th style="padding:10px;text-align:left;">ที่อยู่</th>
              <th style="padding:10px;text-align:center;width:85px;">เข้าพัก</th>
              <th style="padding:10px;text-align:center;width:120px;">จัดการ</th>
            </tr>
          </thead>
          <tbody id="cus-table-tbody">${buildRowsHtml(customers)}</tbody>
        </table>
      </div>
    </div>
  `;

  // ฟังก์ชันกรองและผูกปุ่มในตาราง
  function applyCustomerFilter() {
    const kw = document.getElementById('cus-search-box').value.trim().toLowerCase();
    const filtered = !kw
      ? customers
      : customers.filter(c =>
          (c.cust_name || '').toLowerCase().includes(kw) ||
          (c.cust_phone || '').toLowerCase().includes(kw) ||
          (c.cus_id || '').toLowerCase().includes(kw) ||
          (c.cust_tax_id || '').toLowerCase().includes(kw)
        );
    document.getElementById('cus-table-tbody').innerHTML = buildRowsHtml(filtered);
    bindTableActionButtons();
  }

  function bindTableActionButtons() {
    document.querySelectorAll('.btn-edit-cus').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.dataset.id, 10);
        const found = customers.find(x => x.id === id);
        if (found) openCustomerModal(found);
      });
    });

    document.querySelectorAll('.btn-del-cus').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = parseInt(btn.dataset.id, 10);
        const name = btn.dataset.name;
        if (!confirm(`ยืนยันการลบข้อมูลลูกค้า "${name}" ออกจากฐานข้อมูลใช่หรือไม่?`)) return;
        await window.wnApi.deleteCustomer(id);
        renderCustomersTab(area);
      });
    });
  }

  bindTableActionButtons();

  // ปุ่มค้นหา และ ปุ่มแสดงทั้งหมด
  document.getElementById('btn-cus-search').addEventListener('click', applyCustomerFilter);
  document.getElementById('cus-search-box').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') applyCustomerFilter();
  });
  document.getElementById('btn-cus-show-all').addEventListener('click', () => {
    document.getElementById('cus-search-box').value = '';
    applyCustomerFilter();
  });

  // หน้าต่างลอย (Modal Popup) สำหรับเพิ่มลูกค้าใหม่ และ แก้ไขข้อมูลลูกค้า
  function openCustomerModal(editData = null) {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const isEdit = Boolean(editData);

    backdrop.innerHTML = `
      <div class="modal-box" style="width:540px;max-width:95vw;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:14px;">
          <h3 style="color:var(--primary-dark);">${isEdit ? `แก้ไขข้อมูลลูกค้า (${editData.cus_id})` : 'เพิ่มลูกค้าใหม่เข้าฐานข้อมูล'}</h3>
          <button type="button" id="modal-cus-close" style="border:none;background:none;font-size:22px;cursor:pointer;color:#64748b;">&times;</button>
        </div>

        <div class="field-box">
          <label>ชื่อ-นามสกุล / ชื่อบริษัท *</label>
          <input type="text" id="m-cus-name" value="${isEdit ? (editData.cust_name || '') : ''}" placeholder="ระบุชื่อ-นามสกุลจริง" />
        </div>

        <div class="form-grid-2">
          <div class="field-box">
            <label>เบอร์โทรศัพท์</label>
            <input type="text" id="m-cus-phone" value="${isEdit ? (editData.cust_phone || '') : ''}" placeholder="08X-XXX-XXXX" />
          </div>
          <div class="field-box">
            <label>เลขบัตรประชาชน / ผู้เสียภาษี</label>
            <input type="text" id="m-cus-taxid" maxlength="13" value="${isEdit ? (editData.cust_tax_id || '') : ''}" placeholder="เลข 13 หลัก" />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="field-box">
            <label>สัญชาติ</label>
            <input type="text" id="m-cus-nation" value="${isEdit ? (editData.nationality || 'ไทย') : 'ไทย'}" />
          </div>
          <div class="field-box">
            <label>อาชีพ (สำหรับใบ ร.ร. 3)</label>
            <input type="text" id="m-cus-occ" value="${isEdit ? (editData.occupation || '') : ''}" placeholder="เช่น ค้าขาย, ข้าราชการ" />
          </div>
        </div>

        <div class="field-box">
          <label>ที่อยู่ (สำหรับออกใบเสร็จและสมุด ร.ร. 3)</label>
          <input type="text" id="m-cus-addr" value="${isEdit ? (editData.cust_address || '') : ''}" placeholder="เลขที่ หมู่ ตำบล อำเภอ จังหวัด" />
        </div>

        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;border-top:1px solid #e2e8f0;padding-top:12px;">
          <button type="button" id="modal-cus-cancel" class="btn-secondary">ยกเลิก</button>
          <button type="button" id="modal-cus-save" class="btn-primary" style="padding:9px 20px;">บันทึกข้อมูลลูกค้า</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const closePopup = () => backdrop.remove();
    backdrop.querySelector('#modal-cus-close').addEventListener('click', closePopup);
    backdrop.querySelector('#modal-cus-cancel').addEventListener('click', closePopup);

    backdrop.querySelector('#modal-cus-save').addEventListener('click', async () => {
      const custName = backdrop.querySelector('#m-cus-name').value.trim();
      if (!custName) return alert('กรุณากรอกชื่อ-นามสกุลลูกค้า');

      await window.wnApi.saveCustomer({
        cus_id: isEdit ? editData.cus_id : '',
        cust_name: custName,
        cust_phone: backdrop.querySelector('#m-cus-phone').value.trim(),
        cust_tax_id: backdrop.querySelector('#m-cus-taxid').value.trim(),
        nationality: backdrop.querySelector('#m-cus-nation').value.trim() || 'ไทย',
        occupation: backdrop.querySelector('#m-cus-occ').value.trim(),
        cust_address: backdrop.querySelector('#m-cus-addr').value.trim()
      });

      closePopup();
      renderCustomersTab(area);
    });
  }

  document.getElementById('btn-open-new-cus').addEventListener('click', () => openCustomerModal(null));

  // ปุ่มนำเข้าลูกค้าเก่าจากไฟล์ SQLite เดิม หรือ CSV
  document.getElementById('btn-cus-import').addEventListener('click', async () => {
    const res = await window.wnApi.importCustomersFile();
    if (res.canceled) return;
    if (!res.success) {
      alert(res.message || 'นำเข้าไม่สำเร็จ');
      return;
    }
    alert(`นำเข้าข้อมูลลูกค้าเก่าสำเร็จจำนวน ${res.importedCount} รายการ!`);
    renderCustomersTab(area);
  });

  // ปุ่มส่งออกรายชื่อลูกค้าเป็นไฟล์ CSV
  document.getElementById('btn-cus-export').addEventListener('click', () => {
    if (!customers || customers.length === 0) return alert('ยังไม่มีข้อมูลลูกค้าให้ส่งออก');
    const headers = ['cus_id', 'cust_name', 'cust_phone', 'cust_tax_id', 'nationality', 'occupation', 'cust_address', 'visit_count'];
    const csvRows = [headers.join(',')];
    customers.forEach(c => {
      const vals = headers.map(h => `"${String(c[h] || '').replace(/"/g, '""')}"`);
      csvRows.push(vals.join(','));
    });
    const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wn_stay_customers_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });
}
