"use strict";
// Theo dòng: chọn một hay nhiều khối (câu, bài, lý thuyết, đoạn chữ, tiêu đề) ở vùng soạn hoặc thanh bên trái, rồi kéo thả đổi chỗ, xóa,
// nhân đôi, chuyển lên/xuống, sao chép. Kéo một tiêu đề là đi cả mục.
// Mỗi thao tác là đúng một soan.operation, nên Ctrl+Z hoàn tác trọn vẹn. Chữ giữ nguyên, không đánh số lại
// (khối viết bằng "Câu 1." thì số do người gõ; khối dạng môi trường thì phanTichFile tự đếm lại).
// Chọn: Ctrl+bấm vào khối để chọn hay bỏ chọn, Shift+bấm để chọn một dải. Chọn mất đi khi văn bản đổi hoặc đổi file.

const KEO_BIEU_TUONG = '<svg class="bt" viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g></svg>';
let keoDangKeo = null, keoHenBao = 0, keoO = null;
let keoChon = null;  // {tep, tap: Set chỉ số khối, neo: chỉ số khối bấm gần nhất}

const keoCoThe = () => tt.cheDo === "dong" && !$("vung-dong").hidden && !tt.dangSua && !$("tim").value.trim() && soan.getValue() === khoaDong;  // khoaDong khác văn bản: khối trên màn hình chưa kịp vẽ lại
const keoLaMuc = k => k.loai === "muc";
const keoTenMuc = k => { const t = [k.nhan, k.ten].filter(Boolean).join(" "); return t.length > 40 ? `${t.slice(0, 39)}…` : t; };

// Tiêu đề cùng mọi khối bên trong, tới tiêu đề cùng cấp hoặc cao hơn.
function keoCaMuc(k) {
  let b = k.i + 1;
  while (b < tt.khoi.length && !(keoLaMuc(tt.khoi[b]) && tt.khoi[b].cap <= k.cap)) b++;
  return tt.khoi.slice(k.i, b);
}

// Nhóm khối, trong đó mỗi tiêu đề kéo theo cả mục của nó.
function keoMoRong(nhom) {
  const tap = new Set(nhom.flatMap(k => (keoLaMuc(k) ? keoCaMuc(k) : [k])));
  return tt.khoi.filter(k => tap.has(k));
}

function keoTenNhom(nhom) {
  const [k] = nhom;
  if (nhom.length === 1) return k.loai === "tu-do" ? "đoạn chữ" : keoLaMuc(k) ? `tiêu đề "${keoTenMuc(k)}"` : k.nhan;
  if (keoLaMuc(k) && keoCaMuc(k).length === nhom.length && nhom[nhom.length - 1].i === k.i + nhom.length - 1) return `mục "${keoTenMuc(k)}" (${nhom.length} khối)`;
  return `${nhom.length} ${nhom.every(x => x.loai === "bai") ? "câu" : "khối"}`;
}

// Vài chữ đầu của khối, để nhận ra nó ở thanh bên trái.
function keoTrich(chu, k) {
  let ra = "";
  for (let i = k.tu; i < k.den && ra.length < 80; i++) {
    const d = tt.dong[i];
    ra += ` ${gonTen(chu.slice(d.dau, Math.min(d.cuoi, d.dau + 200))
      .replace(/(?<!\\)%.*$/gm, " ")
      .replace(/\\(?:includegraphics|hinhgoc|hinhphai|hinhtrai|hinh)\*?\s*(?:\[[^\]]*\])?\s*\{[^{}]*\}/g, " [hình] ")
      .replace(/\\(?:begin|end)\{[^}]*\}/g, " "))}`;
  }
  ra = ra.replace(/\s+/g, " ").trim();
  return k.loai === "bai" ? ra.replace(/^(?:Câu|Bài tập|Bài|Ví dụ)\s+\d+\s*[.:)]?\s*/i, "") : ra;
}

// ---------- Chọn khối ----------
// Dùng chung cho vùng Theo dòng và danh sách ở thanh bên trái.

let keoNeo = null;  // {tep, i, thanh}: khối bấm gần nhất, mốc cho Shift+bấm

function keoVeChon() {
  const tap = keoDaChon()?.tap;
  for (const k of tt.khoi) k.o?.classList.toggle("da-chon", !!tap?.has(k.i));
  for (const b of $("ds-bai").querySelectorAll("button")) b.classList.toggle("da-chon", !!tap?.has(+b.dataset.i));
}

function keoBoChon() {
  if (!keoChon) return;
  keoChon = null;
  keoVeChon();
}

// Chọn chỉ có giá trị với file đang mở; sửa văn bản (có thể đánh lại chỉ số) thì bỏ chọn ở sự kiện change.
const keoDaChon = () => (keoChon && keoChon.tep === tt.tep && keoChon.tap.size ? keoChon : null);
soan.on("change", () => { keoNeo = null; keoBoChon(); });
const keoKhoiChon = () => tt.khoi.filter(k => keoDaChon()?.tap.has(k.i));

// thanh: bấm ở thanh bên trái. Ở đó khối vừa bấm thường cũng được tính là đã chọn, như trong Explorer.
function keoBamChon(k, e, thanh = false) {
  const neo = keoNeo?.tep === tt.tep ? keoNeo : null, them = e.ctrlKey || e.metaKey;
  if (!keoDaChon()) keoChon = {tep: tt.tep, tap: new Set(thanh && them && !e.shiftKey && neo?.thanh && neo.i !== k.i ? [neo.i] : [])};
  const c = keoChon;
  if (e.shiftKey && neo) {
    if (!them) c.tap.clear();
    for (let j = Math.min(neo.i, k.i); j <= Math.max(neo.i, k.i); j++) c.tap.add(j);
  } else {
    if (c.tap.has(k.i)) c.tap.delete(k.i); else c.tap.add(k.i);
    keoNeo = {tep: tt.tep, i: k.i, thanh};
  }
  if (!c.tap.size) keoChon = null;
  keoVeChon();
}

// Nhóm khối để thao tác: nếu k nằm trong các khối đã chọn thì cả nhóm, không thì riêng k.
function keoNhom(k) {
  if (keoDaChon()?.tap.has(k.i)) return keoKhoiChon();
  keoBoChon();
  return [k];
}

const keoLienNhau = nhom => nhom.every((k, j) => k.i === nhom[0].i + j);

// ---------- Tính văn bản mới ----------

// Các \begin, \end, { } không có cặp trong đoạn: [{i, chu}]. Xóa một khối thì phải giữ lại chúng, kẻo hỏng môi trường bao ngoài.
function keoLe(doan) {
  const le = [], moi = [], ngoac = [];
  for (const t of matNa(doan).matchAll(/\\(begin|end)\{([^}]*)\}|\\[\s\S]|[{}]/g)) {
    const x = {i: t.index, chu: t[0], ten: t[2]};
    if (t[1] === "begin") moi.push(x);
    else if (t[1] === "end") {
      const j = moi.map(y => y.ten).lastIndexOf(t[2]);
      if (j < 0) le.push(x); else le.push(...moi.splice(j).slice(1));
    } else if (t[0] === "{") ngoac.push(x);
    else if (t[0] === "}" && !ngoac.pop()) le.push(x);
  }
  return [...le, ...moi, ...ngoac].sort((a, b) => a.i - b.i);
}

const KEO_PHU = "\\\\(?:(?:newpage|clearpage|pagebreak|baimoi|medskip|bigskip|smallskip|phantn|phands|phantln)(?![a-zA-Z])|setcounter\\{[^{}]*\\}\\{[^{}]*\\})";
const KEO_PHU_DAU = new RegExp(`^(?:\\s+|%[^\\n]*|${KEO_PHU})+`), KEO_PHU_CUOI = new RegExp(`(?:\\s+|\\n[ \\t]*%[^\\n]*|${KEO_PHU})$`);

// Thu [a, b) về đúng phần của khối: bỏ lệnh trình bày, ghi chú ở hai đầu và \begin, \end lẻ (thuộc môi trường bao ngoài).
function keoThu(chu, a, b) {
  for (;;) {
    const a0 = a, b0 = b;
    a += chu.slice(a, b).match(KEO_PHU_DAU)?.[0].length || 0;
    b -= chu.slice(a, b).match(KEO_PHU_CUOI)?.[0].length || 0;
    for (const x of keoLe(chu.slice(a, b))) {
      if (x.i === 0 && /^(?:\\begin|\{)/.test(x.chu)) { a += x.chu.length; break; }
      if (x.i + x.chu.length === b - a && /^(?:\\end|\})/.test(x.chu)) { b = a + x.i; break; }
    }
    if (a === a0 && b === b0) return [a, b];
  }
}

// Đoạn văn bản của khối: cả dòng đầu, cả xuống dòng cuối và các dòng trống theo sau, để cắt ra không dính dòng, không dư dòng trống.
// Câu có dòng mã (%@ ... id=, %[MÃ]) ngay trên thì dòng đó đi cùng câu.
function keoDoan(chu, k) {
  let [s, e] = keoLaMuc(k) ? [k.dau, k.cuoi] : keoThu(chu, k.dau, k.cuoi);
  while (s < e && /\s/.test(chu[s])) s++;  // dau có thể nằm ở xuống dòng của dòng trước
  const dongDau = chu.lastIndexOf("\n", s - 1) + 1;
  if (/^[ \t]*$/.test(chu.slice(dongDau, s))) s = dongDau;
  while (k.loai === "bai" && s > 1 && chu[s - 1] === "\n") {
    const tren = chu.lastIndexOf("\n", s - 2) + 1, dong = chu.slice(tren, s - 1);
    if (!/^[ \t]*%/.test(dong) || !((MAU_ID && MAU_ID.test(dong.trim())) || ID_TU_NHAN.test(dong))) break;
    s = tren;
  }
  let het = chu.indexOf("\n", e);
  if (het < 0) het = chu.length;
  if (/^[ \t]*$/.test(chu.slice(e, het))) e = Math.min(het + 1, chu.length);
  e += chu.slice(e).match(/^(?:[ \t]*\n)+/)?.[0].length || 0;
  return {s, e};
}

// Bỏ các đoạn bo (đã xếp theo thứ tự, không chồng nhau) rồi chèn chen vào vị trí vt (toạ độ văn bản cũ, là biên của một đoạn).
// Trả về khoảng cần thay trong văn bản cũ, chữ thay vào, và vị trí đoạn chèn trong văn bản mới.
function keoGhep(chu, bo, vt, chen, cuoiFile) {
  const lo = Math.min(bo.length ? bo[0].s : vt, vt ?? Infinity), hi = Math.max(bo.length ? bo[bo.length - 1].e : vt, vt ?? 0);
  let out = "", pos = lo, a = -1, b = -1;
  const them = den => {
    if (vt !== null && a < 0 && vt <= den) {
      out += chu.slice(pos, vt);
      pos = vt;
      let ct = (chu.slice(Math.max(0, lo - 2), lo) + out).slice(-2), c = chen;
      if (!c.endsWith("\n")) c += "\n";
      if (cuoiFile) { if (ct.length && ct[ct.length - 1] !== "\n") c = "\n\n" + c; else if (ct.length > 1 && ct[0] !== "\n") c = "\n" + c; }
      else if (!/\n[ \t]*\n$/.test(c)) c += "\n";
      a = lo + out.length;
      out += c;
      b = lo + out.length;
    }
    out += chu.slice(pos, den);
    pos = den;
  };
  for (const r of bo) { them(r.s); pos = r.e; }
  them(hi);
  return {lo, hi, moi: out, a, b};
}

function keoSua(kq) {
  soan.operation(() => soan.replaceRange(kq.moi, soan.posFromIndex(kq.lo), soan.posFromIndex(kq.hi)));
  khoaDong = null;
  capNhat();
}

// Nháy các khối nằm trong đoạn văn bản [a, b) của văn bản mới.
function keoDanhDau(a, b) {
  for (const k of tt.khoi) {
    if (!k.o || k.cuoi <= a || k.cuoi > b) continue;
    k.o.classList.remove("vua-keo");
    void k.o.offsetWidth;
    k.o.classList.add("vua-keo");
  }
}

// Các khối liền nhau gộp thành một đoạn (kể cả phần ẩn giữa chúng).
function keoDoanNhom(chu, nhom) {
  const ra = [];
  nhom.forEach((k, j) => {
    const d = keoDoan(chu, k), t = ra[ra.length - 1];
    if (t && nhom[j - 1].i === k.i - 1) t.e = Math.max(t.e, d.e); else ra.push(d);
  });
  return ra;
}
const keoChepChu = (chu, ds) => ds.map(({s, e}) => chu.slice(s, e).replace(/\n?$/, "\n")).join("");
const keoCatNgang = (chu, ds) => ds.some(({s, e}) => keoLe(chu.slice(s, e)).length);
const keoConDung = nhom => nhom.length && nhom.every(k => tt.khoi[k.i] === k);  // văn bản đổi thì khối cũ không còn dùng được
const KEO_CAT_NGANG = "Phần này cắt ngang một môi trường LaTeX (\\begin ... \\end), hãy chuyển ở Toàn bộ code.";

// ---------- Thao tác ----------

// Thả cả nhóm vào chỗ trước khối thứ chiSo (bằng số khối là thả xuống cuối), các khối nằm liền nhau theo thứ tự cũ.
function keoDi(nhom, chiSo) {
  if (!keoCoThe() || !keoConDung(nhom)) return false;
  const ds = tt.khoi, co = new Set(nhom), vt = nhom[0].i;
  while (chiSo > 0 && chiSo < ds.length && co.has(ds[chiSo]) && co.has(ds[chiSo - 1])) chiSo++;  // thả vào giữa nhóm thì tính là sau nhóm đó
  if (keoLienNhau(nhom) && chiSo >= vt && chiSo <= vt + nhom.length) return false;
  const chu = soan.getValue(), bo = keoDoanNhom(chu, nhom), cuoiFile = chiSo >= ds.length;
  if (keoCatNgang(chu, bo)) { bao(KEO_CAT_NGANG, true); return false; }
  const pos = cuoiFile ? keoDoan(chu, ds[ds.length - 1]).e : keoDoan(chu, ds[chiSo]).s;
  const kq = keoGhep(chu, bo, pos, keoChepChu(chu, bo), cuoiFile);
  keoBoChon();
  keoSua(kq);
  keoDanhDau(kq.a, kq.b);
  return true;
}

function keoNhanDoi(nhom) {
  if (!keoCoThe() || !keoConDung(nhom)) return;
  const chu = soan.getValue(), bo = keoDoanNhom(chu, nhom), cuoi = bo[bo.length - 1].e;
  if (keoCatNgang(chu, bo)) return bao(KEO_CAT_NGANG, true);
  const doan = keoChepChu(chu, bo), coTrong = /\n[ \t]*\n$/.test(doan), ten = keoTenNhom(nhom);
  const kq = keoGhep(chu, [], cuoi, (coTrong || cuoi >= chu.length ? "" : "\n") + doan, false);
  keoBoChon();
  keoSua(kq);
  keoDanhDau(kq.a, kq.b);
  keoHienBao(`Đã nhân đôi ${ten}.`);
}

// Một soan.operation nên một lần Ctrl+Z là lấy lại hết. Khai báo đầu file và \end{document} nằm ngoài mọi khối.
function keoXoa(nhom) {
  if (!keoCoThe() || !keoConDung(nhom)) return;
  const chu = soan.getValue(), ten = keoTenNhom(nhom), bo = keoDoanNhom(chu, nhom);
  keoBoChon();
  soan.operation(() => {
    for (const {s, e} of bo.reverse()) {
      const giu = keoLe(chu.slice(s, e)).map(x => x.chu).join("\n");
      soan.replaceRange(giu && `${giu}\n`, soan.posFromIndex(s), soan.posFromIndex(e));
    }
  });
  khoaDong = null;
  capNhat();
  keoHienBao(`Đã xóa ${ten}.`);
}

// Xóa có tiêu đề thì hỏi: cả mục hay chỉ tiêu đề. (x, y) là chỗ hiện bảng hỏi.
function keoHoiXoa(nhom, x, y) {
  if (!keoCoThe()) return bao("Xong dòng đang sửa rồi hãy xóa.", true);
  const soMuc = nhom.filter(keoLaMuc).length, ca = keoMoRong(nhom);
  if (!soMuc || ca.length === nhom.length) return keoXoa(nhom);
  if (typeof anGoiY === "function") anGoiY();
  moMenu(null, [
    {ten: `Xóa ${soMuc > 1 ? `cả ${soMuc} mục` : "cả mục"} (${ca.length} khối)`, nguy: true, lam: () => keoXoa(ca)},
    {ten: soMuc === nhom.length ? "Chỉ xóa tiêu đề" : `Chỉ xóa ${nhom.length} khối đã chọn`, nguy: true, lam: () => keoXoa(nhom)},
  ], [x, y]);
}

function keoChep(nhom) {
  const chu = soan.getValue(), van = keoDoanNhom(chu, nhom).map(({s, e}) => chu.slice(s, e).trimEnd()).join("\n\n");
  const xong = () => bao(`Đã sao chép ${keoTenNhom(nhom)}.`);
  const du = () => {
    const o = document.createElement("textarea");
    o.value = van;
    document.body.append(o);
    o.select();
    try { document.execCommand("copy"); xong(); } catch { bao("Không sao chép được.", true); }
    o.remove();
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(van).then(xong, du); else du();
}

// Chỗ thả khi chuyển lên (huong < 0) hay xuống một bậc, null nếu không chuyển được. Cả một mục thì nhảy qua mục anh em kề bên.
function keoChoLenXuong(nhom, huong) {
  if (!keoLienNhau(nhom)) return null;
  const [k] = nhom, a = k.i, b = a + nhom.length;  // [a, b)
  if (!keoLaMuc(k) || nhom.length !== keoCaMuc(k).length) return huong < 0 ? (a > 0 ? a - 1 : null) : (b < tt.khoi.length ? b + 1 : null);
  if (huong > 0) {
    const sau = tt.khoi[b];
    return sau && sau.cap === k.cap ? b + keoCaMuc(sau).length : null;
  }
  for (let i = a - 1; i >= 0; i--) {
    const x = tt.khoi[i];
    if (keoLaMuc(x) && x.cap <= k.cap) return x.cap === k.cap ? i : null;
  }
  return null;
}

function keoLenXuong(nhom, huong) {
  const cho = keoChoLenXuong(nhom, huong);
  if (cho !== null) keoDi(nhom, cho);
}

// Thông báo có nút Hoàn tác (bao() chỉ hiện chữ).
function keoHienBao(chu) {
  if (!keoO) {
    keoO = document.createElement("div");
    keoO.id = "keo-bao";
    keoO.setAttribute("role", "status");
    keoO.innerHTML = '<span></span><button type="button">Hoàn tác</button><small>Ctrl+Z</small>';
    keoO.children[1].onclick = () => { keoAnBao(); hoanTac(false); };
    document.body.append(keoO);
  }
  keoO.firstChild.textContent = chu;
  keoO.hidden = false;
  clearTimeout(keoHenBao);
  keoHenBao = setTimeout(keoAnBao, 8000);
}

function keoAnBao() {
  clearTimeout(keoHenBao);
  if (keoO) keoO.hidden = true;
}

// ---------- Nút trên khối ----------

// Gọi từ veKhoi. Câu và lý thuyết thì nút nằm trên đầu khối (cha); tiêu đề và đoạn chữ thì là cụm nút nổi ở góc.
function keoGanNut(k, cha) {
  k.o.classList.toggle("da-chon", !!keoDaChon()?.tap.has(k.i));
  const tay = document.createElement("button"), xoa = document.createElement("button"), ten = keoTenNhom([k]);
  tay.type = xoa.type = "button";
  tay.className = "keo-tay";
  tay.innerHTML = KEO_BIEU_TUONG;
  tay.title = keoLaMuc(k) ? "Giữ chuột kéo để chuyển cả mục. Ctrl+bấm để chọn nhiều khối" : "Giữ chuột kéo để đổi chỗ. Ctrl+bấm để chọn nhiều khối";
  tay.setAttribute("aria-label", `Kéo ${ten} để đổi chỗ`);
  xoa.className = "keo-xoa";
  xoa.innerHTML = bieuTuong("xoa");
  xoa.title = `Xóa ${ten} (nếu đang chọn nhiều khối thì xóa cả nhóm)`;
  xoa.setAttribute("aria-label", `Xóa ${ten}`);
  if (cha === k.o) {
    const noi = document.createElement("div");
    noi.className = "keo-noi";
    noi.append(tay, xoa);
    cha.append(noi);
  } else {
    cha.prepend(tay);
    cha.append(xoa);
  }
}

const keoKhoiTai = o => tt.khoi[+o.dataset.i];

// Ctrl hay Shift + bấm vào khối thì chọn, không mở sửa dòng (nghe ở pha bắt để chạy trước trình nghe của theo-dong.js).
$("vung-dong").addEventListener("mousedown", e => {
  if ((e.ctrlKey || e.metaKey || e.shiftKey) && e.target.closest?.(".khoi")) e.preventDefault();  // khỏi bôi đen chữ
}, true);

$("vung-dong").addEventListener("click", e => {
  const o = e.target.closest?.(".khoi");
  if (o && (e.ctrlKey || e.metaKey || e.shiftKey) && !e.target.closest(".sua, .keo-xoa")) {
    e.preventDefault();
    e.stopPropagation();
    if (!keoCoThe()) return bao("Xong dòng đang sửa rồi hãy chọn câu.", true);
    const k = keoKhoiTai(o);
    if (k) keoBamChon(k, e);
    return;
  }
  const xoa = e.target.closest?.(".keo-xoa");
  if (xoa) {
    e.stopPropagation();
    const k = keoKhoiTai(xoa.closest(".khoi")), r = xoa.getBoundingClientRect();
    if (k) keoHoiXoa(keoNhom(k), r.left, r.bottom);
    return;
  }
  if (e.target.closest?.(".keo-tay")) return;
  keoBoChon();  // bấm thường vào chỗ khác thì bỏ chọn, bấm vào dòng vẫn mở sửa như cũ
  if (o) keoNeo = {tep: tt.tep, i: +o.dataset.i, thanh: false};
}, true);

document.addEventListener("keydown", e => {
  if (!keoDaChon() || keoDangKeo || e.target.closest?.("input, textarea, select, dialog, .CodeMirror") || document.querySelector(".bang-menu")) return;
  if (e.key === "Escape") { keoBoChon(); return; }
  if (e.key === "Delete" && keoCoThe()) {
    e.preventDefault();
    const nhom = keoKhoiChon(), o = e.target.closest?.("#ds-bai button") || nhom[0].o, r = o.getBoundingClientRect();
    keoHoiXoa(nhom, r.left + 24, Math.max(r.top, 80) + 24);
  }
});

// ---------- Kéo thả ----------
// Cùng một cách cho vùng Theo dòng và danh sách ở thanh bên (d.ben): phần tử thứ i ứng với khối thứ i.

let keoVuaKeo = false;  // vừa kéo xong ở thanh bên thì bỏ cú bấm đi kèm
const keoPhanTu = d => (d.ben ? [...$("ds-bai").querySelectorAll("button")] : tt.khoi.map(k => k.o));
const keoKhung = d => (d.ben ? $("ds-bai").parentElement : $("vung-dong"));

function keoCapNhatVach() {
  const d = keoDangKeo, ds = keoPhanTu(d), khung = keoKhung(d), vt = d.nhom[0].i;
  let i = 0;
  for (; i < ds.length; i++) {
    const r = ds[i].getBoundingClientRect();
    if (d.y < r.top + r.height / 2) break;
  }
  d.chiSo = i;
  const vo = keoLienNhau(d.nhom) && i >= vt && i <= vt + d.nhom.length;
  d.vach.hidden = vo;
  if (vo) return;
  const r = ds[Math.min(i, ds.length - 1)].getBoundingClientRect(), y = (i < ds.length ? r.top - (d.ben ? 1 : 5) : r.bottom) - khung.getBoundingClientRect().top + khung.scrollTop;
  d.vach.style.top = `${Math.max(0, y - 1)}px`;
}

function keoVong() {
  const d = keoDangKeo;
  if (!d || !d.dang) return;
  const vung = keoKhung(d), r = vung.getBoundingClientRect(), mep = 56;
  const toc = d.y < r.top + mep ? -Math.ceil((r.top + mep - d.y) / 4) : d.y > r.bottom - mep ? Math.ceil((d.y - (r.bottom - mep)) / 4) : 0;
  if (toc) { vung.scrollTop += Math.max(-24, Math.min(24, toc)); keoCapNhatVach(); }
  d.vong = requestAnimationFrame(keoVong);
}

function keoMoKhi(d, bat) {
  const ds = keoPhanTu(d);
  for (const k of d.nhom) ds[k.i]?.classList.toggle(d.ben ? "keo-mo" : "dang-keo", bat);
}

function keoKetThuc(tha) {
  const d = keoDangKeo;
  if (!d) return;
  keoDangKeo = null;
  cancelAnimationFrame(d.vong);
  document.removeEventListener("pointermove", keoDiChuyen);
  document.removeEventListener("pointerup", keoNha);
  document.removeEventListener("pointercancel", keoHuy);
  document.removeEventListener("keydown", keoPhim, true);
  document.body.classList.remove("dang-keo-khoi");
  d.vach?.remove();
  if (!d.dang) return;
  keoMoKhi(d, false);
  keoVuaKeo = true;
  setTimeout(() => { keoVuaKeo = false; });
  if (tha && !d.vach.hidden && keoCoThe()) keoDi(d.nhom, d.chiSo);
}

function keoDiChuyen(e) {
  const d = keoDangKeo;
  if (!d || e.pointerId !== d.id) return;
  d.y = e.clientY;
  if (!d.dang) {
    if (Math.abs(e.clientY - d.y0) < 5 && Math.abs(e.clientX - d.x0) < 5) return;
    d.dang = true;
    d.vach = document.createElement("div");
    d.vach.className = "keo-vach";
    keoKhung(d).append(d.vach);
    keoMoKhi(d, true);
    document.body.classList.add("dang-keo-khoi");
    d.vong = requestAnimationFrame(keoVong);
  }
  keoCapNhatVach();
}

const keoNha = e => { if (keoDangKeo && e.pointerId === keoDangKeo.id) keoKetThuc(true); };
const keoHuy = () => keoKetThuc(false);
function keoPhim(e) {
  if (e.key !== "Escape") return;
  e.preventDefault();
  e.stopPropagation();
  keoKetThuc(false);
}

function keoBatDau(e, k, ben) {
  keoDangKeo = {nhom: keoMoRong(keoNhom(k)), ben, id: e.pointerId, x0: e.clientX, y0: e.clientY, y: e.clientY, dang: false, chiSo: -1};
  document.addEventListener("pointermove", keoDiChuyen);
  document.addEventListener("pointerup", keoNha);
  document.addEventListener("pointercancel", keoHuy);
  document.addEventListener("keydown", keoPhim, true);
}

$("vung-dong").addEventListener("pointerdown", e => {
  const tay = e.target.closest?.(".keo-tay");
  if (!tay || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;  // có phím bổ trợ là để chọn, không kéo
  e.preventDefault();
  if (!keoCoThe()) return bao("Xong dòng đang sửa rồi hãy kéo câu.", true);
  const k = keoKhoiTai(tay.closest(".khoi"));
  if (k) keoBatDau(e, k, false);
});

// ---------- Thanh bên trái ----------

const keoKhoiNut = e => { const b = e.target.closest?.("button"); return b ? tt.khoi[+b.dataset.i] : null; };

$("ds-bai").addEventListener("pointerdown", e => {
  const k = keoKhoiNut(e);
  if (k && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && keoCoThe()) keoBatDau(e, k, true);
});

// Bấm thường vẫn nhảy tới khối (app.js); Ctrl, Shift + bấm thì chọn.
$("ds-bai").addEventListener("click", e => {
  const k = keoKhoiNut(e);
  if (!k) return;
  if (keoVuaKeo) return e.stopPropagation();
  if (e.ctrlKey || e.metaKey || e.shiftKey) {
    e.stopPropagation();
    if (tt.cheDo !== "dong") return bao("Chuyển sang Theo dòng để chọn, kéo thả và xóa khối.", true);
    keoBamChon(k, e, true);
  } else {
    keoBoChon();
    keoNeo = {tep: tt.tep, i: k.i, thanh: true};
  }
}, true);

// ---------- Menu chuột phải ----------

function keoMenu(k, x, y) {
  if (typeof anGoiY === "function") anGoiY();
  const chon = keoNhom(k), nhom = keoMoRong(chon), ten = keoTenNhom(nhom), coMuc = chon.some(keoLaMuc) && nhom.length > chon.length;
  const xoa = !coMuc ? [{ten: `Xóa ${ten}`, nguy: true, phim: chon.length > 1 ? "Delete" : "", lam: () => keoXoa(nhom)}]
    : [{ten: `Xóa ${ten}`, nguy: true, lam: () => keoXoa(nhom)},
      {ten: chon.length === 1 ? "Chỉ xóa tiêu đề" : `Chỉ xóa ${chon.length} khối đã chọn`, nguy: true, lam: () => keoXoa(chon)}];
  moMenu(null, [
    {ten: `Chuyển ${ten} lên`, bat: () => keoChoLenXuong(nhom, -1) !== null, lam: () => keoLenXuong(nhom, -1)},
    {ten: `Chuyển ${ten} xuống`, bat: () => keoChoLenXuong(nhom, 1) !== null, lam: () => keoLenXuong(nhom, 1)},
    {ten: `Nhân đôi ${ten}`, lam: () => keoNhanDoi(nhom)},
    {ten: `Sao chép ${ten}`, lam: () => keoChep(nhom)},
    null,
    ...xoa,
  ], [x, y]);
}

$("vung-dong").addEventListener("contextmenu", e => {
  const o = e.target.closest?.(".khoi");
  if (!o || e.target.closest(".sua, .anh-dong") || !keoCoThe()) return;
  const k = keoKhoiTai(o);
  if (!k) return;
  e.preventDefault();
  keoMenu(k, e.clientX, e.clientY);
});

$("ds-bai").addEventListener("contextmenu", e => {
  const k = keoKhoiNut(e);
  if (!k || !keoCoThe()) return;
  e.preventDefault();
  keoMenu(k, e.clientX, e.clientY);
});

// ---------- Ctrl+Z, Ctrl+Y ở Theo dòng ----------
// CodeMirror đang ẩn nên không tự nhận phím; ô nhập chữ và PDF vẫn hoàn tác theo cách riêng của chúng.
document.addEventListener("keydown", e => {
  const phim = e.key.toLowerCase();
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented || (phim !== "z" && phim !== "y")) return;
  if (tt.cheDo !== "dong" || !tt.tep?.la_tex || tt.dangSua || document.body.classList.contains("che-do-pdf") || e.target.closest?.("input, textarea, select, dialog, .CodeMirror, .sua")) return;
  e.preventDefault();
  keoAnBao();
  hoanTac(phim === "y" || e.shiftKey);
});
