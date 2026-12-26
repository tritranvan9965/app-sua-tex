"use strict";
// Chế độ Theo dòng: hiện cả file thành các khối (mục, lý thuyết, bài, câu) và từng dòng đã hiện công thức.
// Mỗi dòng nhớ vị trí trong file, nên sửa ở đây là sửa thẳng vào nội dung file, lưu và xuất vẫn đi qua app.js như bình thường.
// Khối chỉ vẽ khi gần khung nhìn và được bỏ khi đi xa, để file ngân hàng dài không chậm.

const MOI_DONG_MOT_HANG = /^(align|gather|equation)\*?$/;  // các dòng công thức, tách theo dấu \\
const GIU_NGUYEN = /^(tikzpicture|tabular|tabularx|longtable|figure|minipage)\*?$/;  // giữ nguyên cả khối
const DANH_SACH = /^(cacy|enumerate|itemize|choices)\*?$/;
const BO_DONG = /^(?:\\(?:newpage|clearpage|pagebreak|baimoi|noindent|medskip|bigskip|smallskip|centering|hfill|par|maketitle|tableofcontents|newline)(?![a-zA-Z])|\\[vh]space\*?\{[^{}]*\}|\\(?:setcounter|addtocounter)\{[^{}]*\}\{[^{}]*\}|\s)+$/;  // chỉ là lệnh trình bày, không có chữ

// Môi trường nào là một khối. Tên viết thường, không có dấu *. Khối của dự án (cau.moi_truong) tính là Bài.
const KHOI_BAI = {bt: "Bài", bai: "Bài", baitap: "Bài", exercise: "Bài", problem: "Bài", ex: "Câu", cau: "Câu", cauhoi: "Câu", question: "Câu",
  vd: "Ví dụ", vidu: "Ví dụ", example: "Ví dụ", tn: "Câu", ds: "Câu", tln: "Câu"};
// Khối dùng chung một bộ đếm (mẫu tritoan: trắc nghiệm, đúng sai, trả lời ngắn cùng đếm "Câu n"). Khối khác đếm theo tên của nó.
const DEM_CHUNG = {tn: "cau", ds: "cau", tln: "cau"};
const KHOI_LT = {kienthuc: "Kiến thức", lythuyet: "Lý thuyết", phuongphap: "Phương pháp", dinhnghia: "Định nghĩa", definition: "Định nghĩa",
  dinhly: "Định lý", theorem: "Định lý", tinhchat: "Tính chất", property: "Tính chất", menhde: "Mệnh đề", proposition: "Mệnh đề", hequa: "Hệ quả",
  corollary: "Hệ quả", bode: "Bổ đề", lemma: "Bổ đề", chuy: "Chú ý", remark: "Chú ý", note: "Chú ý", nhanxet: "Nhận xét", proof: "Chứng minh", chungminh: "Chứng minh"};
const CAP_MUC = {chapter: 0, part: 0, tieude: 0, section: 1, phan: 1, subsection: 2, dang: 2, subsubsection: 3, paragraph: 3, muc: 3};
// Mục loại câu của mẫu tritoan, không có đối số.
const MUC_SAN = {muctl: "Bài tập tự luận", muctn: "Trắc nghiệm nhiều phương án", mucds: "Câu hỏi đúng sai", muctln: "Câu hỏi trả lời ngắn"};
const LENH_LOI_GIAI = ["\\giai{", "\\huongdan{", "\\loigiai{"];

// File không dùng môi trường: nhận theo chữ ở đầu dòng, ví dụ "Câu 1.", "Bài 3:", "Phần II", "Lý thuyết".
const DAU_DONG = /^[ \t]*(?:\\textbf\{|\{\\bf\s+)?\s*(?:(Câu|Bài tập|Bài|Ví dụ)\s+(\d+)|((?:Phần|Chương|Chuyên đề|Dạng)\s+[\dIVXLA-Z]|Lý thuyết|Lí thuyết|Kiến thức|Bài tập)(?!\p{L}))/gimu;

// Che ghi chú và verbatim bằng dấu cách cùng độ dài, để tìm lệnh không vấp vào đó mà vị trí vẫn đúng với file.
const che = s => s.replace(/[^\n]/g, " ");
const matNa = chu => chu.replace(/(?<!\\)%.*$/gm, che).replace(/\\begin\{verbatim\}[\s\S]*?\\end\{verbatim\}/g, che);

function quetVung(chu, a, b, phan, ds) {
  let i = a, batDau = a, math = false, sau = 0, nhan = "";
  const dsMuc = [];  // danh sách đang mở, để biết \item hiện a) hay dấu chấm
  const dong = (cuoi, kieu = "chu") => {
    let d = batDau, c = cuoi;
    while (d < c && /\s/.test(chu[d])) d++;
    while (c > d && /\s/.test(chu[c - 1])) c--;
    if (c > d && chu[d] !== "%" && !BO_DONG.test(chu.slice(d, c))) ds.push({dau: d, cuoi: c, phan, kieu, nhan});  // dòng chỉ có ghi chú thì không hiện
    nhan = "";
  };
  while (i < b) {
    const ch = chu[i];
    if (ch === "%") { const h = chu.indexOf("\n", i); i = h < 0 || h > b ? b : h; continue; }
    if (ch === "$") { math = !math; i++; continue; }
    if (ch === "{") { sau++; i++; continue; }
    if (ch === "}") { sau--; i++; continue; }
    if (ch === "\n" && !math && sau === 0) { dong(i); batDau = ++i; continue; }
    if (ch !== "\\") { i++; continue; }
    if (chu.startsWith("\\\\", i)) {
      if (!math && sau === 0) { dong(i); i += 2; batDau = i; } else i += 2;
      continue;
    }
    if (!math && sau === 0) {
      if (chu.startsWith("\\[", i)) {
        const e = chu.indexOf("\\]", i);
        i = e < 0 ? b : e + 2;
        continue;
      }
      // Phương án trắc nghiệm: mỗi phương án một dòng riêng, chỉ sửa phần chữ, không đụng ngoặc của lệnh.
      const tn = chu.slice(i, i + 12).match(/^\\(paaa|paa|pa|choice)(?![a-zA-Z])/);
      if (tn) {
        let j = i + tn[0].length;
        while (/\s/.test(chu[j] || "")) j++;
        if (chu[j] === "{") {
          dong(i);
          let so = 0;
          while (chu[j] === "{" && j < b) {
            const k = dongNgoac(chu, j);
            if (k < 0) break;
            const raw = chu.slice(j + 1, k);
            ds.push({dau: j + 1, cuoi: k, phan, kieu: "chu", nhan: `${String.fromCharCode(65 + so++)}.`, pa: true, dung: /\\(?:dung|True)(?![a-zA-Z])/.test(raw)});
            j = k + 1;
            while (/\s/.test(chu[j] || "")) j++;
          }
          i = j;
          batDau = j;
          continue;
        }
      }
      const m = chu.slice(i, i + 40).match(/^\\(begin|end)\{([^}]*)\}/);
      if (m && m[1] === "begin" && GIU_NGUYEN.test(m[2])) {
        const e = chu.indexOf(`\\end{${m[2]}}`, i);
        i = e < 0 ? b : e + m[2].length + 6;
        continue;
      }
      if (m && m[1] === "begin" && MOI_DONG_MOT_HANG.test(m[2])) {
        dong(i);
        const dauTrong = i + m[0].length, e = chu.indexOf(`\\end{${m[2]}}`, i);
        if (e < 0) { i = b; batDau = b; continue; }
        batDau = dauTrong;
        let j = dauTrong, ngoac = 0;
        while (j < e) {
          if (chu[j] === "{") ngoac++;
          else if (chu[j] === "}") ngoac--;
          if (chu[j] === "\\") {
            if (chu[j + 1] === "\\" && ngoac === 0) { dong(j, "align"); j += 2; batDau = j; continue; }
            j += 2;
            continue;
          }
          j++;
        }
        dong(e, "align");
        i = e + m[2].length + 6;
        batDau = i;
        continue;
      }
      if (m) {  // khung như cacy, enumerate: ẩn đi, không hiện thành hàng
        dong(i);
        i += m[0].length;
        const thamSo = chu.slice(i, i + 40).match(/^\s*[([][^)\]\n]*[)\]]/);
        if (m[1] === "begin" && thamSo) i += thamSo[0].length;
        if (DANH_SACH.test(m[2])) {
          if (m[1] === "begin") dsMuc.push({ten: m[2], so: 0}); else dsMuc.pop();
        }
        batDau = i;
        continue;
      }
      if (chu.startsWith("\\item", i) && !/[a-zA-Z]/.test(chu[i + 5] || "")) {
        dong(i);
        i += 5;
        batDau = i;
        const t = dsMuc[dsMuc.length - 1];
        nhan = !t || t.ten === "itemize" ? "•" : `${String.fromCharCode(97 + t.so++)})`;
        continue;
      }
    }
    i += 2;
  }
  dong(b);
}

// Dòng của một khối: phần đề, rồi lời giải nếu có.
function tachDong(chu, m, a, b, ds) {
  const dsGiai = [...LENH_LOI_GIAI, LOI_GIAI].map(l => [l, m.indexOf(l, a)]).filter(([, d]) => d >= 0 && d < b).sort((x, y) => x[1] - y[1]);
  if (!dsGiai.length) return quetVung(chu, a, b, "de", ds);
  const [lenh, d] = dsGiai[0], k = dongNgoac(m, d + lenh.length - 1);
  if (k < 0 || k > b) return quetVung(chu, a, b, "de", ds);
  quetVung(chu, a, d, "de", ds);
  quetVung(chu, d + lenh.length, k, "giai", ds);
  quetVung(chu, k + 1, b, "giai", ds);
}

const gonTen = s => s.replace(/\\[a-zA-Z]+\*?|[{}$\\]/g, " ").replace(/\s+/g, " ").trim();

// Mã câu: theo nhãn của dự án nếu có; không thì tự nhận "%@ ... id=MÃ | ..." ở dòng trên câu,
// hoặc "%[MÃ]" ngay sau \begin{...} cùng dòng (kiểu ex_test).
const ID_TU_NHAN = /^\s*%@(?:.*?[\s|])?id=([^ |\n]+)/;
function idTruoc(chu, d) {
  let c = d;
  while (c > 0 && /\s/.test(chu[c - 1])) c--;
  const tren = chu.slice(chu.lastIndexOf("\n", c - 1) + 1, c);
  const ma = (MAU_ID && tren.match(MAU_ID)) || tren.match(ID_TU_NHAN);
  if (ma) return ma[1];
  const het = chu.indexOf("\n", d);
  const cung = chu.slice(d, het < 0 ? chu.length : het).match(/^\\begin\{[^}]*\}(?:\[[^\]\n]*\])?\s*%\s*\[([^\]\n]+)\]/);
  return cung ? cung[1].trim() : null;
}

// Lệnh mục (khớp nhóm 1 của MAU trong phanTichFile): lệnh nào có \setcounter{X}{n} trong định nghĩa thì gặp nó là đặt lại bộ đếm X.
const LENH_MUC = new Set(["chapter", "part", "section", "subsection", "subsubsection", "paragraph", "phan", "dang", "tieude", "muc"]);

// Đọc khai báo trong mẫu (.sty mà file gọi, theo thứ tự nạp) rồi đến phần đầu file .tex; khai sau ghi đè khai trước, như LaTeX.
// Trả về khaiBao: môi trường -> {nhan, dem} (chữ "Câu \thecau" tìm được kể cả khi nằm trong macro như \tt@daucau)
// và datLai: lệnh mục -> [[bộ đếm, số]].
function docKhaiBao(van) {
  const v = matNa(van), macro = {}, moiTruong = {}, khaiBao = {}, datLai = {};
  const nhomSau = j => {  // bỏ khoảng trắng và [..], rồi lấy nhóm {..} kế tiếp: {nd, het}
    for (;;) {
      while (/\s/.test(v[j] || "")) j++;
      if (v[j] !== "[") break;
      const e = v.indexOf("]", j);
      if (e < 0) return null;
      j = e + 1;
    }
    if (v[j] !== "{") return null;
    const k = dongNgoac(v, j);
    return k < 0 ? null : {nd: v.slice(j + 1, k), het: k + 1};
  };
  const DINH_NGHIA = /\\(?:(?:re|provide)?newcommand|DeclareRobustCommand)\*?\s*\{?\\([A-Za-z@]+)\}?|\\(?:re)?newenvironment\*?\s*\{([A-Za-z]+)\}|\\(?:[gex]?def)\\([A-Za-z@]+)[^{\n]*|\\let\\([A-Za-z@]+)\s*=?\s*\\([A-Za-z@]+)/g;
  for (let t; (t = DINH_NGHIA.exec(v));) {
    if (t[5]) { if (t[5] in macro) macro[t[4]] = macro[t[5]]; continue; }  // \let\cu\moi: cu giữ định nghĩa của moi lúc đó
    const g = nhomSau(t.index + t[0].length);
    if (!g) continue;
    if (t[2]) moiTruong[t[2].toLowerCase()] = g.nd;
    else macro[t[1] || t[3]] = g.nd;
    DINH_NGHIA.lastIndex = g.het;
  }
  const LENH = /\\([A-Za-z@]+)/g;
  const lan = (nd, sau, bo) => {  // đi theo các macro trong nd (tối đa vài tầng), bo(chuỗi) trả giá trị khác rỗng thì dừng
    const r = bo(nd);
    if (r || sau > 4) return r;
    for (const c of nd.matchAll(LENH)) if (macro[c[1]] !== undefined) { const r2 = lan(macro[c[1]], sau + 1, bo); if (r2) return r2; }
    return null;
  };
  for (const [ten, nd] of Object.entries(moiTruong)) {
    const ma = lan(nd, 0, s => s.match(/(Câu|Bài tập|Bài|Ví dụ)\s*\\the([A-Za-z]+)/));
    if (ma) khaiBao[ten] = {nhan: ma[1] === "Bài tập" ? "Bài" : ma[1], dem: ma[2]};
  }
  for (const ten of LENH_MUC) {
    if (macro[ten] === undefined) continue;
    const ds = [], thu = (nd, sau) => {
      for (const s of nd.matchAll(/\\setcounter\{([A-Za-z]+)\}\{(\d+)\}/g)) ds.push([s[1], +s[2]]);
      if (sau < 3) for (const c of nd.matchAll(LENH)) if (macro[c[1]] !== undefined && c[1] !== ten) thu(macro[c[1]], sau + 1);
    };
    thu(macro[ten], 0);
    if (ds.length) datLai[ten] = ds;
  }
  return {khaiBao, datLai};
}

// Tách cả file thành các khối theo thứ tự. loai là muc (tiêu đề), bai, lt (lý thuyết) hoặc tu-do (phần còn lại).
// sty: nội dung các mẫu .sty mà file gọi (máy chủ gửi kèm khi mở file), để biết nhãn và bộ đếm mà mẫu đặt.
function phanTichFile(chu, sty = "") {
  const m = matNa(chu), khoi = [], dong = [], dem = {};
  const dauTL = m.indexOf("\\begin{document}"), cuoiTL = m.lastIndexOf("\\end{document}");
  const a = dauTL < 0 ? 0 : dauTL + 16, b = cuoiTL < a ? chu.length : cuoiTL;
  const dem1 = ten => (dem[ten] = (dem[ten] || 0) + 1);
  // Mẫu (\renewenvironment{bt}{\tt@daucau}) hay file tự định nghĩa lại khối thì lấy chữ và bộ đếm theo đó.
  const {khaiBao, datLai} = docKhaiBao(`${sty}\n${chu.slice(0, dauTL < 0 ? 0 : dauTL)}`);
  const them = (k, lam) => {
    k.tu = dong.length;
    lam();
    k.den = dong.length;
    if (k.tu < k.den || k.loai !== "tu-do") k.i = khoi.push(k) - 1;
  };
  const themMuc = (cap, nhan, ten, dau, cuoi, oDau, oCuoi) => them({loai: "muc", cap, nhan, ten, dau, cuoi}, () => dong.push({dau: oDau, cuoi: oCuoi, phan: "muc", kieu: "chu", nhan}));
  const themBai = (ten, so, dau, cuoi, vungA, vungB, thongTin = {}) => them({loai: "bai", nhan: `${ten} ${so}`, ten: `${ten} ${so}`, dau, cuoi, ...thongTin}, () => tachDong(chu, m, vungA, vungB, dong));

  const tuDo = (x, y) => {
    const moc = [];
    for (const t of m.slice(x, y).matchAll(DAU_DONG)) moc.push({vt: x + t.index, t});
    let vt = x;
    moc.forEach(({vt: d, t}, i) => {
      const het = moc[i + 1]?.vt ?? y;
      them({loai: "tu-do", dau: vt, cuoi: d}, () => quetVung(chu, vt, d, "de", dong));
      if (t[1]) {
        const ten = t[1][0].toUpperCase() + t[1].slice(1).toLowerCase();
        themBai(ten === "Bài tập" ? "Bài" : ten, +t[2], d, het, d, het, {id: idTruoc(chu, d + m.slice(d, het).search(/\S/))});  // m đã che dòng ghi chú nên nhảy tới đúng chữ "Câu"
        vt = het;
        return;
      }
      let dau = d;
      while (/\s/.test(chu[dau])) dau++;  // d có thể là dòng trống phía trên tiêu đề
      let c = m.indexOf("\n", dau);
      if (c < 0 || c > het) c = het;
      const ch = chu.slice(dau, c).trimEnd();
      if (ch.length > 100) {  // câu dài bắt đầu bằng chữ đó, không phải tiêu đề
        them({loai: "tu-do", dau: d, cuoi: het}, () => quetVung(chu, d, het, "de", dong));
        vt = het;
        return;
      }
      themMuc(1, "", gonTen(ch), d, c, dau, dau + ch.length);
      vt = c;
    });
    them({loai: "tu-do", dau: vt, cuoi: y}, () => quetVung(chu, vt, y, "de", dong));
  };

  const MAU = /\\(?:(chapter|part|section|subsection|subsubsection|paragraph|phan|dang|tieude|baimoi|muc)(?![a-zA-Z])\*?|begin\{([A-Za-z]+)\*?\}|setcounter\{([A-Za-z]+)\}\{(\d+)\}|(phantn|phands|phantln)(?![a-zA-Z])|(muctln|muctn|mucds|muctl)(?![a-zA-Z]))/g;
  MAU.lastIndex = a;
  let vt = a;
  for (let t; (t = MAU.exec(m)) && t.index < b;) {
    const d = t.index;
    if (t[1] === "baimoi") {
      tuDo(vt, d);
      vt = MAU.lastIndex;
      for (const k of Object.keys(dem)) dem[k] = 0;
      continue;
    }
    // Đặt lại số như LaTeX: \setcounter{bt}{0}, và sang PHẦN mới của đề (mẫu tritoan) thì câu về 1.
    if (t[3]) { dem[t[3]] = +t[4]; continue; }
    if (t[5]) { dem.cau = 0; continue; }
    if (t[6]) {
      tuDo(vt, d);
      vt = MAU.lastIndex;
      const ten = MUC_SAN[t[6]];  // dòng không có chữ để sửa, nên tên đi vào nhãn của dòng; Mục lục ghép nhan + ten
      them({loai: "muc", cap: CAP_MUC.muc, nhan: "•", ten, dau: d, cuoi: vt}, () => dong.push({dau: vt, cuoi: vt, phan: "muc", kieu: "chu", nhan: `• ${ten}`}));
      continue;
    }
    if (t[1]) {
      let j = MAU.lastIndex;
      const bo = () => { while (/\s/.test(m[j] || "")) j++; };
      bo();
      if (m[j] === "[") { j = m.indexOf("]", j) + 1; bo(); }
      if (m[j] !== "{") continue;
      let k = dongNgoac(m, j);
      if (k < 0) continue;
      const oDau = t[1] === "tieude" && m[k + 1] === "{" ? k + 1 : j;
      if (oDau !== j) k = dongNgoac(m, oDau);
      if (k < 0) continue;
      tuDo(vt, d);
      const ten = chu.slice(oDau + 1, k), hieu = t[1] === "dang" ? `Dạng ${dem1("dang")}.` : t[1] === "muc" ? "•" : "";
      themMuc(CAP_MUC[t[1]], hieu, gonTen(ten), d, k + 1, oDau + 1, k);
      for (const [x, n] of datLai[t[1]] || []) dem[x] = n;  // lệnh mục của mẫu đặt lại bộ đếm (\dang: câu về 1)
      vt = k + 1;
      MAU.lastIndex = vt;
      continue;
    }
    const ten = t[2], tenThuong = ten.toLowerCase();
    const kb = khaiBao[tenThuong];
    const nhom = kb?.nhan || KHOI_BAI[tenThuong] || (`\\begin{${ten}}` === DAU ? "Bài" : null), lt = !kb && KHOI_LT[tenThuong];
    const boDem = kb?.dem || DEM_CHUNG[tenThuong] || tenThuong;
    if (!nhom && !lt) continue;
    // Tìm \end đúng cặp, vì khối có thể lồng khối cùng tên.
    const CAP = new RegExp(`\\\\(begin|end)\\{${ten}\\*?\\}`, "g");
    CAP.lastIndex = MAU.lastIndex;
    let sau = 1, het = -1;
    for (let c; (c = CAP.exec(m));) {
      sau += c[1] === "begin" ? 1 : -1;
      if (!sau) { het = c.index; break; }
    }
    if (het < 0) continue;
    tuDo(vt, d);
    let dauTrong = MAU.lastIndex;
    const ts = m.slice(dauTrong, dauTrong + 40).match(/^\s*\[([^\]\n]*)\]/);
    if (ts) dauTrong += ts[0].length;
    const cuoi = CAP.lastIndex;
    if (nhom) {
      themBai(nhom, dem1(boDem), d, cuoi, dauTrong, het, {id: idTruoc(chu, d), muc: ts?.[1] || "", tn: /\\(?:paaa?|pa|choice)(?![a-zA-Z])/.test(m.slice(d, cuoi))});
    } else them({loai: "lt", nhan: lt, ten: lt, dau: d, cuoi}, () => tachDong(chu, m, dauTrong, het, dong));
    vt = cuoi;
    MAU.lastIndex = vt;
  }
  tuDo(vt, b);
  return {khoi, dong, soDongDau: dauTL < 0 ? 0 : chu.slice(0, dauTL).split("\n").length};
}

// Cùng một nội dung thì không vẽ công thức lại. Đổi dự án thì macro đổi nên phải xoá (datCauHinh).
const boNhoVe = new Map();
function veDong(raw, kieu) {
  const khoa = `${kieu}|${raw}`;
  let html = boNhoVe.get(khoa);
  if (html === undefined) {
    html = kieu === "align" ? veCongThuc(`\\begin{aligned}${raw}\\end{aligned}`, true) : veNoiDung(raw);
    if (boNhoVe.size > 8000) boNhoVe.clear();
    boNhoVe.set(khoa, html);
  }
  return html;
}

function nutDong(chu, d, thuTu, nhanRieng) {
  const b = document.createElement("button");
  b.className = `dong${d.pa ? " pa" : ""}${d.dung && !anDapAn() ? " dung" : ""}`;  // ẩn đáp án thì đáp án đúng hiện như phương án thường
  b.innerHTML = '<span class="so"></span><span class="nd"></span>';
  b.firstChild.textContent = nhanRieng || d.nhan || "";
  b.lastChild.innerHTML = veDong(chu.slice(d.dau, d.cuoi), d.kieu);
  b.title = "Bấm đúp để sửa dòng này. Bấm một lần để đặt con trỏ chèn gần đó";
  if (thuTu !== null) b.dataset.thuTu = thuTu;
  anhGan(b, chu, d);
  return b;
}

let khoaDong = null;
const caoKhoi = new Map();  // chiều cao đã đo của từng khối, để vẽ lại không làm trang nhảy
const quanKhoi = new IntersectionObserver(muc => muc.forEach(m => {
  const k = tt.khoi[+m.target.dataset.i];
  if (!k || k.o !== m.target) return;
  if (m.isIntersecting) veKhoi(k); else boKhoi(k);
  tdDatNeo();
}), {root: $("vung-dong"), rootMargin: "1000px"});

function taoKhoi(k, chu) {
  const o = document.createElement("section");
  o.className = `khoi ${k.loai}${k.loai === "muc" ? ` cap-${k.cap}` : ""}`;
  o.dataset.i = k.i;
  k.daVe = false;
  o.style.height = `${caoKhoi.get(chu.slice(k.dau, k.cuoi)) || 34 + (k.den - k.tu) * 30}px`;
  k.o = o;
  return o;
}

function veKhoi(k) {
  if (k.daVe) return;
  k.daVe = true;
  const chu = soan.getValue(), o = k.o;
  o.replaceChildren();
  o.style.height = "";
  if (k.loai === "bai" || k.loai === "lt") {
    const dau = document.createElement("div"), ten = document.createElement("strong");
    dau.className = "dau-khoi";
    ten.textContent = k.nhan;
    dau.append(ten);
    for (const [co, chuNhan] of [[k.tn, "Trắc nghiệm"], [k.muc, `Mức ${k.muc}`], [k.id, k.id]]) {
      if (!co) continue;
      const s = document.createElement("span");
      s.textContent = chuNhan;
      dau.append(s);
    }
    if (typeof keoGanNut === "function") keoGanNut(k, dau);
    o.append(dau);
  }
  if (k.loai === "tu-do" || k.loai === "muc") o.setAttribute("aria-label", k.loai === "muc" ? "Tiêu đề" : "Đoạn chữ");
  let phan = "de";
  const anGiai = anDapAn() && !tt.giaiMo.has(k.i);
  for (let i = k.tu; i < k.den; i++) {
    const d = tt.dong[i];
    if (anGiai && d.phan === "giai") {
      if (phan !== "giai") o.append(nutGiaiAn(k));
      phan = "giai";
      continue;
    }
    if (d.phan === "giai" && phan !== "giai") {
      const h = document.createElement("div");
      h.className = "ten-phan";
      h.textContent = "Lời giải";
      o.append(h);
    }
    phan = d.phan;
    o.append(nutDong(chu, d, i));
  }
  if ((k.loai === "tu-do" || k.loai === "muc") && typeof keoGanNut === "function") keoGanNut(k, o);
  caoKhoi.set(chu.slice(k.dau, k.cuoi), o.offsetHeight);
}

// Bản ẩn đáp án: một dòng mảnh thay chỗ lời giải. Bấm vào thì xem tạm lời giải của riêng câu đó.
function nutGiaiAn(k) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "giai-an";
  b.textContent = "Lời giải đã ẩn";
  b.title = "Bấm để xem lời giải của câu này. Bấm nút Ẩn đáp án để hiện lại cho cả file";
  b.onclick = e => {
    e.stopPropagation();
    tt.giaiMo.add(k.i);
    k.daVe = false;
    veKhoi(k);
  };
  return b;
}

function boKhoi(k) {
  if (!k.daVe || tt.dangSua?.khoi === k) return;
  k.daVe = false;
  const cao = k.o.offsetHeight;
  caoKhoi.set(soan.getValue().slice(k.dau, k.cuoi), cao);
  k.o.replaceChildren();
  k.o.style.height = `${cao}px`;
}

// Neo cuộn: vẽ lại vùng (sau khi sửa ảnh, sửa dòng...) thì giữ khối đang ở đầu khung nhìn đúng chỗ cũ, không giữ scrollTop tuyệt đối,
// vì chiều cao các khối phía trên đổi theo (khối chưa vẽ chỉ có chiều cao ước, ảnh tải xong mới có chiều cao thật).
// Neo còn hiệu lực ít giây, mỗi lần chiều cao đổi (ảnh tải xong, khối vừa được vẽ) lại kéo về chỗ cũ; người dùng tự cuộn thì thôi.
let tdNeo = null;  // {i, lech, het}: khối thứ i cách mép trên khung lech điểm ảnh

function tdLayNeo(o) {
  const cac = [...o.querySelectorAll(":scope > .khoi")];
  if (!cac.length || cac.length !== tt.khoi.length) return null;  // số khối đổi (thêm, xóa câu) thì chỉ số cũ không còn đúng
  const vo = o.getBoundingClientRect().top, k = cac.find(x => x.getBoundingClientRect().bottom > vo + 1);
  return k ? {i: +k.dataset.i, lech: k.getBoundingClientRect().top - vo, het: 0} : null;
}

function tdDatNeo() {
  if (!tdNeo) return;
  if (Date.now() > tdNeo.het) { tdNeo = null; return; }
  const o = $("vung-dong"), k = tt.khoi[tdNeo.i];
  if (!k?.o?.isConnected) return;
  const lech = k.o.getBoundingClientRect().top - o.getBoundingClientRect().top - tdNeo.lech;
  if (Math.abs(lech) >= 1) o.scrollTop += lech;
}

const tdHuyNeo = () => { tdNeo = null; };
for (const ten of ["wheel", "touchstart", "pointerdown", "keydown"]) $("vung-dong").addEventListener(ten, tdHuyNeo, {capture: true, passive: true});
$("vung-dong").addEventListener("load", () => tdDatNeo(), true);  // ảnh tải xong làm đổi chiều cao

function veTheoDong(ep = false) {
  if (tt.cheDo !== "dong" || tt.dangSua || $("tim").value.trim()) return;
  const chu = soan.getValue();
  if (!ep && chu === khoaDong) return;
  khoaDong = chu;
  const o = $("vung-dong"), cuon = tt.cuonDen ?? o.scrollTop;
  tdNeo = tt.cuonDen == null ? tdLayNeo(o) : null;  // đổi file thì cuộn theo cuonDen, còn vẽ lại sau khi sửa thì neo theo khối đang nhìn
  tt.cuonDen = null;
  quanKhoi.disconnect();
  if (!tt.tep?.la_tex) {
    o.innerHTML = '<p class="trong">Chọn một file ở thanh bên trái để sửa.</p>';
    return;
  }
  if (!tt.dong.length) {
    o.innerHTML = '<p class="trong">File này chưa có nội dung. Chuyển sang Toàn bộ code để gõ.</p>';
    return;
  }
  const ds = [];
  if (tt.soDongDau) {
    const nut = document.createElement("button");
    nut.className = "dau-file";
    nut.textContent = `Phần khai báo đầu file (${tt.soDongDau} dòng), bấm để xem ở Toàn bộ code`;
    nut.onclick = () => { soan.setCursor(0, 0); datCheDo("code"); };
    ds.push(nut);
  }
  ds.push(...tt.khoi.map(k => taoKhoi(k, chu)));
  o.replaceChildren(...ds);
  o.scrollTop = cuon;
  // Vẽ ngay phần đang nhìn để không nháy trắng, phần còn lại để bộ quan sát lo.
  const day = cuon + o.clientHeight + 200;
  for (const k of tt.khoi) {
    if (k.o.offsetTop > day) break;
    if (k.o.offsetTop + k.o.offsetHeight > cuon - 200) veKhoi(k);
  }
  o.scrollTop = cuon;
  tt.khoi.forEach(k => quanKhoi.observe(k.o));
  if (tdNeo) tdNeo.het = Date.now() + 2500;
  tdDatNeo();
  tdVeConTro();
}

function khoiCuaDong(thuTu) {
  return tt.khoi.find(k => thuTu >= k.tu && thuTu < k.den) || null;
}

// ---------- Con trỏ chèn ----------
// Vạch ngang nhấp nháy nằm giữa hai khối, chỉ vị trí để chèn (câu, hình, dán...). Bấm một lần vào khối thì vạch đứng ở ranh giới gần chỗ bấm nhất
// (nửa trên: trước khối, nửa dưới: sau khối); bấm đúp vào dòng mới mở ô sửa. Phím mũi tên lên/xuống dời vạch.
// Phiên khác dùng: tdViTriChen() cho vị trí ký tự trong file, tdChenTai(viTri, chuoi) để chèn.
let tdConTro = null;  // {tep, g, n}: vạch đứng trước khối thứ g của danh sách khối (g = n là sau khối cuối), n là số khối lúc đặt. {tep, pos} là chờ đổi sang g ở lần vẽ tới.
let tdVach = null, tdDaBao = false;
const tdDs = () => tt.khoi.filter(k => k.loai !== "tu-do");

// Chờ pos: tìm lại g theo vị trí trong văn bản hiện tại (các khối nằm hẳn trước pos).
function tdChotConTro() {
  if (!tdConTro) return;
  const ds = tdDs();
  if (tdConTro.tep !== tt.tep || !ds.length) { tdConTro = null; return; }
  if (tdConTro.pos !== undefined) tdConTro = {tep: tt.tep, g: ds.filter(k => k.cuoi <= tdConTro.pos).length, n: ds.length};
  if (tdConTro.n !== ds.length) tdConTro = null;  // số khối đã đổi, chỉ số cũ không còn đúng
}

function tdVeConTro() {
  tdVach?.remove();
  tdChotConTro();
  if (!tdConTro || tt.cheDo !== "dong") return;
  const ds = tdDs();
  if (!ds[0]?.o?.isConnected) return;
  tdVach ||= Object.assign(document.createElement("div"), {className: "con-tro-chen"});
  if (tdConTro.g < ds.length) ds[tdConTro.g].o.before(tdVach); else ds[ds.length - 1].o.after(tdVach);
}

function tdDatConTro(g, cuon = false) {
  const ds = tdDs();
  if (!ds.length) return;
  tdConTro = {tep: tt.tep, g: Math.max(0, Math.min(ds.length, g)), n: ds.length};
  tdVeConTro();
  if (cuon && tdVach?.isConnected) {
    tdNeo = null;
    const vung = $("vung-dong"), r = tdVach.getBoundingClientRect(), v = vung.getBoundingClientRect();
    if (r.top < v.top + 40) vung.scrollTop -= v.top + 40 - r.top;  // chừa chỗ cho thấy khối liền kề
    else if (r.top > v.bottom - 40) vung.scrollTop += r.top - (v.bottom - 40);
  }
}

// Vị trí ký tự trong file nơi vạch đứng, hoặc null nếu chưa đặt vạch (hay vạch đã mất vì văn bản đổi). Lấy ngay trước khi chèn.
// Là đầu dòng của khối đứng sau vạch (kèm dòng ghi chú % ngay trên, vì đó là mã của khối); vạch đứng cuối thì sau khối cuối.
function tdViTriChen() {
  if (tt.cheDo !== "dong" || !tt.tep?.la_tex) return null;
  tdChotConTro();
  if (!tdConTro) return null;
  const chu = soan.getValue(), ds = tdDs(), g = tdConTro.g;
  if (g >= ds.length) return keoDoan(chu, ds[ds.length - 1]).e;
  let s = keoDoan(chu, ds[g]).s;
  while (s > 0) {
    const dongTren = chu.lastIndexOf("\n", s - 2) + 1;
    if (!/^[ \t]*%/.test(chu.slice(dongTren, s - 1))) break;
    s = dongTren;
  }
  return s;
}

// Chèn chuoi (một hay nhiều khối) tại viTri, tự xuống dòng và chừa dòng trống; con trỏ chèn nằm ngay sau đoạn vừa chèn.
// Trả về vị trí ngay sau đoạn vừa chèn, hoặc -1 nếu không chèn được (đang sửa dở một dòng thì xong dòng đó rồi gọi lại tdViTriChen).
function tdChenTai(viTri, chuoi) {
  const chu = soan.getValue();
  if (tt.dangSua || !chuoi || !Number.isInteger(viTri) || viTri < 0 || viTri > chu.length) return -1;
  let moi = chuoi.replace(/\s+$/, "") + "\n\n";
  if (viTri > 0 && chu[viTri - 1] !== "\n") moi = "\n" + moi;
  const p = soan.posFromIndex(viTri);
  soan.operation(() => soan.replaceRange(moi, p, p));
  const sau = viTri + moi.length;
  tdConTro = {tep: tt.tep, pos: sau};
  khoaDong = null;
  capNhat();
  return sau;
}

// Khối để chèn hình khi chỉ có con trỏ: khối đứng ngay trên vạch (câu vừa xong), không có thì khối đứng dưới. Mục (tiêu đề) không nhận.
function tdKhoiConTro() {
  tdChotConTro();
  if (!tdConTro) return null;
  const ds = tdDs(), g = tdConTro.g;
  return [ds[g - 1], ds[g]].find(k => k && k.loai !== "muc") || null;
}

$("vung-dong").addEventListener("mousedown", e => {
  if (e.detail > 1 && e.target.closest?.(".dong[data-thu-tu]")) e.preventDefault();  // bấm đúp không bôi đen chữ
});

$("vung-dong").addEventListener("click", e => {
  if (e.target.closest?.(".sua, .giai-an, .dau-file, .keo-tay, .keo-xoa, .keo-noi")) return;
  const nut = e.target.closest?.(".dong[data-thu-tu]");
  if (nut && e.detail >= 2) return moDong(+nut.dataset.thuTu);  // bấm đúp: sửa dòng
  const o = e.target.closest?.(".khoi"), k = o && tt.khoi[+o.dataset.i];
  if (!k || k.o !== o || !keoCoThe()) return;
  const ds = tdDs(), r = o.getBoundingClientRect();
  tdDatConTro(k.loai === "tu-do" ? ds.filter(x => x.i < k.i).length : ds.indexOf(k) + (e.clientY > r.top + r.height / 2 ? 1 : 0));
  if (!tdDaBao) { tdDaBao = true; bao("Đã đặt con trỏ chèn. Muốn sửa chữ thì bấm đúp vào dòng đó."); }
});

document.addEventListener("keydown", e => {
  if (!tdConTro || tt.cheDo !== "dong" || $("vung-dong").hidden || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  if (e.target.closest?.("input, textarea, select, dialog, .CodeMirror") || document.querySelector(".bang-menu") || tt.dangSua || !keoCoThe()) return;
  if (e.key === "Escape") { tdConTro = null; tdVeConTro(); return; }
  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
  tdChotConTro();
  if (!tdConTro) return;
  e.preventDefault();
  tdDatConTro(tdConTro.g + (e.key === "ArrowUp" ? -1 : 1), true);
});

let henCuonDong = 0;
$("vung-dong").addEventListener("scroll", () => {
  henCuonDong ||= requestAnimationFrame(() => { henCuonDong = 0; danhDauBai(); });
});

// Khối ở đầu khung nhìn, để biết đang đọc tới đâu.
function khoiTaiCuon() {
  const y = $("vung-dong").scrollTop + 8;
  let hien = null;
  for (const k of tt.khoi) {
    if (!k.o?.isConnected || k.o.offsetTop > y) break;
    if (k.nhan || k.ten) hien = k;
  }
  return hien ?? tt.khoi.find(k => k.nhan || k.ten) ?? null;
}

const CHEN = [["Phân số", "\\dfrac{▮}{}"], ["Căn", "\\sqrt{▮}"], ["Mũ", "^{▮}"], ["≠", "\\ne "], ["≤", "\\le "], ["≥", "\\ge "],
  ["⇔", "\\Leftrightarrow "], ["⇒", "\\Rightarrow "], ["±", "\\pm "]];

function kiemTraDong(s) {
  const sach = s.replace(/\\./g, "");
  let sau = 0;
  for (const ch of sach) {
    if (ch === "{") sau++;
    else if (ch === "}" && --sau < 0) return "Thừa dấu } trong dòng này.";
  }
  if (sau > 0) return "Thiếu dấu } trong dòng này.";
  if ((sach.match(/\$/g) || []).length % 2) return "Thiếu một dấu $ để đóng công thức.";
  return "";
}

function chenVao(o, mau) {
  const dau = o.selectionStart, cuoi = o.selectionEnd, chon = o.value.slice(dau, cuoi);
  const trongCT = (o.value.slice(0, dau).replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 1;
  const moc = mau.indexOf("▮");
  let chen = mau.replace("▮", chon), vt = moc < 0 ? chen.length : moc + chon.length;
  if (!trongCT && tt.dangSua.d.kieu !== "align") { chen = `$${chen}$`; vt++; }
  o.setRangeText(chen, dau, cuoi, "end");
  o.selectionStart = o.selectionEnd = dau + vt;
  o.focus();
  o.dispatchEvent(new Event("input"));
}

function moDong(thuTu) {
  chotDong();
  const d = tt.dong[thuTu], k = khoiCuaDong(thuTu);
  if (!d || !k) return;
  if (d.phan === "giai" && anDapAn() && !tt.giaiMo.has(k.i)) { tt.giaiMo.add(k.i); k.daVe = false; }  // dòng nằm trong lời giải đang ẩn: mở lời giải của câu đó
  veKhoi(k);
  soan.setCursor(soan.posFromIndex(d.dau));
  const goc = soan.getValue().slice(d.dau, d.cuoi);
  const khung = document.createElement("div");
  khung.className = "sua";
  khung.innerHTML = '<div class="ve"></div><textarea spellcheck="false" aria-label="Nội dung dòng"></textarea>' +
    '<div class="chen"></div><p class="canh-bao"></p>' +
    '<div class="nut-sua"><button class="chinh">Xong</button><button>Bỏ sửa</button></div>';
  const [ve, o, chen, cb, nut] = khung.children;
  const veLai = () => {
    ve.innerHTML = veDong(o.value, d.kieu);
    cb.textContent = kiemTraDong(o.value) || (ve.querySelector(".katex-error") ? "Công thức chưa viết đúng, xem chỗ chữ đỏ ở khung trên." : "");
    o.style.height = "auto";
    o.style.height = `${o.scrollHeight + 2}px`;
    capNhatTrangThai();
  };
  o.value = goc;
  o.oninput = veLai;
  o.onkeydown = e => {
    if (e.key === "Escape") { e.preventDefault(); boDong(); }
    else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); chotDong(); }
  };
  CHEN.forEach(([ten, mau]) => {
    const b = document.createElement("button");
    b.textContent = ten;
    b.onclick = () => chenVao(o, mau);
    chen.append(b);
  });
  nut.children[0].onclick = () => chotDong();
  nut.children[1].onclick = boDong;
  k.o.querySelector(`.dong[data-thu-tu="${thuTu}"]`).replaceWith(khung);
  tt.dangSua = {d, o, goc, khoi: k};
  veLai();
  o.focus();
  if (typeof ctmGan === "function") ctmGan(khung, o, d, ve, chen, veLai);
  khung.scrollIntoView({block: "nearest"});
}

function chotDong() {
  const s = tt.dangSua;
  if (!s) return;
  tt.dangSua = null;
  if (s.o.value !== s.goc) soan.replaceRange(s.o.value, soan.posFromIndex(s.d.dau), soan.posFromIndex(s.d.cuoi));
  khoaDong = null;
  capNhat();
}

function boDong() {
  if (!tt.dangSua) return;
  tt.dangSua = null;
  khoaDong = null;
  capNhat();
}

function hienKetQuaTim() {
  chotDong();
  const tu = $("tim").value.trim().toLowerCase().normalize("NFC");
  if (!tu) return veTheoDong(true);
  quanKhoi.disconnect();
  const chu = soan.getValue(), o = $("vung-dong"), thay = [];
  tt.dong.forEach((d, i) => {
    if (anDapAn() && d.phan === "giai") return;  // ẩn đáp án thì tìm cũng không lòi lời giải ra
    if (chu.slice(d.dau, d.cuoi).toLowerCase().normalize("NFC").includes(tu)) thay.push({d, i});
  });
  const dau = document.createElement("p");
  dau.className = "ket-tim";
  dau.textContent = thay.length ? `Có ${thay.length} chỗ${thay.length > 40 ? ", hiện 40 chỗ đầu" : ""}.` : "Không thấy chỗ nào. Thử gõ ít chữ hơn.";
  o.replaceChildren(dau);
  thay.slice(0, 40).forEach(({d, i}) => {
    const k = khoiCuaDong(i), nhan = k?.nhan ? `${k.nhan}${d.phan === "giai" ? ", giải" : ""}` : `Dòng ${soan.posFromIndex(d.dau).line + 1}`;
    const nut = nutDong(chu, d, null, nhan);
    nut.classList.add("tim-thay");
    nut.firstChild.classList.add("rong");
    nut.onclick = () => {
      $("tim").value = "";
      veTheoDong(true);
      if (k) k.o.scrollIntoView({block: "start"});
      moDong(i);
    };
    o.append(nut);
  });
}

function apDungCheDo() {
  const dong = tt.cheDo === "dong" && tt.tep && tt.tep.la_tex;
  $("cd-dong").setAttribute("aria-pressed", tt.cheDo === "dong");
  $("cd-code").setAttribute("aria-pressed", tt.cheDo === "code");
  $("vung-dong").hidden = !dong;
  $("vung-soan").hidden = dong || !tt.tep;
  $("tim").disabled = !dong;
  if (!dong) soan.refresh();
  dapAnGap();
  capNhatRibbon();
}

function datCheDo(m) {
  chotDong();
  tt.cheDo = m;
  bc.cheDo = m;
  luuBoCuc();
  apDungCheDo();
  if (m === "dong") veTheoDong(true);
  else soan.scrollIntoView(null, 120);
}

// Bấm vào PDF: tìm khối chứa chỗ bấm, rồi so chữ ở hàng đó với các dòng để mở đúng dòng.
function bamPdf(trang, tiLeY) {
  const t = tt.mocPdf[trang];
  if (!t) return bao("PDF đang đọc, bấm lại sau giây lát.");
  const y = t.cao * tiLeY;
  let nhan = null;
  for (let p = trang; p >= 1 && nhan === null; p--) {
    const ds = (tt.mocPdf[p]?.moc || []).filter(m => p < trang || m.y + 3 >= y);
    if (ds.length) nhan = ds[ds.length - 1].nhan;
  }
  $("tim").value = "";
  const k = tt.khoi.find(x => x.nhan === nhan && x.loai === "bai");
  if (k) denKhoi(k.i, false); else veTheoDong(true);
  if (tt.cheDo !== "dong") return;
  const tu = new Set(t.chu.filter(x => Math.abs(x.y - y) < 7).map(x => x.s).join(" ").toLowerCase().split(/\s+/).filter(w => w.length > 2));
  const chu = soan.getValue();
  let tot = -1, diem = 1;
  for (let i = k ? k.tu : 0, het = k ? k.den : tt.dong.length; i < het; i++) {
    const d = tt.dong[i], ht = chu.slice(d.dau, d.cuoi).toLowerCase();
    const dd = [...tu].filter(w => ht.includes(w)).length;
    if (dd > diem) { diem = dd; tot = i; }
  }
  if (tot >= 0) {
    khoiCuaDong(tot)?.o.scrollIntoView({block: "nearest"});
    moDong(tot);
  } else bao(k ? `Đã đến ${k.nhan}. Chọn dòng cần sửa ở khung bên trái.` : "Chưa khớp được dòng nào. Tìm bằng ô Tìm chữ trong file.");
}
