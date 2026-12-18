/**
 * สมุดสุขภาพของฉัน (JJHealth) — ส่วนหลังบ้านบน Google Apps Script
 * หน้าแอปอยู่บน GitHub Pages ส่วนไฟล์นี้รับคำสั่งจากหน้าแอปแล้วอ่าน/เขียนข้อมูลในสเปรดชีตนี้
 * รูปภาพเก็บในโฟลเดอร์ Google Drive ของคุณ
 *
 * ติดตั้ง: เลือกฟังก์ชัน setup แล้วกด "เรียกใช้" 1 ครั้ง แล้วเปิด "บันทึกการดำเนินการ" เพื่อดูรหัสเชื่อมต่อ
 * ดูรหัสอีกครั้ง: เรียกใช้ showApiKey   เปลี่ยนรหัสใหม่ (เช่น ทำมือถือหาย): เรียกใช้ resetApiKey
 */

const IMG_FOLDER_NAME = 'สมุดสุขภาพ - รูปภาพ';

// [ชื่อฟิลด์, หัวคอลัมน์, ชนิด]  ชนิด: d=วันที่ n=ตัวเลข b=ใช่/ไม่ใช่ a=รายการ m=รายละเอียดอาการ i=รูปหลายรูป i1=รูปเดียว
const SCHEMA = {
  period: { sheet: 'รอบเดือน', cols: [['start','วันแรก','d'],['end','วันสุดท้าย','d'],['flow','ปริมาณ'],['pain','ปวด (0-10)','n'],['clots','ลิ่มเลือด','b'],['pms','อาการร่วม','a'],['note','บันทึก']] },
  ill:    { sheet: 'เจ็บป่วย', cols: [['start','วันที่เริ่มป่วย','d'],['end','วันที่หาย','d'],['tags','อาการ','a'],['sd','รายละเอียดอาการ','m'],['detail','อาการอื่น ๆ'],['sev','ความรุนแรง (1-10)','n'],['doctor','พบแพทย์','b'],['dvdate','วันที่พบแพทย์','d'],['place','สถานพยาบาล'],['dx','แพทย์วินิจฉัย'],['meds','ยาที่ได้รับ'],['imgs','รูปยา','i'],['note','บันทึก']] },
  med:    { sheet: 'ยา', cols: [['name','ชื่อยา'],['cat','ประเภท'],['dose','ขนาด'],['when','เวลาที่ใช้'],['start','เริ่มใช้','d'],['end','หยุดใช้','d'],['why','ใช้เพื่อ'],['sfx','ผลข้างเคียง'],['imgs','รูปยา','i']] },
  vital:  { sheet: 'ค่าร่างกาย', cols: [['date','วันที่','d'],['weight','น้ำหนัก (กก.)','n'],['sys','ความดันตัวบน','n'],['dia','ความดันตัวล่าง','n'],['pulse','ชีพจร','n'],['temp','อุณหภูมิ (°C)','n'],['sugar','น้ำตาล (มก./ดล.)','n'],['note','หมายเหตุ']] },
  daily:  { sheet: 'ประจำวัน', cols: [['date','วันที่','d'],['sleep','นอน (ชม.)','n'],['ex','ออกกำลังกาย (นาที)','n'],['stress','ความเครียด (1-5)','n'],['mood','อารมณ์ (1-5)','n'],['energy','พลังงาน (1-5)','n'],['note','บันทึก']] },
  sym:    { sheet: 'อาการผู้หญิง', cols: [['date','วันที่','d'],['tags','อาการ','a'],['note','รายละเอียด']] },
  breast: { sheet: 'ตรวจเต้านม', cols: [['date','วันที่ตรวจ','d'],['res','ผล'],['what','สิ่งที่พบ','a'],['side','ข้าง'],['note','บันทึก']] },
  screen: { sheet: 'นัดตรวจ', cols: [['name','รายการ'],['cat','ประเภท'],['last','ทำครั้งล่าสุด','d'],['every','ทำซ้ำทุก (เดือน)','n'],['appt','วันนัดครั้งถัดไป','d'],['place','สถานที่'],['note','ผล / หมายเหตุ']] },
  file:   { sheet: 'เอกสาร', cols: [['title','ชื่อเอกสาร'],['date','วันที่','d'],['cat','ประเภท'],['img','รูป','i1'],['note','หมายเหตุ']] }
};
const SETTINGS_SHEET = 'ตั้งค่า';
const EM_FIELDS = [['name','ชื่อ-นามสกุล'],['blood','กรุ๊ปเลือด'],['allergy','ยา/อาหารที่แพ้'],['cond','โรคประจำตัว'],['contact','ผู้ติดต่อฉุกเฉิน'],['phone','เบอร์โทรผู้ติดต่อ'],['hosp','โรงพยาบาล / สิทธิการรักษา'],['note','อื่น ๆ']];

/* ---------------- API (เรียกจากหน้าแอปบน GitHub Pages) ---------------- */
const API_FNS = { ping: ping, getAll: getAll, saveRec: saveRec, deleteRec: deleteRec, saveSettings: saveSettings, uploadImage: uploadImage, getImage: getImage, trashImage: trashImage };

function doGet() {
  return json_({ ok: true, result: 'JJHealth API พร้อมใช้งาน (เปิดแอปจากลิงก์ GitHub Pages)' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: 'คำขอไม่ถูกต้อง' }); }
  const key = PropertiesService.getScriptProperties().getProperty('API_KEY');
  if (!key) return json_({ ok: false, auth: true, error: 'ยังไม่ได้สร้างรหัสเชื่อมต่อ ให้เรียกใช้ฟังก์ชัน setup ใน Apps Script ก่อน' });
  if (!req || typeof req.key !== 'string' || req.key !== key) { Utilities.sleep(1000); return json_({ ok: false, auth: true, error: 'รหัสเชื่อมต่อไม่ถูกต้อง' }); }
  const fn = API_FNS[req.fn];
  if (!fn) return json_({ ok: false, error: 'ไม่รู้จักคำสั่ง ' + req.fn });
  try { return json_({ ok: true, result: fn.apply(null, Array.isArray(req.args) ? req.args : []) }); }
  catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
}

function ping() { return 'ok'; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function apiKey_(reset) {
  const props = PropertiesService.getScriptProperties();
  let k = props.getProperty('API_KEY');
  if (!k || reset) { k = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); props.setProperty('API_KEY', k); }
  return k;
}
function showApiKey() { Logger.log('รหัสเชื่อมต่อ: ' + apiKey_(false)); }
function resetApiKey() { Logger.log('รหัสเชื่อมต่อใหม่: ' + apiKey_(true) + '  (เครื่องที่ใช้รหัสเดิมจะเชื่อมต่อไม่ได้แล้ว)'); }

/* ---------------- setup ---------------- */
function setup() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone('Asia/Bangkok');
  ensureSheets_();
  const n = importOldData_();
  imgFolder_();
  const def = ss.getSheetByName('Sheet1') || ss.getSheetByName('ชีต1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
  Logger.log('ติดตั้งเสร็จ นำเข้าข้อมูลเดิม ' + n + ' รายการ');
  Logger.log('รหัสเชื่อมต่อ (คัดลอกไปใส่ในหน้าแอปครั้งแรก): ' + apiKey_(false));
  return n;
}

function ensureSheets_() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SCHEMA).forEach(function (kind) {
    const sc = SCHEMA[kind];
    let sh = ss.getSheetByName(sc.sheet);
    const headers = ['รหัส'].concat(sc.cols.map(function (c) { return c[1]; })).concat(['บันทึกเมื่อ']);
    if (!sh) {
      sh = ss.insertSheet(sc.sheet);
      sh.getRange(1, 1, 1, headers.length).setValues([headers])
        .setFontWeight('bold').setBackground('#d7f3ee').setFontColor('#11353c');
      sh.setFrozenRows(1);
      const rows = sh.getMaxRows() - 1;
      sc.cols.forEach(function (c, i) {
        const col = sh.getRange(2, i + 2, rows, 1);
        if (c[2] === 'd') col.setNumberFormat('dd/mm/yyyy');
        else if (c[2] !== 'n' && c[2] !== 'b') col.setNumberFormat('@');
        if (c[2] === 'a' || c[2] === 'm' || c[2] === 'i' || c[1].indexOf('บันทึก') === 0 || c[0] === 'meds') col.setWrap(true);
      });
      sh.getRange(2, headers.length, rows, 1).setNumberFormat('dd/mm/yyyy hh:mm');
      sh.getRange(2, 1, rows, 1).setNumberFormat('@');
      sh.setColumnWidth(1, 110);
      sh.getRange(1, 1, sh.getMaxRows(), 1).setFontColor('#a08a96');
    }
  });
  let st = ss.getSheetByName(SETTINGS_SHEET);
  if (!st) {
    st = ss.insertSheet(SETTINGS_SHEET);
    st.getRange(1, 1, 1, 3).setValues([['คีย์', 'หัวข้อ', 'ข้อมูล']])
      .setFontWeight('bold').setBackground('#d7f3ee').setFontColor('#11353c');
    st.setFrozenRows(1);
    const rows = EM_FIELDS.map(function (f) { return ['em.' + f[0], f[1], '']; });
    rows.push(['pinHash', 'รหัส PIN (เข้ารหัสแล้ว ห้ามแก้)', '']);
    st.getRange(2, 1, rows.length, 3).setValues(rows);
    st.getRange(2, 3, rows.length, 1).setNumberFormat('@');
    st.setColumnWidth(2, 200); st.setColumnWidth(3, 320);
  }
}

/* ---------------- read ---------------- */
function getAll() {
  ensureSheets_();
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const recs = [];
  Object.keys(SCHEMA).forEach(function (kind) {
    const sc = SCHEMA[kind];
    const sh = ss.getSheetByName(sc.sheet);
    const last = sh.getLastRow();
    if (last < 2) return;
    const width = sc.cols.length + 2;
    const vals = sh.getRange(2, 1, last - 1, width).getValues();
    vals.forEach(function (row) {
      const id = String(row[0] || '').trim();
      if (!id) return;
      const o = { id: id, kind: kind };
      sc.cols.forEach(function (c, i) { o[c[0]] = fromCell_(row[i + 1], c[2], tz); });
      const t = row[width - 1];
      o._t = t instanceof Date ? t.getTime() : (Number(t) || 0);
      recs.push(o);
    });
  });
  return { recs: recs, settings: readSettings_() };
}

function readSettings_() {
  const st = SpreadsheetApp.getActive().getSheetByName(SETTINGS_SHEET);
  const out = { em: {} };
  const last = st.getLastRow();
  if (last < 2) return out;
  st.getRange(2, 1, last - 1, 3).getValues().forEach(function (r) {
    const k = String(r[0] || ''), v = r[2] == null ? '' : String(r[2]);
    if (k.indexOf('em.') === 0) out.em[k.slice(3)] = v;
    else if (k === 'pinHash' && v) out.pinHash = v;
  });
  return out;
}

/* ---------------- write ---------------- */
function saveRec(rec) {
  const sc = SCHEMA[rec && rec.kind];
  if (!sc) throw new Error('ไม่รู้จักหมวด ' + (rec && rec.kind));
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    ensureSheets_();
    const sh = SpreadsheetApp.getActive().getSheetByName(sc.sheet);
    if (!rec.id) rec.id = newId_();
    if (!rec._t) rec._t = Date.now();
    const row = [rec.id].concat(sc.cols.map(function (c) { return toCell_(rec[c[0]], c[2]); })).concat([new Date(rec._t)]);
    const r = findRow_(sh, rec.id);
    if (r) sh.getRange(r, 1, 1, row.length).setValues([row]);
    else {
      const at = sh.getLastRow() + 1;
      sc.cols.forEach(function (c, i) { if (c[2] === 'b') sh.getRange(at, i + 2).insertCheckboxes(); });
      sh.getRange(at, 1, 1, row.length).setValues([row]);
    }
    return { id: rec.id, _t: rec._t };
  } finally { lock.releaseLock(); }
}

function deleteRec(kind, id) {
  const sc = SCHEMA[kind];
  if (!sc) throw new Error('ไม่รู้จักหมวด ' + kind);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(sc.sheet);
    const r = findRow_(sh, id);
    if (!r) return false;
    const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
    const row = sh.getRange(r, 1, 1, sc.cols.length + 2).getValues()[0];
    sc.cols.forEach(function (c, i) {
      if (c[2] === 'i' || c[2] === 'i1') {
        const v = fromCell_(row[i + 1], c[2], tz);
        (Array.isArray(v) ? v : (v ? [v] : [])).forEach(trashImage);
      }
    });
    sh.deleteRow(r);
    return true;
  } finally { lock.releaseLock(); }
}

function saveSettings(s) {
  ensureSheets_();
  const st = SpreadsheetApp.getActive().getSheetByName(SETTINGS_SHEET);
  const last = st.getLastRow();
  const keys = st.getRange(2, 1, Math.max(last - 1, 1), 1).getValues().map(function (r) { return String(r[0]); });
  const em = (s && s.em) || {};
  function put(k, label, v) {
    const i = keys.indexOf(k);
    if (i >= 0) st.getRange(i + 2, 3).setValue(v == null ? '' : String(v));
    else { st.appendRow([k, label, v == null ? '' : String(v)]); keys.push(k); }
  }
  EM_FIELDS.forEach(function (f) { put('em.' + f[0], f[1], em[f[0]]); });
  put('pinHash', 'รหัส PIN (เข้ารหัสแล้ว ห้ามแก้)', s && s.pinHash ? s.pinHash : '');
  return true;
}

/* ---------------- images (Google Drive) ---------------- */
function imgFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('IMG_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const ssFile = DriveApp.getFileById(SpreadsheetApp.getActive().getId());
  const parents = ssFile.getParents();
  const parent = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  const f = parent.createFolder(IMG_FOLDER_NAME);
  props.setProperty('IMG_FOLDER_ID', f.getId());
  return f;
}

function uploadImage(dataUrl, name) {
  const m = /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(String(dataUrl || ''));
  if (!m) throw new Error('ไฟล์รูปไม่ถูกต้อง');
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], (name || 'รูป') + '.jpg');
  return imgFolder_().createFile(blob).getId();
}

function getImage(id) {
  const b = DriveApp.getFileById(id).getBlob();
  return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
}

function trashImage(id) {
  try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {}
  return true;
}

/* ---------------- helpers ---------------- */
function newId_() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return 0;
}

function driveUrl_(id) { return 'https://drive.google.com/file/d/' + id + '/view'; }
function idsFrom_(v) {
  const s = String(v || '');
  const out = [];
  s.split(/[\n,]+/).forEach(function (p) {
    p = p.trim(); if (!p) return;
    const m = /\/d\/([-\w]{20,})/.exec(p) || /[?&]id=([-\w]{20,})/.exec(p) || /^([-\w]{20,})$/.exec(p);
    if (m) out.push(m[1]);
  });
  return out;
}

function toCell_(v, t) {
  if (v === undefined || v === null) return '';
  switch (t) {
    case 'd': return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
    case 'n': return v === '' || isNaN(Number(v)) ? '' : Number(v);
    case 'b': return !!v;
    case 'a': return Array.isArray(v) ? v.join(', ') : String(v);
    case 'm': return v && typeof v === 'object' ? Object.keys(v).filter(function (k) { return v[k]; }).map(function (k) { return k + ': ' + v[k]; }).join('\n') : '';
    case 'i': return Array.isArray(v) ? v.map(driveUrl_).join('\n') : '';
    case 'i1': return v ? driveUrl_(v) : '';
    default: return String(v);
  }
}

function fromCell_(v, t, tz) {
  switch (t) {
    case 'd':
      if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return String(v);
      return '';
    case 'n': return v === '' || v === null || isNaN(Number(v)) ? null : Number(v);
    case 'b': return v === true || String(v).toUpperCase() === 'TRUE';
    case 'a': return String(v || '').split(/\s*,\s*/).filter(function (x) { return x; });
    case 'm': {
      const o = {};
      String(v || '').split('\n').forEach(function (line) {
        const i = line.indexOf(': ');
        if (i > 0) o[line.slice(0, i).trim()] = line.slice(i + 2).trim();
      });
      return o;
    }
    case 'i': return idsFrom_(v);
    case 'i1': return idsFrom_(v)[0] || '';
    default: return v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v == null ? '' : v);
  }
}

/* ---------------- one-time import of data saved in the Claude app ---------------- */
function importOldData_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('OLD_IMPORTED')) return 0;
  const ss = SpreadsheetApp.getActive();
  let n = 0;
  OLD_DATA.recs.forEach(function (r) {
    const sh = ss.getSheetByName(SCHEMA[r.kind].sheet);
    if (findRow_(sh, r.id)) return;
    saveRec(JSON.parse(JSON.stringify(r)));
    n++;
  });
  if (OLD_DATA.settings) saveSettings(OLD_DATA.settings);
  props.setProperty('OLD_IMPORTED', new Date().toISOString());
  return n;
}

// ข้อมูลเดิมจากแอปใน Claude นำเข้าชีตไปแล้วเมื่อ ธ.ค. 2026 จึงเอาออกจากไฟล์นี้ (ไม่มีข้อมูลส่วนตัวในโค้ด)
const OLD_DATA = { recs: [], settings: null };
