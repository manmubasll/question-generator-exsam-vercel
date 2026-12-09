import React, { useState } from "react";
import * as pdfjs from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import * as XLSX from "xlsx";
pdfjs.GlobalWorkerOptions.workerSrc = worker;

type Student = {
  page: number;
  name: string;
  id: string;
  className: string;
  answers: { answer: string | null; note?: string }[];
};
const LETTERS = ["A", "B", "C", "D", "E"];
const escapeHtml = (value: string) => String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const KoreksiLJKPage: React.FC = () => {
  const [count, setCount] = useState(40);
  const [optionCount, setOptionCount] = useState(4);
  const [keys, setKeys] = useState<string[]>(Array(40).fill(""));
  const [school, setSchool] = useState("");
  const [subject, setSubject] = useState("");
  const [exam, setExam] = useState("PENILAIAN SUMATIF");
  const [copies, setCopies] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const options = LETTERS.slice(0, optionCount);
  const filled = keys.slice(0, count).filter(Boolean).length;

  const printLJK = () => {
    setError("");
    const sheets = Array.from({ length: copies }, (_, copy) => {
      const questions = Array.from({ length: count }, (_, i) =>
        '<div class="q"><b>' + (i + 1) + '.</b>' +
        options.map((o) => '<span>' + o + '</span>').join("") + '</div>'
      ).join("");
      return '<section><header><strong class="sheet-title">LEMBAR JAWABAN SISWA</strong><b>' + escapeHtml(school || "NAMA SEKOLAH / MADRASAH") +
        '</b><strong>' + escapeHtml(exam) + '</strong><small>' + escapeHtml(subject) +
        '</small></header><div class="id"><div>Nama: _______________________</div><div>Nomor Peserta: ________________</div><div>Kelas: _______________________</div><div>Hari/Tanggal: _________________</div></div>' +
        '<div class="instructions"><b>PETUNJUK PENGISIAN LJK</b><ol><li>Isi nama, nomor peserta, dan kelas dengan lengkap dan jelas.</li><li>Gunakan pensil 2B. Hitamkan bulatan pilihan sampai penuh, tebal, dan tidak melewati batas.</li><li>Pilih hanya satu jawaban untuk setiap nomor soal.</li><li>Jika mengganti jawaban, hapus bekas arsiran sampai bersih sebelum menghitamkan pilihan baru.</li><li>Jangan melipat, merobek, mencoret, atau mengotori lembar jawaban.</li><li>Pastikan semua jawaban sudah sesuai sebelum LJK dikumpulkan.</li></ol></div><div class="grid">' +
        questions + '</div><footer>Jumlah soal: ' + count + ' • Lembar ' + (copy + 1) + '</footer></section>';
    }).join("");
    const html = '<!doctype html><html><head><meta charset="utf-8"><style>' +
      '@page{size:A4;margin:9mm}*{box-sizing:border-box}body{font:10px Arial;margin:0}section{height:279mm;display:flex;flex-direction:column;page-break-after:always}section:last-child{page-break-after:auto}header{text-align:center;border-bottom:3px double;padding:4mm;margin-bottom:4mm}header b,header strong{display:block}header b{font-size:16px}header strong{font-size:13px;margin:2mm}.sheet-title{font-size:15px!important;font-weight:700;letter-spacing:.4px;margin:0 0 3mm!important}.id{display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin:2mm 0 3mm}.instructions{border:1px solid #777;padding:2mm 3mm;margin:0 0 3mm;font-size:8px;line-height:1.3}.instructions b{display:block;margin-bottom:1mm;font-size:9px}.instructions ol{margin:0;padding-left:5mm}.instructions li{margin:.4mm 0}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:1.5mm;align-content:start;flex:1}.q{height:7.5mm;border:1px solid #aaa;display:flex;align-items:center;justify-content:flex-start;gap:2mm;padding:0 1.5mm}.q b{min-width:7mm}.q span{border:1px solid;border-radius:50%;width:5.5mm;height:5.5mm;display:inline-flex;align-items:center;justify-content:center;font-size:7px}footer{text-align:center;border-top:1px solid #aaa;padding-top:2mm}' +
      '</style></head><body>' + sheets + '</body></html>';
    const win = window.open("", "_blank");
    if (!win) { setError("Izinkan pop-up browser untuk mencetak LJK."); return; }
    win.document.write(html);
    win.document.close();
    win.onload = () => win.print();
    setError("");
  };

  const scan = async () => {
    if (!file) { setError("Pilih PDF hasil scan LJK."); return; }
    if (filled !== count) { setError("Kunci jawaban belum lengkap."); return; }
    setBusy(true);
    setError("");
    setStudents([]);
    const done: Student[] = [];
    let pdf: pdfjs.PDFDocumentProxy | null = null;
    try {
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) throw new Error("Unggah file PDF hasil pemindaian LJK.");
      pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      if (pdf.numPages < 1 || pdf.numPages > 50) throw new Error("PDF harus berisi 1 sampai 50 halaman.");
      for (let i = 1; i <= pdf.numPages; i++) {
        setMessage("Memproses halaman " + i + " dari " + pdf.numPages + "...");
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Gagal memproses halaman PDF.");
        await page.render({ canvasContext: ctx, viewport }).promise;
        const imageBase64 = canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
        const response = await fetch("/api/grade-answer-sheet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64, mimeType: "image/jpeg", questionCount: count, optionKeys: options }),
        });
        const rawResponse = await response.text();
        let data: any;
        try { data = JSON.parse(rawResponse); } catch { throw new Error("Server tidak mengirim hasil yang dapat dibaca untuk halaman " + i + "."); }
        if (!response.ok) throw new Error(data.error || "Gagal membaca halaman " + i + ".");
        const raw = Array.isArray(data.answers) ? data.answers : [];
        done.push({
          page: i,
          name: data.student?.name || "",
          id: data.student?.studentNumber || "",
          className: data.student?.className || "",
          answers: Array.from({ length: count }, (_, n) => {
            const found = raw.find((v: any) => Number(v.number) === n + 1);
            const value = String(found?.answer || "").toUpperCase();
            return { answer: options.includes(value) ? value : null, note: found?.note || (!value ? "Tidak terbaca" : "") };
          }),
        });
        setStudents([...done]);
        page.cleanup();
      }
      setMessage(done.length + " lembar selesai dibaca. Periksa hasil sebelum menetapkan nilai.");
    } catch (e: any) {
      setError(e.message || "Gagal membaca PDF.");
    } finally {
      if (pdf) await pdf.destroy();
      setBusy(false);
    }
  };

  const score = (student: Student) => {
    const correct = student.answers.filter((a, i) => a.answer === keys[i] && !a.note).length;
    const review = student.answers.filter((a) => !a.answer || Boolean(a.note)).length;
    return { correct, review, wrong: count - correct - review, value: Math.round(correct / count * 100) };
  };

  const exportExcel = () => {
    const summary = [
      ["Halaman", "Nama", "Nomor Peserta", "Kelas", "Benar", "Salah", "Perlu Dicek", "Nilai"],
      ...students.map((s) => {
        const v = score(s);
        return [s.page, s.name, s.id, s.className, v.correct, v.wrong, v.review, v.value];
      }),
    ];
    const detail = [
      ["Halaman", "Nama", "Nomor", "No. Soal", "Kunci", "Jawaban", "Status"],
      ...students.flatMap((s) => s.answers.map((a, i) => [
        s.page, s.name, s.id, i + 1, keys[i], a.answer || "",
        !a.answer || a.note ? "Perlu Dicek" : a.answer === keys[i] ? "Benar" : "Salah",
      ])),
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), "Rekap Nilai");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(detail), "Rincian Jawaban");
    XLSX.writeFile(wb, "Rekap-Koreksi-LJK-Otomatis.xlsx");
  };

  return <div className="space-y-5">
    <section className="rounded-2xl bg-emerald-800 p-6 text-white">
      <h1 className="text-2xl font-bold">KOREKSI LJK OTOMATIS</h1>
      <p>Fitur mandiri tanpa login dan tanpa membuat soal melalui Generator AI.</p>
    </section>
    <section className="rounded-xl border bg-white p-5 space-y-3">
      <h2 className="font-bold text-lg">1. Atur LJK</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label>Jumlah soal (1–100)<input type="number" min="1" max="100" value={count} onChange={(e) => {
          const n = Math.max(1, Math.min(100, Number(e.target.value) || 1));
          setCount(n); setKeys((old) => Array.from({ length: n }, (_, i) => old[i] || "")); setStudents([]);
        }} className="mt-1 w-full border rounded p-2" /></label>
        <label>Pilihan<select value={optionCount} onChange={(e) => {
          const n = Number(e.target.value); setOptionCount(n);
          setKeys((old) => old.map((v) => LETTERS.slice(0, n).includes(v) ? v : "")); setStudents([]);
        }} className="mt-1 w-full border rounded p-2"><option value="3">A–C</option><option value="4">A–D</option><option value="5">A–E</option></select></label>
        <label>Jumlah lembar cetak<input type="number" min="1" max="200" value={copies} onChange={(e) => setCopies(Math.max(1, Math.min(200, Number(e.target.value) || 1)))} className="mt-1 w-full border rounded p-2" /></label>
        <label>Nama sekolah<input value={school} onChange={(e) => setSchool(e.target.value)} className="mt-1 w-full border rounded p-2" /></label>
        <label>Mata pelajaran<input value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-1 w-full border rounded p-2" /></label>
        <label className="sm:col-span-2">Nama ujian<input value={exam} onChange={(e) => setExam(e.target.value)} className="mt-1 w-full border rounded p-2" /></label>
      </div>
    </section>
    <section className="rounded-xl border bg-white p-5 space-y-3">
      <div className="flex justify-between"><h2 className="font-bold text-lg">2. Isi Kunci Jawaban</h2><b>{filled}/{count}</b></div>
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
        {Array.from({ length: count }, (_, i) => <label key={i} className="flex gap-2 items-center border rounded p-2">{i + 1}
          <select value={keys[i] || ""} onChange={(e) => setKeys((old) => old.map((v, n) => n === i ? e.target.value : v))} className="min-w-0 flex-1 border rounded p-1">
            <option value="">-</option>{options.map((o) => <option key={o}>{o}</option>)}
          </select>
        </label>)}
      </div>
      <button onClick={printLJK} className="rounded bg-emerald-700 text-white px-4 py-2">Buat / Simpan LJK PDF</button>
      <p className="text-sm text-gray-600">LJK kosong dapat dibuat tanpa mengisi kunci jawaban. Setelah jendela cetak terbuka, pilih tujuan printer “Save as PDF / Simpan sebagai PDF”, lalu simpan untuk dibagikan kepada siswa.</p>
    </section>
    <section className="rounded-xl border bg-white p-5 space-y-3">
      <h2 className="font-bold text-lg">3. Unggah PDF LJK Siswa</h2>
      <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm space-y-1">
        <b>Petunjuk agar LJK terbaca saat dikoreksi otomatis:</b>
        <ol className="list-decimal pl-5">
          <li>Gunakan LJK PDF yang dibuat dari aplikasi ini; satu halaman untuk satu siswa.</li>
          <li>Siswa mengisi identitas dengan jelas dan menghitamkan satu bulatan sampai penuh menggunakan pensil 2B.</li>
          <li>Hapus arsiran yang salah sampai bersih. Jangan memberi tanda silang atau lingkaran tipis.</li>
          <li>Pindai seluruh halaman dengan posisi tegak, tidak terpotong, tidak miring, dan hasilnya tajam serta terang.</li>
          <li>Gabungkan halaman siswa dalam satu PDF. Hindari foto buram, bayangan, lipatan, atau coretan.</li>
        </ol>
        <p>Hasil pembacaan AI tetap perlu diperiksa guru, terutama jawaban yang ditandai “Perlu Dicek”.</p>
      </div>
      <p className="text-sm">Satu halaman PDF untuk satu siswa. Maksimal 50 halaman.</p>
      <label className="flex flex-col items-center gap-2 border-2 border-dashed rounded-xl p-5 bg-blue-50 cursor-pointer">
        <b>{file?.name || "Pilih PDF hasil scan"}</b>
        <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { setFile(e.target.files?.[0] || null); setStudents([]); setError(""); }} />
      </label>
      <button onClick={scan} disabled={!file || busy || filled !== count} className="rounded bg-blue-700 text-white px-4 py-2 disabled:opacity-40">{busy ? "Sedang memproses..." : "Baca & Koreksi Semua LJK"}</button>
      {message && <p className="text-sm text-blue-700">{message}</p>}
      {error && <p className="text-sm text-rose-700">{error}</p>}
    </section>
    {students.length > 0 && <section className="rounded-xl border bg-white p-5 space-y-3">
      <div className="flex justify-between"><h2 className="font-bold text-lg">4. Rekap Hasil ({students.length})</h2><button onClick={exportExcel} className="rounded bg-emerald-700 text-white px-3 py-2">Unduh Excel</button></div>
      <p className="text-sm bg-amber-50 p-3 rounded">Pembacaan memakai AI visual. Guru perlu memeriksa hasil yang meragukan sebelum menetapkan nilai.</p>
      <div className="overflow-x-auto"><table className="w-full text-sm border-collapse"><thead><tr>{["Hal.", "Nama", "Nomor Peserta", "Kelas", "Benar", "Salah", "Cek", "Nilai"].map((x) => <th key={x} className="border p-2">{x}</th>)}</tr></thead>
        <tbody>{students.map((s) => { const v = score(s); return <tr key={s.page}>
          {[s.page, s.name || "Tidak terbaca", s.id, s.className, v.correct, v.wrong, v.review, v.value].map((x, i) => <td key={i} className="border p-2">{x}</td>)}
        </tr>; })}</tbody></table></div>
    </section>}
  </div>;
};
