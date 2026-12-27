"""Biên dịch bằng xelatex.

MiKTeX trên máy này hỏng khi đường dẫn hay tên file có dấu tiếng Việt, nên luôn biên dịch trong
thư mục tạm không dấu, với file chính mang tên không dấu.
"""
import os
import re
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

import loi

CHEP_KEM = {".tex", ".sty", ".cls", ".bib", ".bbl", ".bst", ".def", ".cfg", ".clo", ".fd", ".ltx", ".tikz", ".pgf",
            ".png", ".jpg", ".jpeg", ".pdf", ".eps", ".mps", ".ttf", ".otf", ".csv", ".dat", ".txt"}
GIOI_HAN = 300 * 1024 * 1024  # mở nhanh file nằm trong thư mục lớn như Downloads thì không chép cả thư mục
TEN_CHINH = "suatexchinh"
MOI_LUOT = 150  # giây
MAX_THU_MUC = 3000
MAX_MAU = 50 * 1024 * 1024


def chep_nguon(nguon: Path, tam: Path) -> bool:
    """Chép file nguồn cạnh file .tex, gần trước xa sau. Trả về False nếu thư mục quá lớn, phải bỏ bớt."""
    tong = 0
    for noi, con, tep in os.walk(nguon):
        con[:] = sorted(x for x in con if not x.startswith("."))
        for ten in tep:
            f = Path(noi) / ten
            if f.suffix.lower() not in CHEP_KEM:
                continue
            tong += f.stat().st_size
            if tong > GIOI_HAN:
                return False
            dich = tam / f.relative_to(nguon)
            dich.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(f, dich)
    return True


def chep_them(da: dict, tam: Path):
    """Các thư mục mẫu dùng chung của dự án, chép phẳng vào chỗ biên dịch."""
    for ten in da["xuat"]["chep_them"]:
        for f in (da["goc"] / ten).iterdir():
            if f.is_file():
                shutil.copy(f, tam / f.name)


def tim_mau(thu_muc: Path) -> dict:
    """Các file .sty, .cls gần file .tex: tìm từ thư mục chứa nó đi ngược lên, mỗi nấc xuống tối đa 3 tầng.
    Tự duyệt bằng os.scandir (thứ tự như os.walk) vì os.walk hỏi ổ đĩa thêm một lần cho mỗi thư mục con, chậm gấp đôi."""
    thay, da_qua, so_thu_muc = {}, set(), 0

    def duyet(noi: str, sau: int):
        nonlocal so_thu_muc
        con, tep = [], []
        try:
            with os.scandir(noi) as it:
                for e in it:
                    try:
                        la_tm = e.is_dir()
                    except OSError:
                        la_tm = False
                    (con if la_tm else tep).append(e)
        except OSError:
            return
        so_thu_muc += 1
        if so_thu_muc > MAX_THU_MUC or noi in da_qua:
            return
        da_qua.add(noi)
        for e in tep:
            if e.name.lower().endswith((".sty", ".cls")):
                thay.setdefault(e.name, Path(noi))
        if sau < 3:
            for e in con:
                if not e.name.startswith((".", "_")) and not e.is_symlink():
                    duyet(e.path, sau + 1)

    for cha in [thu_muc, *list(thu_muc.parents)[:4]]:
        duyet(str(cha), 0)
    return thay


def ten_can(chu: str) -> set:
    """Tên file .sty, .cls mà một đoạn LaTeX gọi bằng usepackage, RequirePackage, documentclass."""
    goi = re.findall(r"(?m)^[^%\n]*\\(?:usepackage|RequirePackage)(?:\[[^\]]*\])?\{([^}]+)\}", chu)
    lop = re.findall(r"(?m)^[^%\n]*\\documentclass(?:\[[^\]]*\])?\{([^}]+)\}", chu)
    return {f"{x.strip()}.sty" for g in goi for x in g.split(",")} | {f"{x.strip()}.cls" for x in lop}


def ten_can_theo_thu_tu(chu: str) -> list:
    """Như ten_can nhưng giữ thứ tự gọi, để biết gói nào nạp trước."""
    ra = []
    for m in re.finditer(r"(?m)^[^%\n]*\\(usepackage|RequirePackage|documentclass)(?:\[[^\]]*\])?\{([^}]+)\}", chu):
        duoi = ".cls" if m.group(1) == "documentclass" else ".sty"
        for x in m.group(2).split(","):
            if f"{x.strip()}{duoi}" not in ra:
                ra.append(f"{x.strip()}{duoi}")
    return ra


_nho_thay = {}  # thư mục chứa file .tex -> (lúc dò, nơi tìm gói); dò thư mục không rẻ nên giữ ít giây


def noi_dung_mau(tex: Path, chu: str) -> str:
    """Nội dung các .sty, .cls mà file gọi (kể cả gói mà gói đó gọi tiếp), theo thứ tự LaTeX nạp: gói được gọi nạp xong
    rồi mới đến phần còn lại của gói gọi nó. Để giao diện đoán đúng nhãn và bộ đếm của mẫu. Không tìm được gói nào thì trả chuỗi rỗng."""
    khoa = str(tex.parent)
    luc, thay = _nho_thay.get(khoa, (0, None))
    if thay is None or time.time() - luc > 20:
        try:
            thay = tim_thay(tex)
        except OSError:
            thay = {}
        _nho_thay[khoa] = (time.time(), thay)
    da, ra = set(), []

    def nap(ten: str, sau: int):
        if ten in da or ten not in thay or sau > 6:
            return
        da.add(ten)
        try:
            nd = (thay[ten] / ten).read_text(encoding="utf-8", errors="replace")
        except OSError:
            return
        for con in ten_can_theo_thu_tu(nd):
            nap(con, sau + 1)
        ra.append(nd)

    for ten in ten_can_theo_thu_tu(chu.split("\\begin{document}")[0]):
        nap(ten, 0)
    return "\n".join(ra)


def chep_goi(thay: dict, ten: str, tam: Path):
    """Chép thư mục chứa gói `ten` vào chỗ biên dịch, không ghi đè file đã có."""
    for f in thay[ten].iterdir():
        if f.is_file() and f.suffix.lower() in CHEP_KEM and not (tam / f.name).exists():
            shutil.copy(f, tam / f.name)


def chep_phu_thuoc(tam: Path, thay: dict, sau_toi_da: int = 6):
    """Dò các gói mà .sty, .cls đã có trong chỗ biên dịch gọi tiếp (lõi dùng chung như tritoan.sty), chép những gói còn thiếu.
    Gói hệ thống như amsmath không có trong `thay` thì bỏ qua. Giới hạn số vòng để không lặp mãi."""
    da_xet = set()
    for _ in range(sau_toi_da):
        moi = False
        for f in list(tam.iterdir()):
            if f.suffix.lower() not in (".sty", ".cls") or f.name in da_xet:
                continue
            da_xet.add(f.name)
            try:
                chu = f.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            for ten in ten_can(chu):
                if ten in thay and not (tam / ten).exists():
                    chep_goi(thay, ten, tam)
                    moi = True
        if not moi:
            return


def chep_mau(tex: Path, chu: str, tam: Path, thay: dict = None):
    """Mở nhanh không có cấu hình dự án: lấy mẫu gần file nhất, không có thì lấy trong thư viện mẫu.
    Chép kèm các file nằm cạnh mẫu, rồi các gói mà mẫu đó gọi tiếp."""
    thay = thay or tim_thay(tex)
    for ten in ten_can(chu) - {f.name for f in tam.iterdir()}:
        if ten in thay:
            chep_goi(thay, ten, tam)
    chep_phu_thuoc(tam, thay)


def tim_thay(tex: Path) -> dict:
    """Nơi tìm gói còn thiếu: gần file .tex trước, rồi đến thư viện mẫu."""
    return {**loi.cac_mau()["noi"], **tim_mau(tex.parent)}


def them_mau(nguon: Path, ghi_de: bool = False) -> dict:
    """Chép mẫu vào thư viện, không lấy thư mục con. Tên mẫu theo file .sty, .cls đầu tiên trong thư mục."""
    if not nguon.is_dir():
        raise ValueError(f"Không tìm thấy thư mục {nguon}")
    tep = [f for f in sorted(nguon.iterdir()) if f.is_file() and f.suffix.lower() in CHEP_KEM]
    chinh = [f for f in tep if f.suffix.lower() in (".sty", ".cls")]
    if not chinh:
        raise ValueError(f"Thư mục {nguon.name} không có file .sty hay .cls nào nên không phải là mẫu.")
    if sum(f.stat().st_size for f in tep) > MAX_MAU:
        raise ValueError(f"Thư mục {nguon.name} quá lớn. Chọn thư mục chỉ chứa mẫu.")
    ten = chinh[0].stem
    dich = loi.THU_VIEN / ten
    if dich.exists() and not ghi_de:
        return {"trung": ten}
    dich.mkdir(exist_ok=True)
    for f in tep:
        shutil.copy(f, dich / f.name)
    return {"ten": ten}


def chep_hinh(da: dict, chu: str, tam: Path):
    """Hình của dự án ghi đường dẫn tính từ một thư mục chung, không nằm cạnh file .tex."""
    hinh = da["xuat"].get("hinh")
    if not hinh:
        return
    for duong in re.findall(rf"\\{hinh['lenh']}\{{([^}}]+)\}}", chu):
        nguon = da["goc"] / hinh["goc"] / duong
        if nguon.is_file():
            (tam / duong).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(nguon, tam / duong)


def trich_log(chu_log: str) -> str:
    loi_tex = [m.group(0) for m in re.finditer(r"^! .*(?:\n.*){0,4}", chu_log, re.M)][:3]
    return "\n".join(loi_tex) or "LaTeX dừng mà không ghi lý do."


LENH_LOI_GIAI = ("loigiai", "giai", "huongdan")
MOI_TRUONG_LOI_GIAI = re.compile(r"\\begin\{(loigiai|solution|giai)\*?\}.*?\\end\{\1\*?\}", re.S)


def mau_hieu_banhs(than: str, tam: Path) -> bool:
    r"""Mẫu mà file gọi (kể cả mẫu mà mẫu đó gọi tiếp) có xử lý \BANHS không. Chỉ nhìn các gói file thật sự dùng."""
    if re.search(r"\\(?:ifdefined|ifx)\s*\\BANHS|\\@ifundefined\{BANHS\}", than):
        return True
    cho, da = list(ten_can(than)), set()
    while cho:
        ten = cho.pop()
        if ten in da:
            continue
        da.add(ten)
        f = tam / ten
        if not f.is_file():
            continue
        chu = f.read_text(encoding="utf-8", errors="replace")
        if "BANHS" in chu:
            return True
        cho += ten_can(chu)
    return False


def bo_loi_giai(chu: str, them: tuple = ()) -> str:
    r"""Bỏ \loigiai{...}, \giai{...}, \huongdan{...} (đúng cặp ngoặc) và môi trường loigiai, solution.
    Giữ nguyên số dòng, để số dòng trong báo lỗi LaTeX vẫn khớp file gốc."""
    ten = "|".join(re.escape(x) for x in dict.fromkeys((*LENH_LOI_GIAI, *them)))
    mau, ra, vt = re.compile(rf"\\(?:{ten})(?![a-zA-Z@])[ \t]*\{{"), [], 0
    for m in mau.finditer(chu):
        dau_dong = chu.rfind("\n", 0, m.start()) + 1
        if m.start() < vt or re.search(r"(?<!\\)%", chu[dau_dong:m.start()]):
            continue  # nằm trong khối vừa bỏ, hoặc trong ghi chú
        i, sau = m.end(), 1
        while i < len(chu) and sau:
            c = chu[i]
            if c == "\\":
                i += 1
            elif c == "%":
                h = chu.find("\n", i)
                i = len(chu) if h < 0 else h
                continue
            elif c == "{":
                sau += 1
            elif c == "}":
                sau -= 1
            i += 1
        if sau:
            continue  # ngoặc không đóng: để nguyên cho LaTeX báo lỗi
        ra.append(chu[vt:m.start()] + "\n" * chu.count("\n", m.start(), i))
        vt = i
    chu = "".join(ra) + chu[vt:]
    return MOI_TRUONG_LOI_GIAI.sub(lambda m: "\n" * m.group(0).count("\n"), chu)


# File LaTeX ghi ra rồi lượt sau đọc lại: còn khác lúc đầu lượt thì mục lục, tham chiếu, số trang chưa chắc đúng.
DUOI_PHU = {".aux", ".toc", ".out", ".lof", ".lot", ".loa", ".nav", ".snm", ".thm"}


def doc_phu(tam: Path) -> dict:
    """{đường dẫn tính từ tam: nội dung} các file phụ."""
    return {f.relative_to(tam).as_posix(): f.read_bytes() for f in tam.rglob("*") if f.suffix.lower() in DUOI_PHU and f.is_file()}


def kho_phu(tex: Path, ban: str) -> Path:
    """Nơi giữ file phụ của lần biên dịch thành công trước (theo file và bản), ở thư mục tạm của máy."""
    return loi.duong_nhap(tex, ban).with_suffix(".phu")


def nap_phu(kho: Path, tam: Path) -> bool:
    co = False
    try:
        for f in kho.rglob("*"):
            if f.is_file() and f.suffix.lower() in DUOI_PHU:
                dich = tam / f.relative_to(kho)
                if not dich.exists():
                    dich.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy(f, dich)
                    co = True
    except OSError:
        pass
    return co


def cat_phu(kho: Path, phu: dict):
    try:
        shutil.rmtree(kho, ignore_errors=True)
        for ten, nd in phu.items():
            (kho / ten).parent.mkdir(parents=True, exist_ok=True)
            (kho / ten).write_bytes(nd)
    except OSError:
        pass  # chỉ để lần sau nhanh hơn


def chay_xelatex(tam: Path, co_san: bool) -> tuple:
    """Chạy đủ số lượt để mục lục và tham chiếu đúng, trả về (xong, nhật ký).
    Dừng khi một lượt ghi file phụ ra y như lúc đọc vào, tối đa 3 lượt. Có file phụ lần trước (co_san) thì thường một lượt là đủ.
    Chưa có: ít nhất hai lượt, lượt đầu không xuất PDF vì chắc chắn còn lượt sau."""
    pdf, log = tam / f"{TEN_CHINH}.pdf", tam / f"{TEN_CHINH}.log"
    truoc = doc_phu(tam)
    for luot in range(3):
        them = ["-no-pdf"] if luot == 0 and not co_san else []
        pdf.unlink(missing_ok=True)
        subprocess.run(["xelatex", *them, "-interaction=nonstopmode", "-halt-on-error", f"{TEN_CHINH}.tex"], cwd=tam,
                       capture_output=True, timeout=MOI_LUOT, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        chu_log = log.read_text(encoding="utf-8", errors="replace") if log.exists() else ""
        # Kiểm tra "Output written": MiKTeX có lúc đổ vỡ mà vẫn để lại một PDF hỏng.
        co_loi = bool(re.search(r"^! ", chu_log, re.M))
        xong = "Output written" in chu_log and not co_loi and (bool(them) or pdf.exists())
        if co_loi:
            return False, chu_log  # lỗi LaTeX thì chạy nữa cũng vậy
        sau = doc_phu(tam)
        if xong and not them and sau == truoc and not re.search(r"Rerun to get|Please \(?re\)?run", chu_log):
            break
        truoc = sau
    return xong, chu_log


def bien_dich(tex: Path, chu: str, ban: str, dich: Path = None) -> tuple:
    """Trả về (được hay không, nhật ký). File có documentclass thì dịch thẳng, file mảnh thì bọc trước.
    dich là nơi ghi PDF; không nêu thì ghi vào đường thành phẩm, mặc định là cạnh file .tex."""
    da = loi.DA
    manh = loi.la_file_manh(chu)
    than, lech = loi.boc_manh(chu) if manh else (chu, 0)
    dich = dich or loi.duong_pdf(tex, ban)
    with tempfile.TemporaryDirectory(prefix="xuat_", ignore_cleanup_errors=True) as ten_tam:
        tam = Path(ten_tam)
        du = chep_nguon(tex.parent, tam)
        chep_them(da, tam)
        chep_hinh(da, chu, tam)
        if da["xuat"]["chep_them"]:
            chep_phu_thuoc(tam, tim_thay(tex))  # chỉ bổ sung gói thiếu, không đè file của dự án
        else:
            chep_mau(tex, than, tam)
        lenh_ban = da["xuat"]["ban"].get(ban, "")
        if "BANHS" in lenh_ban and not mau_hieu_banhs(than, tam):
            than = bo_loi_giai(than, (da["cau"]["loi_giai"],))  # mẫu không biết \BANHS: tự bỏ lời giải khỏi bản tạm để biên dịch
        # Lệnh chọn bản để cùng dòng đầu, để số dòng trong báo lỗi vẫn khớp file gốc.
        (tam / f"{TEN_CHINH}.tex").write_text(lenh_ban + than, encoding="utf-8")
        kho = kho_phu(tex, ban)
        san_co = set(doc_phu(tam))  # file phụ nằm sẵn trong nguồn (hiếm), không phải do lần biên dịch trước
        co_san = nap_phu(kho, tam)
        try:
            xong, chu_log = chay_xelatex(tam, co_san)
            if not xong and co_san:  # file phụ cũ có thể làm hỏng lượt này: bỏ đi, biên dịch lại từ đầu như lần đầu
                for ten in set(doc_phu(tam)) - san_co:
                    (tam / ten).unlink()
                xong, chu_log = chay_xelatex(tam, False)
        except FileNotFoundError:
            return False, "Máy này chưa cài xelatex nên chưa xuất được PDF."
        except subprocess.TimeoutExpired:
            return False, "xelatex chạy quá lâu nên đã dừng. Kiểm tra file .tex rồi xuất lại."
        pdf = tam / f"{TEN_CHINH}.pdf"
        if not xong:
            ghi_chu = "" if du else "\nThư mục quá lớn nên app không chép hết file kèm theo sang chỗ biên dịch."
            return False, loi.tru_dong(trich_log(chu_log), lech) + ghi_chu
        cat_phu(kho, {t: nd for t, nd in doc_phu(tam).items() if t not in san_co})
        dich.parent.mkdir(parents=True, exist_ok=True)
        try:
            shutil.copy(pdf, dich)
        except PermissionError:
            return False, f"File {dich.name} đang mở trong trình đọc PDF. Đóng file rồi xuất lại."
    return True, f"OK -> {dich}"
