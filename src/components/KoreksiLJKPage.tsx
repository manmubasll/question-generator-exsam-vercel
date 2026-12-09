import React, { useMemo, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import * as XLSX from "xlsx";
import { Printer, Upload, FileSpreadsheet, ClipboardList } from "lucide-react";
pdfjsLib.GlobalWorkerOptions.workerSrc = worker;

type Row = { page: number; name: string; id: string; className: string; answers: { number: number; answer: string | null; note?: string }[] };
const LETTERS = ["A", "B", "C", "D", "E"];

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
  const [rows, setRows] = useState<Row[]>([]);
  const options = useMemo(() => LETTERS.slice(0, optionCount), [optionCount]);
  const filled = keys.slice(0, count).filter(Boolean).length;

  const printLJK = () => {
    if (filled !== count) return setError("Lengkapi semua kunci jawaban terlebih dahulu.");
    const sheets = Array.from({ length: copies }, (_, copy) => {
      const questions = Array.from({ length: count }, (_, i) => `<div class="q"><b>${i + 1}.</b>${options.map(o => `<span>${o}</span>`).join("")}</div>`).join("");
      return `<section class="sheet"><header><b>${school || "NAMA SEKOLAH / MADRASAH"}</b><strong>${exam}</strong><small>${subject ? "Mata Pelajaran: " + subject : ""}</small></header>
      <div class="identity"><div>Nama: _______________________</div><div>Nomor Peserta: ________________</div><div>Kelas: _______________________</div><div>Hari/Tanggal: _________________</div></div>
      <p>Hitamkan satu bulatan jawaban dengan pensil 2B. Hapus bersih jika mengganti jawaban.</p><div class="grid">${questions}</div><footer>Jumlah soal: ${count} â¢ Lembar ${copy + 1}</footer></section>`;
    }).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    @page{size:A4;margin:9mm}*{box-sizing:border-box}body{font:10px Arial;margin:0}.sheet{height:279mm;display:flex;flex-direction:column|;page-break-after:always}.sheet:last-child{page-break-after:auto}header{text-align:center;border-bottom:3px double #111;padding:4mm;margin-bottom:4mm}header b,header strong{display:block}header b{font-size:16px}header strong{font-size:13px;margin:2mm}.identity{display:grid;grid-template-columns:1fr 1fýÈíþv£FÖÓ¶Ö&vã£&ÖÒFÖ×Òæw&G¶F7Æ¦w&C¶w&B×FV×ÆFRÖ6öÇVÖç3§&WVBBÃg"¶v£ãVÖÓ¶ÆvâÖ6öçFVçC§7F'C¶fÆW£Òç¶VvC£rãVÖÓ¶&÷&FW#£6öÆB6¶F7Æ¦fÆW¶ÆvâÖFV×3¦6VçFW#¶§W7FgÖ6öçFVçC§76RÖ&÷VæGÒçüÛX\Ú[\YÚ]]ßKHÜ[ØÜ\\ÛÛYÌLLNØÜ\\Y]\ÎL	NÝÚYK[[NÚZYÚK[[NÙ\Ü^N[[KY^Ø[YÛZ][\ÎÙ[\Ú\ÝYKXÛÛ[Ù[\ÙÛ\Ú^NÜYÛÝ\Ý^X[YÛÙ[\ØÜ\]Ü\ÛÛYØXXNÜY[Ë]Ü[_OÜÝ[OÚXYÙOÜÚY]ßOØÙOÚ[ÂÛÛÝÚ[HÚ[ÝËÜ[Ø[ÈNÂY
]Ú[H]\Ù]\Ü^[Ø[Ü]\ÝÜÙ\[ZÈY[Ù]ZÈËNÂÚ[ØÝ[Y[Ü]J[
NÈÚ[ØÝ[Y[ÛÜÙJ
NÈÚ[ÛØYH

HOÚ[[

NÂÙ]\ÜNÂNÂÛÛÝØØ[H\Þ[È

HOÂY
[YOOHÛÝ[
H]\Ù]\ÜÝ[ÚH]ØX[[[Hÿÿångkap.");
    if (!file) return setError("Pilih PDF hasil scan LJK.");
    setBusy(true); setError(""); setRows([]);
    const done: Row[] = [];
    let pdf: pdfjsLib.PDFDocumentProxy | null = null;
    try {
      pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      if (pdf.numPages < 1 || pdf.numPages > 50) throw new Error("PDF harus berisi 1 sampai 50 halaman.");
      for (let i = 1; i <= pdf.numPages; i++) {
        setMessage(`Memproses halaman ${i} dari ${pdf.numPages}...`);
        const page = await pdf.getPage(i), viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Browser tidak dapat memproses halaman PDF.");
        await page.render({ canvasContext: ctx, viewport }).promise;
        const imageBase64 = canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
        const response = await fetch("/api/grade-answer-sheet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ imageBase64, mimeType: "image/jpeg", questionCount: count, optionKeys: options }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `Gagal membaca halaman ${i}.`);
        const answers = Array.isArray(data.answers) ? data.answers : [];
        done.push({ page: i, name: data.student?.name || "", id: data.student?.studentNumber || "", className: data.student?.className || "",
          answers: Array.from({ length: count }, (_, n) => { const a = answers.find((v: any) => Number(v.number) === n + 1); const value = String(a?.answer || "").toUpperCase(); return { number: n + 1, answer: options.includes(value) ? value : null, note: a?.note || (!value ? "Tidak terbaca" : "") }; }) });
        setRows([...done]); page.cleanup();
      }
      setMessage(`${done.length} halaman selesai dibaca. Periksa hasil sebelum menetapkan nilai.`);
    } catch (e: any) { setError(e.message || "Gagal membaca PDF."); }
    finally { if (pdf) await pdf.destroy(); setBusy(false); }
  };

  const stats = (r: Row) => {
    const correct = r.answers.filter((a, i) => a.answer === keys[i] && !a.note).length;
    const review = r.answers.filter(a => !a.answer || Boolean(a.note)).length;
    return { correct, review, wrong: count - correct - review, score: Math.round(correct / count * 100) };
  };
  const exportExcel = () => {
    const summary = [["Halaman", "Nama", "Nomor Peserta", "Kelas", "Benar", "Salah", "Perlu Dicek", "Nilai"], ...rows.map(r => { const s = stats(r); return [r.page, r.name, r.id, r.className,ÿÿÿ¹½ÉÉÐ°Ì¹ÝÉ½¹°Ì¹ÉÙ¥Ü°Ì¹Í½Étìô¥tì(½¹ÍÐÑ¥°ôml!±µ¸°9µ°9½µ½È°9¼¸M½°°-Õ¹¤°)Ý¸°MÑÑÕÌt°¸¸¹É½ÝÌ¹±Ñ5À¡ÈôøÈ¹¹ÍÝÉÌ¹µÀ ¡°¤¤ôømÈ¹Á°È¹¹µ°È¹¥°¹¹ÕµÈ°­åÍm¥t°¹¹ÍÝÈñð°¹¹ÍÝÈñð¹¹½ÑüAÉ±Ô¥¬è¹¹ÍÝÈôôô­åÍm¥tü	¹ÈèM± t¤¥tì(½¹ÍÐÝôa1M`¹ÕÑ¥±Ì¹½½­}¹Ü ¤ì(a1M`¹ÕÑ¥±Ì¹½½­}ÁÁ¹}Í¡Ð¡Ý°a1M`¹ÕÑ¥±Ì¹½}Ñ½}Í¡Ð¡ÍÕµµÉä¤°I­À9¥±¤¤ì(a1M`¹ÕÑ¥±Ì¹½½­}ÁÁ¹}Í¡Ð¡Ý°a1M`¹ÕÑ¥±Ì¹½}Ñ½}Í¡Ð¡Ñ¥°¤°I¥¹¥¸)Ý¸¤ì(a1M`¹ÝÉ¥Ñ¥±¡Ý°I­Àµ-½É­Í¤µ1),µ=Ñ½µÑ¥Ì¹á±Íà¤ì(ôì((ÉÑÕÉ¸ñµ¥¸±ÍÍ9µôÍÁµä´Ôø(ñÍÑ¥½¸±ÍÍ9µôÉ½Õ¹´Éá°µÉ¥¹ÐµÑ¼µÈÉ½´µµÉ±´äÀÀÑ¼µµÉ±´ÜÀÀÀ´ØÑáÐµÝ¡¥Ñ±àÀ´Ì¥ÑµÌµ¹ÑÈøñ±¥Á½É1¥ÍÐ±ÍÍ9µôÜ´ä ´ä¼øñ¥ØøñÍµ±°ù%QUH59%I$Q9A1=%8ð½Íµ±°øñ Ä±ÍÍ9µôÑáÐ´Éá°½¹Ðµ½±ù-=I-M$1),=Q=5Q%Lð½ ÄøñÀ±ÍÍ9µôÑáÐµÍ´ùÑÕÈÍ½°°¥Í¤­Õ¹¤°Ñ¬1),°Õ¹ A°¸Õ¹Õ á°¸ð½Àøð½¥Øøð½ÍÑ¥½¸ø(ñÍÑ¥½¸±ÍÍ9µôÉ½Õ¹µá°½ÉÈµÝ¡¥ÑÀ´ÔÍÁµä´Ìøñ È±ÍÍ9µô½¹Ðµ½±ÑáÐµ±øÄ¸A¹ÑÕÉ¸1),ð½ Èøñ¥Ø±ÍÍ9µôÉ¥Í´éÉ¥µ½±Ì´È±éÉ¥µ½±Ì´ÐÀ´Ìø(ñ±°ù)Õµ± Í½° ÇLÄÀÀ¤ñ¥¹ÁÕÐÑåÁô¹ÕµÈµ¥¸ôÄµàôÄÀÀÙ±Õõí½Õ¹Ñô½¹¡¹õíôøì½¹ÍÐ¸ô5Ñ ¹µà Ä°5Ñ ¹µ¥¸ ÄÀÀ°9ÕµÈ¡¹ÑÉÐ¹Ù±Õ¤ñðÄ¤¤ìÍÑ½Õ¹Ð¡¸¤ìÍÑ-åÌ¡½±ôøÉÉä¹É½´¡ì±¹Ñ è¸ô°¡|°¤¤ôø½±m¥tñð¤¤ìÍÑI½ÝÌ¡mt¤ìõô±ÍÍ9µôµÐ´ÄÜµÕ±°½ÉÈÉ½Õ¹À´È¼øð½±°ø(ñ±°ùA¥±¥¡¸©Ý¸ñÍ±ÐÙ±Õõí½ÁÑ¥½¹½Õ¹Ñô½¹¡¹õíôøì½¹ÍÐ¸ô9ÕµÈ¡¹ÑÉÐ¹Ù±Õ¤ìÍÑ=ÁÑ¥½¹½Õ¹Ð¡¸¤ìÍÑ-åÌ¡½±ôø½±¹µÀ¡Øôø1QQIL¹Í±¥ À°¸¤¹¥¹±ÕÌ¡Ø¤üØè¤¤ìÍÑI½ÝÌ¡mt¤ìõô±ÍÍ9µôµÐ´ÄÜµÕ±°½ÉÈÉ½Õ¹À´Èøñ½ÁÑ¥½¸Ù±ÕôÐùMð½½ÁÑ¥½¸øñ½ÁÑ¥½¸Ù±ÕôÔùMð½½ÁÑ¥½¸øð½Í±Ðøð½±°ø(ñ±°ù)Õµ± ±µÈÑ¬ñ¥¹ÁÕÐÑåÁô¹ÕµÈµ¥¸ôÄµàôÈÀÀÙ±Õõí½Á¥Íô½¹¡¹õíôøÍÑ½Á¥Ì¡5Ñ ¹µà Ä°5Ñ ¹µ¥¸ ÈÀÀ°9ÕµÈ¡¹ÑÉÐ¹Ù±Õ¤ñðÄ¤¤¥ô±ÍÍ9µôµÐ´ÄÜµÕ±°½ÉÈÉ½Õ¹À´È¼øð½±°ø(ñ±°ù-±Ìñ¥¹ÁÕÐÙ±Õõí±ÍÍ9µô½¹¡¹õíôøÍÑ±ÍÍ9µ¡¹ÑÉÐ¹Ù±Õ¥ô±ÍÍ9µôµÐ´ÄÜµÕ±°½ÉÈÉ½Õ¹À´È¼øð½±°ø(ñ±°ù9µÍ­½± ½µÉÍ ñ¥¹ÁÕÐÙ±ÕõíÍ¡½½±ô½¹¡¹õíôøÍÑM¡½½°¡¹ÑÉÐ¹Ù±Õ¥ô±ÍÍ9µôµÐ´ÄÜµÕ±°½ÉÈÉ½Õ¹À´È¼øð½±°ø(ñ±°ù5ÑÁ±©É¸ñ¥¹ÁÕÐÙ±ÕõíÍÕ©Ñô½¹¡¹õíôøÍÑMÕ©Ð¡¹ÑÉÐ¹Ù±Õ¥ô±ÍÍ9µôµÐ´ÄÜµÕ±°½ÉÈÉ½Õ¹À´È¼øð½±°ø(ñ±°±ÍÍ9µôÍ´é½°µÍÁ¸´Èù9µÕ©¥¸ñ¥¹ÁÕÐÙ±Õõíáµô½¹¡¹õíôøÍÑá´¡¹ÑÉÐ¹Ù±Õ¥ô±ÍÍ9µôµÐ´ÄÜµÕ±°½ÉÈÉ½Õ¹À´È¼øð½±°ø(ð½¥Øøð½ÍÑ¥½¸ø(ñÍÑ¥½¸±ÍÍ9µôÉ½Õ¹µá°½ÉÈµÝ¡¥ÑÀ´ÔÍÁµä´Ìøñ¥Ø±ÍÍ9µô±à©ÕÍÑ¥äµÑÝ¸øñ È±ÍÍ9µô½¹Ðµ½±ÑáÐµ±øÈ¸-Õ¹¤)Ý¸ð½ Èøñ±ÍÍ9µôÑáÐµµÉ±´ÜÀÀùí¥±±ô½í½Õ¹Ñôð½øð½¥Øøñ¥Ø±ÍÍ9µôÉ¥É¥µ½±Ì´ÈÍ´éÉ¥µ½±Ì´ÐµéÉ¥µ½±Ì´Ø±éÉ¥µ½±Ì´àÀ´ÈùíÉÉä¹É½´¡ì±¹Ñ è½Õ¹Ðô°¡|°¤¤ôøñ±°­äõí¥ô±ÍÍ9µô±àÀ´È¥ÑµÌµ¹ÑÈ½ÉÈÉ½Õ¹À´Èùí¤¬ÅôñÍ±ÐÙ±Õõí­åÍm¥tñðô½¹¡¹õíôøÍÑ-åÌ¡½±ôø½±¹µÀ ¡Ø°¸¤ôø¸ôôô¤ü¹ÑÉÐ¹Ù±ÕèØ¤¥ô±ÍÍ9µôµ¥¸µÜ´À±à´Ä½ÉÈÉ½Õ¹À´Äøñ½ÁÑ¥½¸Ù±Õôø´ð½½ÁÑ¥½¸ùí½ÁÑ¥½¹Ì¹µÀ¡¼ôøñ½ÁÑ¥½¸­äõí½ôùí½ôð½½ÁÑ¥½¸ø¥ôð½Í±Ðøð½±°ø¥ôð½¥ØøñÕÑÑ½¸½¹±¥¬õíÁÉ¥¹Ñ1)-ô¥Í±õí¥±±ôô½Õ¹Ñô±ÍÍ9µô¥¹±¥¹µ±àÀ´È¥ÑµÌµ¹ÑÈÉ½Õ¹µµÉ±´ÜÀÀÑáÐµÝ¡¥ÑÁà´ÐÁä´È¥Í±é½Á¥Ñä´ÐÀøñAÉ¥¹ÑÈ¼øÑ¬¼M¥µÁ¸1),Að½ÕÑÑ½¸øð½ÍÑ¥½¸ø(ñÍÑ¥½¸±ÍÍ9µôÉ½Õ¹µá°½ÉÈµÝ¡¥ÑÀ´ÔÍÁµä´Ìøñ È±ÍÍ9µô½¹Ðµ½±ÑáÐµ±øÌ¸U¹ A1),M¥ÍÝð½ ÈøñÀ±ÍÍ9µôÑáÐµÍ´ÑáÐµÍ±Ñ´ØÀÀùMÑÔ¡±µ¸AÕ¹ÑÕ¬ÍÑÔÍ¥ÍÝ¸5­Í¥µ°ÔÀ¡±µ¸¸ð½Àøñ±°±ÍÍ9µô±à±àµ½°¥ÑµÌµ¹ÑÈÀ´È½ÉÈ´È½ÉÈµÍ¡É½Õ¹µá°À´Ôµ±Õ´ÔÀÕÉÍ½ÈµÁ½¥¹ÑÈøñUÁ±½¼øñùí¥±ü¹¹µñðA¥±¥ A¡Í¥°Í¸ôð½øñ¥¹ÁÕÐÑåÁô¥±ÁÐôÁÁ±¥Ñ¥½¸½Á°¹Á±ÍÍ9µô¡¥¸½¹¡¹õíôøìÍÑ¥±¡¹ÑÉÐ¹¥±Ìü¹lÁtñð¹Õ±°¤ìÍÑI½ÝÌ¡mt¤ìÍÑÉÉ½È ¤ìõô¼øð½±°øñÕÑÑ½¸½¹±¥¬õíÍ¹ô¥Í±õì¥±ñðÕÍäñð¥±±ôô½Õ¹Ñô±ÍÍ9µôÉ½Õ¹µ±Õ´ÜÀÀÑáÐµÝ¡¥ÑÁà´ÐÁä´È¥Í±é½Á¥Ñä´ÐÀùíÕÍäüM¹µµÁÉ½ÍÌ¸¸¸è	-½É­Í¤MµÕ1),ôð½ÕÑÑ½¸ùíµÍÍñÀ±ÍÍ9µôÑáÐµÍ´ÑáÐµ±Õ´ÜÀÀùíµÍÍôð½ÀùõíÉÉ½ÈñÀ±ÍÍ9µôÑáÐµÍ´ÑáÐµÉ½Í´ÜÀÀùíÉÉ½Éôð½Àùôð½ÍÑ¥½¸ø(íÉ½ÝÌ¹±¹Ñ øÀñÍÑ¥½¸±ÍÍ9µôÉ½Õ¹µá°½ÉÈµÝ¡¥ÑÀ´ÔÍÁµä´Ìøñ¥Ø±ÍÍ9µô±à©ÕÍÑ¥äµÑÝ¸¥ÑµÌµ¹ÑÈÀ´Èøñ È±ÍÍ9µô½¹Ðµ½±ÑáÐµ±øÐ¸I­À!Í¥°¡íÉ½ÝÌ¹±¹Ñ¡ô¤ð½ ÈøñÕÑÑ½¸½¹±¥¬õíáÁ½ÉÑá±ô±ÍÍ9µô¥¹±¥¹µ±à¥ÑµÌµ¹ÑÈÀ´ÈµµÉ±´ÜÀÀÑáÐµÝ¡¥ÑÉ½Õ¹Áà´ÌÁä´Èøñ¥±MÁÉÍ¡Ð¼øU¹Õ á°ð½ÕÑÑ½¸øð½¥ØøñÀ±ÍÍ9µôÑáÐµÍ´µµÈ´ÔÀÀ´ÌÉ½Õ¹ùAµ¸µµ­¤$Ù¥ÍÕ°¸ÕÉÔÝ©¥µµÉ¥­Í­µ±¤¡Í¥°å¹µÉÕ­¸Í±Õ´µ¹ÑÁ­¸¹¥±¤¸ð½Àøñ¥Ø±ÍÍ9µô½ÙÉ±½ÜµàµÕÑ¼øñÑ±±ÍÍ9µôÜµÕ±°ÑáÐµÍ´½ÉÈµ½±±ÁÍøñÑ¡øñÑÈùíl!°¸°9µ°9¼¸AÍÉÑ°-±Ì°	¹È°M± °¬°9¥±¤t¹µÀ¡àôøñÑ ±ÍÍ9µô½ÉÈÀ´È­äõíáôùíáôð½Ñ ø¥ôð½ÑÈøð½Ñ¡øñÑ½äùíÉ½ÝÌ¹µÀ¡Èôøì½¹ÍÐÌôÍÑÑÌ¡È¤ìÉÑÕÉ¸ñÑÈ­äõíÈ¹ÁôùímÈ¹Á°È¹¹µñðQ¥¬ÑÉ°È¹¥°È¹±ÍÍ9µ°Ì¹½ÉÉÐ°Ì¹ÝÉ½¹°Ì¹ÉÙ¥Ü°Ì¹Í½Ét¹µÀ ¡Ø°¤¤ôøñÑ±ÍÍ9µô½ÉÈÀ´È­äõí¥ôùíÙôð½Ñø¥ôð½ÑÈøìô¥ôð½Ñ½äøð½Ñ±øð½¥Øøð½ÍÑ¥½¸ùô(ñÀ±ÍÍ9µôÑáÐµ¹ÑÈÑáÐµáÌÑáÐµÍ±Ñ´ÔÀÀùQ¥¬µµÉ±Õ­¸±½¥¸¸Ñ¥¬É¹ÑÕ¹Á¹ÉÑ½ÈM½°$¸ð½Àø(ð½µ¥¸øì)ôì(ÿÿÿ