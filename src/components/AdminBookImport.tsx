import React, { useState } from 'react';
import { Book } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { formatBookPrice } from '../utils/bookPrice';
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
  BookOpen,
  Star,
} from 'lucide-react';

interface PreviewBook {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  status: string;
  pages: number;
  year: string;
  downloadUrl: string;
  hasPdf: boolean;
  isPaid: boolean;
  price: number | null;
  currency: string;
  featured: boolean;
  collaborative: boolean;
  descriptionLength: number;
  descriptionTooLong: boolean;
  hasError: boolean;
  action: 'create' | 'update' | 'error';
}

interface BookImportIssue {
  bookIndex: number;
  bookId?: string;
  message: string;
}

interface BookImportResult {
  dryRun: boolean;
  totalBooks: number;
  createCount: number;
  updateCount: number;
  errorCount: number;
  errors: BookImportIssue[];
  warnings: BookImportIssue[];
  books: PreviewBook[];
  committed: boolean;
}

interface AdminBookImportProps {
  books: Book[];
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onDataRefresh: () => void;
  showBanner: (type: 'success' | 'error', text: string) => void;
}

export const AdminBookImport: React.FC<AdminBookImportProps> = ({
  books,
  authFetch,
  onDataRefresh,
  showBanner,
}) => {
  const { lang, translateCategory, translateStatus } = useLanguage();
  const [rawJson, setRawJson] = useState('');
  const [fileName, setFileName] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [preview, setPreview] = useState<BookImportResult | null>(null);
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
      const res = await authFetch('/api/book-import/sample');
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        triggerDownload('books-sample.json', json.data);
        showBanner(
          'success',
          lang === 'ar'
            ? 'تم تحميل ملف النموذج books-sample.json'
            : 'Downloaded books-sample.json'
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
      const res = await authFetch('/api/book-import/export');
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        triggerDownload('books-export.json', json.data);
        showBanner(
          'success',
          lang === 'ar'
            ? 'تم تصدير المؤلفات الحالية بصيغة JSON'
            : 'Exported current books to JSON'
        );
      } else {
        showBanner('error', json.message || 'Failed exporting books');
      }
    } catch {
      showBanner(
        'error',
        lang === 'ar' ? 'تعذر تصدير المؤلفات' : 'Network error exporting books'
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
      const res = await authFetch('/api/book-import/books?dryRun=true', {
        method: 'POST',
        body: JSON.stringify({ manifest: parsed }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setPreview(json.data as BookImportResult);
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
      const res = await authFetch('/api/book-import/books?dryRun=false', {
        method: 'POST',
        body: JSON.stringify({ manifest: parsed }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const result = json.data as BookImportResult;
        setPreview(result);
        if (result.committed) {
          onDataRefresh();
          showBanner(
            'success',
            lang === 'ar'
              ? `تم الاستيراد بنجاح: ${result.createCount} جديدة، ${result.updateCount} محدثة`
              : `Import complete: ${result.createCount} created, ${result.updateCount} updated`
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

  const publishedCount = books.filter((b) => b.status === 'مطبوع').length;
  const featuredCount = books.filter((b) => Boolean(b.featured)).length;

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
              {lang === 'ar' ? 'المؤلفات الحالية' : 'Current Books'}
            </div>
            <div className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">
              {books.length}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#EADFCB] p-4 flex items-center gap-3 shadow-xs dark:bg-[#0D211B] dark:border-[#204236]">
          <div className="w-10 h-10 rounded-xl bg-[#F4EFE6] flex items-center justify-center text-[#0F382C] dark:bg-[#122B23] dark:text-[#F3ECE0]">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
              {lang === 'ar' ? 'الكتب المطبوعة' : 'Published Books'}
            </div>
            <div className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">
              {publishedCount}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#EADFCB] p-4 flex items-center gap-3 shadow-xs dark:bg-[#0D211B] dark:border-[#204236]">
          <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 dark:bg-amber-950/45">
            <Star className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
              {lang === 'ar' ? 'المؤلفات المميزة' : 'Featured Books'}
            </div>
            <div className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">
              {featuredCount}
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
                  ? 'استيراد المؤلفات والكتب من ملف JSON'
                  : 'Bulk Import Books (JSON)'}
              </h3>
              <p className="text-xs text-[#8C6D3B] mt-0.5 dark:text-[#DFC7A5]">
                {lang === 'ar'
                  ? 'ارفع ملف JSON لمعاينة الكتب وتحديثها حسب المعرّف (id) دون تكرار.'
                  : 'Upload a JSON file to preview and upsert books strictly by id without duplicates.'}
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
              <span>{lang === 'ar' ? 'تصدير الكتب الحالية' : 'Export Current'}</span>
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
              ? 'اضغط لاختيار ملف JSON (books.json)'
              : 'Click to select a JSON file (books.json)'}
          </div>
          <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
            {lang === 'ar'
              ? 'الحد الأقصى 10 ميجابايت · حتى 500 كتاب في الملف الواحد'
              : 'Max 10 MB · Up to 500 books per file'}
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
            placeholder={`{\n  "books": [\n    {\n      "id": "sharh-nawaqid-al-islam",\n      "title": "...",\n      "status": "مطبوع",\n      "category": "العقيدة والتوحيد",\n      "pages": 148\n    }\n  ]\n}`}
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
                preview.totalBooks === 0 ||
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
              <span
                className={`px-2.5 py-1 rounded-full border font-bold ${
                  preview.errorCount > 0
                    ? 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/55 dark:border-red-700/50 dark:text-red-200'
                    : 'bg-stone-50 text-stone-600 border-stone-200 dark:bg-[#10261F] dark:border-[#264D40] dark:text-[#A4B3AC]'
                }`}
              >
                {lang === 'ar' ? `أخطاء: ${preview.errorCount}` : `Errors: ${preview.errorCount}`}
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
                      {err.bookId ? `[${err.bookId}] ` : ''}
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
                      {w.bookId ? `[${w.bookId}] ` : ''}
                      {w.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.books.length > 0 && (
              <div className="overflow-x-auto rounded-2xl border border-[#EADFCB] dark:border-[#204236]">
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF6EE] text-[#8C6D3B] dark:bg-[#10261F] dark:text-[#DFC7A5]">
                    <tr>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'المعرّف' : 'ID'}</th>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'العنوان' : 'Title'}</th>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'الفن' : 'Category'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'الصفحات' : 'Pages'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'خيارات' : 'Flags'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'الإجراء' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EADFCB] bg-white dark:bg-[#0D211B] dark:divide-[#204236]">
                    {preview.books.map((b, idx) => {
                      const formattedPrice = formatBookPrice(b.price, b.currency);
                      return (
                      <tr
                        key={`${b.id}-${idx}`}
                        className={
                          b.hasError
                            ? 'bg-red-50/40 dark:bg-red-950/20'
                            : 'hover:bg-[#FDFBF7] dark:hover:bg-[#132C24]'
                        }
                      >
                        <td className="p-2.5 font-latin text-[11px] text-[#0F382C] dark:text-[#F3ECE0]" dir="ltr">
                          {b.id}
                        </td>
                        <td className="p-2.5">
                          <div className="font-amiri font-bold text-sm text-[#0F382C] flex items-center gap-1.5 dark:text-[#F3ECE0]">
                            <span>{b.title}</span>
                            {b.featured && (
                              <Star className="w-3 h-3 fill-amber-500 text-amber-600 shrink-0" />
                            )}
                          </div>
                          {b.subtitle && (
                            <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
                              {b.subtitle}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 text-[11px]">{translateCategory(b.category)}</td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              b.status === 'مطبوع'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                                : b.status === 'مخطوط'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/65 dark:text-amber-200'
                                : 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-200'
                            }`}
                          >
                            {b.status === 'مطبوع' || b.status === 'مخطوط'
                              ? translateStatus(b.status)
                              : b.status}
                          </span>
                        </td>
                        <td className="p-2.5 text-center font-latin">{b.pages}</td>
                        <td className="p-2.5 text-center">
                          <div className="flex flex-wrap items-center justify-center gap-1 text-[10px] font-bold">
                            {b.isPaid && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FAF3E3] text-[#8C5B15] border border-[#C5A880] dark:bg-[#1E2A1E] dark:text-[#E8C589]">
                                {formattedPrice || (lang === 'ar' ? 'مدفوع' : 'Paid')}
                              </span>
                            )}
                            {!b.isPaid && b.downloadUrl && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200">
                                {lang === 'ar' ? 'تحميل' : 'Download'}
                              </span>
                            )}
                            {b.collaborative && (
                              <span className="px-1.5 py-0.5 rounded bg-[#F4EFE6] text-[#0F382C] dark:bg-[#122B23] dark:text-[#F3ECE0]">
                                {lang === 'ar' ? 'مشترك' : 'Co-op'}
                              </span>
                            )}
                            {b.descriptionTooLong && (
                              <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-200">
                                {lang === 'ar' ? 'الوصف طويل' : 'Desc > 4k'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              b.hasError
                                ? 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-200'
                                : b.action === 'create'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/65 dark:text-amber-200'
                            }`}
                          >
                            {b.hasError
                              ? lang === 'ar'
                                ? 'خطأ'
                                : 'Error'
                              : b.action === 'create'
                              ? lang === 'ar'
                                ? 'جديد'
                                : 'Create'
                              : lang === 'ar'
                              ? 'تحديث'
                              : 'Update'}
                          </span>
                        </td>
                      </tr>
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
