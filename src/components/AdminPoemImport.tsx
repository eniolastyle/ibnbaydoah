import React, { useState } from 'react';
import { Poem } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  FileJson,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  AlertTriangle,
  Eye,
  Database,
  Feather,
  Star,
} from 'lucide-react';

interface PreviewPoem {
  id: string;
  title: string;
  meter: string;
  category: string;
  year: string;
  intro: string;
  outro: string;
  introLength: number;
  outroLength: number;
  introTooLong: boolean;
  outroTooLong: boolean;
  verseCount: number;
  totalVerses: number;
  featured: boolean;
  action: 'create' | 'update';
  firstVersePreview: string;
}

interface PoemImportIssue {
  poemIndex: number;
  poemId?: string;
  message: string;
}

interface PoemImportResult {
  dryRun: boolean;
  totalPoems: number;
  totalVerses: number;
  createCount: number;
  updateCount: number;
  errorCount: number;
  errors: PoemImportIssue[];
  warnings: PoemImportIssue[];
  poems: PreviewPoem[];
  committed: boolean;
}

interface AdminPoemImportProps {
  poems: Poem[];
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onDataRefresh: () => void;
  showBanner: (type: 'success' | 'error', text: string) => void;
}

export const AdminPoemImport: React.FC<AdminPoemImportProps> = ({
  poems,
  authFetch,
  onDataRefresh,
  showBanner,
}) => {
  const { lang } = useLanguage();
  const [rawJson, setRawJson] = useState('');
  const [fileName, setFileName] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [preview, setPreview] = useState<PoemImportResult | null>(null);
  const [parseError, setParseError] = useState('');

  const triggerDownload = (filename: string, content: object) => {
    const blob = new Blob([JSON.stringify(content, null, 2) + '\n'], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSample = async () => {
    try {
      const res = await authFetch('/api/poetry-import/sample');
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        triggerDownload('poems-sample.json', json.data);
        showBanner(
          'success',
          lang === 'ar'
            ? 'تم تحميل ملف النموذج poems-sample.json'
            : 'Downloaded poems-sample.json'
        );
      } else {
        showBanner('error', json.message || 'Failed downloading sample JSON');
      }
    } catch {
      showBanner(
        'error',
        lang === 'ar' ? 'تعذر تحميل النموذج' : 'Network error downloading sample'
      );
    }
  };

  const handleExportCurrent = async () => {
    try {
      const res = await authFetch('/api/poetry-import/export');
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        triggerDownload('poems-export.json', json.data);
        showBanner(
          'success',
          lang === 'ar'
            ? 'تم تصدير المنظومات الحالية بصيغة JSON'
            : 'Exported current poems to JSON'
        );
      } else {
        showBanner('error', json.message || 'Failed exporting poems');
      }
    } catch {
      showBanner(
        'error',
        lang === 'ar' ? 'تعذر تصدير المنظومات' : 'Network error exporting poems'
      );
    }
  };

  const runValidation = async (jsonText: string) => {
    setParseError('');
    setPreview(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      setParseError(
        lang === 'ar'
          ? `صيغة JSON غير صحيحة: ${(err as Error).message}`
          : `Invalid JSON: ${(err as Error).message}`
      );
      return;
    }

    setIsValidating(true);
    try {
      const res = await authFetch('/api/poetry-import/poems?dryRun=true', {
        method: 'POST',
        body: JSON.stringify({ manifest: parsed }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setPreview(json.data as PoemImportResult);
      } else {
        setParseError(json.message || 'Validation failed');
      }
    } catch {
      setParseError(
        lang === 'ar'
          ? 'تعذر الاتصال بالخادم للتحقق من الملف'
          : 'Network error validating JSON'
      );
    } finally {
      setIsValidating(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setParseError(
        lang === 'ar' ? 'حجم الملف يتجاوز 10 ميجابايت' : 'File exceeds 10 MB limit'
      );
      return;
    }
    const text = await file.text();
    setFileName(file.name);
    setRawJson(text);
    await runValidation(text);
  };

  const handleConfirmImport = async () => {
    if (!rawJson.trim()) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch (err) {
      setParseError((err as Error).message);
      return;
    }

    setIsImporting(true);
    try {
      const res = await authFetch('/api/poetry-import/poems?dryRun=false', {
        method: 'POST',
        body: JSON.stringify({ manifest: parsed }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const result = json.data as PoemImportResult;
        setPreview(result);
        if (result.committed) {
          onDataRefresh();
          showBanner(
            'success',
            lang === 'ar'
              ? `تم الاستيراد بنجاح: ${result.createCount} جديدة، ${result.updateCount} محدثة (${result.totalVerses} بيتاً)`
              : `Import complete: ${result.createCount} created, ${result.updateCount} updated (${result.totalVerses} verses)`
          );
        } else {
          showBanner(
            'error',
            lang === 'ar'
              ? 'يرجى إصلاح الأخطاء الظاهرة قبل الاستيراد'
              : 'Fix the listed errors before importing'
          );
        }
      } else {
        showBanner('error', json.message || 'Import failed');
      }
    } catch {
      showBanner(
        'error',
        lang === 'ar' ? 'تعذر تنفيذ الاستيراد' : 'Network error during import'
      );
    } finally {
      setIsImporting(false);
    }
  };

  const totalCurrentVerses = poems.reduce(
    (sum, p) => sum + (p.totalVerses || p.verses?.length || 0),
    0
  );
  const featuredCount = poems.filter((p) => Boolean(p.featured)).length;

  return (
    <div className="space-y-6 font-readex">
      {/* Top Status Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#EADFCB] p-4 flex items-center gap-3 shadow-xs dark:bg-[#0D211B] dark:border-[#204236]">
          <div className="w-10 h-10 rounded-xl bg-[#F4EFE6] flex items-center justify-center text-[#0F382C] dark:bg-[#122B23] dark:text-[#F3ECE0]">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
              {lang === 'ar' ? 'المنظومات الحالية' : 'Current Poems'}
            </div>
            <div className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">{poems.length}</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#EADFCB] p-4 flex items-center gap-3 shadow-xs dark:bg-[#0D211B] dark:border-[#204236]">
          <div className="w-10 h-10 rounded-xl bg-[#F4EFE6] flex items-center justify-center text-[#0F382C] dark:bg-[#122B23] dark:text-[#F3ECE0]">
            <Feather className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
              {lang === 'ar' ? 'إجمالي الأبيات المسجلة' : 'Total Verses'}
            </div>
            <div className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">{totalCurrentVerses}</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#EADFCB] p-4 flex items-center gap-3 shadow-xs dark:bg-[#0D211B] dark:border-[#204236]">
          <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 dark:bg-amber-950/45">
            <Star className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
              {lang === 'ar' ? 'المميزة في الواجهة' : 'Hero Featured'}
            </div>
            <div className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">
              {Math.min(featuredCount, 3)} / 3
            </div>
          </div>
        </div>
      </div>

      {/* Upload & Actions Card */}
      <div className="bg-white rounded-3xl border border-[#EADFCB] p-6 shadow-xs space-y-5 dark:bg-[#0D211B] dark:border-[#204236]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#0F382C] text-[#DFC7A5] flex items-center justify-center shrink-0 dark:bg-[#195442]">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-amiri font-bold text-2xl text-[#0F382C] dark:text-[#F3ECE0]">
                {lang === 'ar'
                  ? 'استيراد المنظومات والديوان من ملف JSON'
                  : 'Bulk Import Poems (JSON)'}
              </h3>
              <p className="text-xs text-[#8C6D3B] mt-0.5 dark:text-[#DFC7A5]">
                {lang === 'ar'
                  ? 'ارفع ملف JSON لمعاينة المنظومات وتحديثها حسب المعرّف (id) دون تكرار. يدعم الأبيات بصيغة { sadr, ajuz } أو بنص مفصول بـ ۞.'
                  : 'Upload a JSON file to preview and upsert poems strictly by id without duplicates. Supports verses as { sadr, ajuz } objects or "sadr ۞ ajuz" strings.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadSample}
              className="px-3.5 py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#EFE7D8] text-[#0F382C] border border-[#E0D4C1] text-xs font-bold flex items-center gap-1.5 transition dark:bg-[#10261F] dark:hover:bg-[#1A4235] dark:border-[#264D40] dark:text-[#F3ECE0]"
            >
              <Download className="w-3.5 h-3.5 text-[#8C6D3B] dark:text-[#DFC7A5]" />
              <span>{lang === 'ar' ? 'تحميل نموذج JSON' : 'Sample JSON'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCurrent}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#FAF6EE] text-[#0F382C] border border-[#E0D4C1] text-xs font-bold flex items-center gap-1.5 transition dark:bg-[#0D211B] dark:hover:bg-[#16362C] dark:border-[#264D40] dark:text-[#F3ECE0]"
            >
              <Download className="w-3.5 h-3.5 text-[#0F382C] dark:text-[#F3ECE0]" />
              <span>{lang === 'ar' ? 'تصدير المنظومات الحالية' : 'Export Current'}</span>
            </button>
          </div>
        </div>

        {/* File Picker Dropzone */}
        <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-[#C5A880]/60 bg-[#FDFBF7] hover:bg-[#FAF6EE] cursor-pointer transition text-center dark:bg-[#081511] dark:hover:bg-[#16362C]">
          <Upload className="w-7 h-7 text-[#8C6D3B] dark:text-[#DFC7A5]" />
          <div className="text-sm font-bold text-[#0F382C] dark:text-[#F3ECE0]">
            {fileName
              ? fileName
              : lang === 'ar'
              ? 'اضغط لاختيار ملف JSON (poems.json)'
              : 'Click to select a JSON file (poems.json)'}
          </div>
          <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
            {lang === 'ar'
              ? 'الحد الأقصى 10 ميجابايت · حتى 500 منظومة و5000 بيت لكل منظومة'
              : 'Max 10 MB · Up to 500 poems & 5,000 verses per poem'}
          </div>
          <input
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleFileSelected}
          />
        </label>

        {/* Optional Paste Box */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-[#0F382C] dark:text-[#F3ECE0]">
            {lang === 'ar' ? 'أو الصق محتوى JSON مباشرة' : 'Or paste JSON directly'}
          </label>
          <textarea
            dir="ltr"
            rows={7}
            value={rawJson}
            onChange={(e) => {
              setRawJson(e.target.value);
              setPreview(null);
              setParseError('');
            }}
            placeholder={`{\n  "poems": [\n    {\n      "id": "manzumat-adab",\n      "title": "...",\n      "meter": "بحر الرجز",\n      "verses": [{ "number": 1, "sadr": "...", "ajuz": "..." }]\n    }\n  ]\n}`}
            className="w-full p-3.5 rounded-2xl border border-[#E0D4C1] bg-[#FDFBF7] font-mono text-xs text-[#0F382C] focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={!rawJson.trim() || isValidating}
              onClick={() => runValidation(rawJson)}
              className="px-4 py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#EFE7D8] text-[#0F382C] border border-[#E0D4C1] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 dark:bg-[#10261F] dark:hover:bg-[#1A4235] dark:border-[#264D40] dark:text-[#F3ECE0]"
            >
              {isValidating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              <span>{lang === 'ar' ? 'معاينة وتحقق' : 'Validate & Preview'}</span>
            </button>
            <button
              type="button"
              disabled={
                !preview ||
                preview.errorCount > 0 ||
                preview.totalPoems === 0 ||
                isImporting ||
                preview.committed
              }
              onClick={handleConfirmImport}
              className="px-5 py-2 rounded-xl bg-[#0F382C] hover:bg-[#164E3D] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 dark:bg-[#195442] dark:hover:bg-[#216B54]"
            >
              {isImporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#DFC7A5]" />
              )}
              <span>
                {preview?.committed
                  ? lang === 'ar'
                    ? 'تم الاستيراد'
                    : 'Imported'
                  : lang === 'ar'
                  ? 'تأكيد الاستيراد'
                  : 'Confirm Import'}
              </span>
            </button>
          </div>
        </div>

        {/* Parse Error */}
        {parseError && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2 dark:bg-red-950/55 dark:border-red-700/50 dark:text-red-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Preview Summary */}
        {preview && (
          <div className="space-y-4 pt-2 border-t border-[#EADFCB] dark:border-[#204236]">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`px-3 py-1 rounded-full font-bold border ${
                  preview.committed
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200'
                    : 'bg-[#FAF6EE] text-[#0F382C] border-[#E0D4C1] dark:bg-[#10261F] dark:border-[#264D40] dark:text-[#F3ECE0]'
                }`}
              >
                {preview.committed
                  ? lang === 'ar'
                    ? 'تم الحفظ في قاعدة البيانات'
                    : 'Saved to Database'
                  : lang === 'ar'
                  ? 'معاينة فقط — لم يُحفظ بعد'
                  : 'Preview Only — Not Saved Yet'}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200">
                {lang === 'ar' ? `جديد: ${preview.createCount}` : `Create: ${preview.createCount}`}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold dark:bg-amber-950/45 dark:border-amber-700/50 dark:text-amber-200">
                {lang === 'ar' ? `تحديث: ${preview.updateCount}` : `Update: ${preview.updateCount}`}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#F4EFE6] text-[#0F382C] border border-[#E0D4C1] font-bold dark:bg-[#122B23] dark:border-[#264D40] dark:text-[#F3ECE0]">
                {lang === 'ar' ? `الأبيات: ${preview.totalVerses}` : `Verses: ${preview.totalVerses}`}
              </span>
            </div>

            {preview.errors.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs space-y-1 dark:bg-red-950/55 dark:border-red-700/50 dark:text-red-200">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4" />
                  <span>
                    {lang === 'ar'
                      ? `أخطاء (${preview.errors.length}) — يجب إصلاحها قبل الحفظ`
                      : `Errors (${preview.errors.length}) — fix before importing`}
                  </span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                  {preview.errors.map((err, i) => (
                    <li key={i}>
                      {err.poemId ? `[${err.poemId}] ` : ''}
                      {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.warnings.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1 dark:bg-amber-950/45 dark:border-amber-700/50 dark:text-amber-200">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  <span>
                    {lang === 'ar'
                      ? `تنبيهات (${preview.warnings.length})`
                      : `Warnings (${preview.warnings.length})`}
                  </span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                  {preview.warnings.map((w, i) => (
                    <li key={i}>
                      {w.poemId ? `[${w.poemId}] ` : ''}
                      {w.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.poems.length > 0 && (
              <div className="overflow-x-auto rounded-2xl border border-[#EADFCB] dark:border-[#204236]">
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF6EE] text-[#8C6D3B] dark:bg-[#10261F] dark:text-[#DFC7A5]">
                    <tr>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'المعرّف' : 'ID'}</th>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'العنوان' : 'Title'}</th>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'البحر' : 'Meter'}</th>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'التصنيف' : 'Category'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'الأبيات' : 'Verses'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'الإجراء' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EADFCB] bg-white dark:bg-[#0D211B] dark:divide-[#204236]">
                    {preview.poems.map((p) => {
                      const hasNotes = Boolean(p.intro || p.outro || p.introTooLong || p.outroTooLong);
                      return (
                        <React.Fragment key={p.id}>
                          <tr className="hover:bg-[#FDFBF7] dark:hover:bg-[#132C24]">
                            <td className="p-2.5 font-latin text-[11px] text-[#0F382C] dark:text-[#F3ECE0]" dir="ltr">
                              {p.id}
                            </td>
                            <td className="p-2.5">
                              <div className="font-amiri font-bold text-sm text-[#0F382C] flex items-center gap-1.5 dark:text-[#F3ECE0]">
                                <span>{p.title}</span>
                                {p.featured && (
                                  <Star className="w-3 h-3 fill-amber-500 text-amber-600 shrink-0" />
                                )}
                              </div>
                              {p.firstVersePreview && (
                                <div className="font-amiri text-[11px] text-[#8C6D3B] truncate max-w-xs dark:text-[#DFC7A5]">
                                  {p.firstVersePreview}
                                </div>
                              )}
                            </td>
                            <td className="p-2.5 text-[11px]">{p.meter}</td>
                            <td className="p-2.5 text-[11px]">{p.category}</td>
                            <td className="p-2.5 text-center font-bold text-[#0F382C] dark:text-[#F3ECE0]">
                              {p.totalVerses > p.verseCount
                                ? `${p.verseCount} / ${p.totalVerses}`
                                : p.verseCount}
                            </td>
                            <td className="p-2.5 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  p.introTooLong || p.outroTooLong
                                    ? 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-200'
                                    : p.action === 'create'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/65 dark:text-amber-200'
                                }`}
                              >
                                {p.introTooLong || p.outroTooLong
                                  ? lang === 'ar'
                                    ? 'خطأ'
                                    : 'Error'
                                  : p.action === 'create'
                                  ? lang === 'ar'
                                    ? 'جديد'
                                    : 'Create'
                                  : lang === 'ar'
                                  ? 'تحديث'
                                  : 'Update'}
                              </span>
                            </td>
                          </tr>

                          {/* Intro & Outro preview row */}
                          <tr className="bg-[#FAF7F1]/70 dark:bg-[#0B1B16]/70">
                            <td colSpan={6} className="px-3 py-2.5">
                              {hasNotes ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                                  {/* Intro */}
                                  <div
                                    className={`rounded-xl border p-2.5 ${
                                      p.introTooLong
                                        ? 'border-red-300 bg-red-50/70 dark:border-red-700/60 dark:bg-red-950/35'
                                        : 'border-[#E6DAC7] bg-white/80 dark:border-[#22473B] dark:bg-[#0D211B]/80'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <span className="font-bold text-[#8C6D3B] dark:text-[#DFC7A5]">
                                        {lang === 'ar' ? 'المقدمة (intro)' : 'Intro'}
                                      </span>
                                      <span
                                        className={`tabular-nums font-medium ${
                                          p.introTooLong
                                            ? 'text-red-700 dark:text-red-300 font-bold'
                                            : 'text-[#8C6D3B]/80 dark:text-[#B5C4BC]'
                                        }`}
                                      >
                                        {p.introLength.toLocaleString('en-US')} / 3,000
                                        {p.introTooLong
                                          ? lang === 'ar'
                                            ? ' — يتجاوز الحد'
                                            : ' — Too long'
                                          : ''}
                                      </span>
                                    </div>
                                    {p.intro ? (
                                      <p
                                        dir="rtl"
                                        className="font-amiri text-xs leading-relaxed text-[#5C4E38] dark:text-[#C5D1CA] whitespace-pre-line break-words max-h-32 overflow-y-auto"
                                      >
                                        {p.intro}
                                      </p>
                                    ) : (
                                      <span className="text-[#9A8B73] dark:text-[#869B91]">
                                        {lang === 'ar' ? 'فارغة' : 'Empty'}
                                      </span>
                                    )}
                                  </div>

                                  {/* Outro */}
                                  <div
                                    className={`rounded-xl border p-2.5 ${
                                      p.outroTooLong
                                        ? 'border-red-300 bg-red-50/70 dark:border-red-700/60 dark:bg-red-950/35'
                                        : 'border-[#E6DAC7] bg-white/80 dark:border-[#22473B] dark:bg-[#0D211B]/80'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <span className="font-bold text-[#8C6D3B] dark:text-[#DFC7A5]">
                                        {lang === 'ar' ? 'الخاتمة (outro)' : 'Outro'}
                                      </span>
                                      <span
                                        className={`tabular-nums font-medium ${
                                          p.outroTooLong
                                            ? 'text-red-700 dark:text-red-300 font-bold'
                                            : 'text-[#8C6D3B]/80 dark:text-[#B5C4BC]'
                                        }`}
                                      >
                                        {p.outroLength.toLocaleString('en-US')} / 3,000
                                        {p.outroTooLong
                                          ? lang === 'ar'
                                            ? ' — يتجاوز الحد'
                                            : ' — Too long'
                                          : ''}
                                      </span>
                                    </div>
                                    {p.outro ? (
                                      <p
                                        dir="rtl"
                                        className="font-amiri text-xs leading-relaxed text-[#5C4E38] dark:text-[#C5D1CA] whitespace-pre-line break-words max-h-32 overflow-y-auto"
                                      >
                                        {p.outro}
                                      </p>
                                    ) : (
                                      <span className="text-[#9A8B73] dark:text-[#869B91]">
                                        {lang === 'ar' ? 'فارغة' : 'Empty'}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#9A8B73] dark:text-[#869B91]">
                                  <span>{lang === 'ar' ? 'المقدمة: فارغة' : 'Intro: empty'}</span>
                                  <span>{lang === 'ar' ? 'الخاتمة: فارغة' : 'Outro: empty'}</span>
                                </div>
                              )}
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
