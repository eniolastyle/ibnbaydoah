import React, { useState } from 'react';
import { Article, ArticleLengthType } from '../types';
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
  FileText,
  Sparkles,
} from 'lucide-react';

interface PreviewArticle {
  id: string;
  lengthType: ArticleLengthType;
  title: string;
  type: string;
  category: string;
  date: string;
  tags: string[];
  summary: string;
  contentExcerpt: string;
  contentLength: number;
  contentTooLong: boolean;
  hasError: boolean;
  action: 'create' | 'update' | 'error';
}

interface ArticleImportIssue {
  articleIndex: number;
  articleId?: string;
  message: string;
}

interface ArticleImportResult {
  dryRun: boolean;
  kind: ArticleLengthType;
  totalArticles: number;
  createCount: number;
  updateCount: number;
  errorCount: number;
  errors: ArticleImportIssue[];
  warnings: ArticleImportIssue[];
  articles: PreviewArticle[];
  committed: boolean;
}

interface AdminArticleImportProps {
  articles: Article[];
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onDataRefresh: () => void;
  showBanner: (type: 'success' | 'error', text: string) => void;
}

export const AdminArticleImport: React.FC<AdminArticleImportProps> = ({
  articles,
  authFetch,
  onDataRefresh,
  showBanner,
}) => {
  const { lang, translateCategory, translateArticleType } = useLanguage();
  const [kind, setKind] = useState<ArticleLengthType>('long');
  const [rawJson, setRawJson] = useState('');
  const [fileName, setFileName] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [preview, setPreview] = useState<ArticleImportResult | null>(null);
  const [parseError, setParseError] = useState('');

  const longCount = articles.filter(a => a.lengthType !== 'short').length;
  const shortCount = articles.filter(a => a.lengthType === 'short').length;

  const isShort = kind === 'short';

  const handleSwitchKind = (next: ArticleLengthType) => {
    if (next === kind) return;
    setKind(next);
    setPreview(null);
    setParseError('');
    setRawJson('');
    setFileName('');
  };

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

  const handleDownloadSample = async (targetKind: ArticleLengthType = kind) => {
    try {
      const res = await authFetch(`/api/article-import/sample?kind=${targetKind}`);
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const fname = targetKind === 'short' ? 'reflects-short-sample.json' : 'reflects-long-sample.json';
        triggerDownload(fname, json.data);
        showBanner(
          'success',
          lang === 'ar'
            ? targetKind === 'short'
              ? 'تم تنزيل نموذج JSON للخواطر القصيرة والحكم'
              : 'تم تنزيل نموذج JSON للخواطر المطوّلة'
            : targetKind === 'short'
            ? 'Short reflects sample JSON downloaded'
            : 'Long reflects sample JSON downloaded'
        );
      } else {
        showBanner('error', json?.message || (lang === 'ar' ? 'تعذر تنزيل النموذج' : 'Failed downloading sample'));
      }
    } catch {
      showBanner('error', lang === 'ar' ? 'تعذر الاتصال بالخادم' : 'Network error');
    }
  };

  const handleExportCurrent = async (targetKind: ArticleLengthType = kind) => {
    try {
      const res = await authFetch(`/api/article-import/export?kind=${targetKind}`);
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const fname = targetKind === 'short' ? 'reflects-short-export.json' : 'reflects-long-export.json';
        triggerDownload(fname, json.data);
        showBanner(
          'success',
          lang === 'ar'
            ? targetKind === 'short'
              ? `تم تصدير ${shortCount} خاطرة قصيرة`
              : `تم تصدير ${longCount} خاطرة مطوّلة`
            : targetKind === 'short'
            ? `Exported ${shortCount} short reflects`
            : `Exported ${longCount} long reflects`
        );
      } else {
        showBanner('error', json?.message || (lang === 'ar' ? 'تعذر التصدير' : 'Failed exporting'));
      }
    } catch {
      showBanner('error', lang === 'ar' ? 'تعذر الاتصال بالخادم' : 'Network error');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setParseError('');
    setPreview(null);
    const reader = new FileReader();
    reader.onload = () => {
      setRawJson(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsText(file, 'utf-8');
  };

  const parseJsonInput = (): unknown | null => {
    setParseError('');
    const trimmed = rawJson.trim();
    if (!trimmed) {
      setParseError(
        lang === 'ar' ? 'يرجى رفع ملف JSON أو لصق المحتوى أولاً.' : 'Please upload a JSON file or paste content first.'
      );
      return null;
    }
    try {
      return JSON.parse(trimmed);
    } catch (err) {
      setParseError(
        lang === 'ar'
          ? `صيغة JSON غير صالحة: ${(err as Error).message}`
          : `Invalid JSON syntax: ${(err as Error).message}`
      );
      return null;
    }
  };

  const handleValidate = async () => {
    const parsed = parseJsonInput();
    if (!parsed) return;
    setIsValidating(true);
    setPreview(null);
    try {
      const res = await authFetch(`/api/article-import/articles?kind=${kind}&dryRun=true`, {
        method: 'POST',
        body: JSON.stringify({ manifest: parsed, kind, dryRun: true }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setPreview(json.data as ArticleImportResult);
      } else {
        setParseError(json?.message || (lang === 'ar' ? 'تعذر التحقق من الملف' : 'Validation failed'));
      }
    } catch {
      setParseError(lang === 'ar' ? 'تعذر الاتصال بالخادم' : 'Network error while validating');
    } finally {
      setIsValidating(false);
    }
  };

  const handleCommit = async () => {
    if (!preview || preview.errorCount > 0) return;
    const parsed = parseJsonInput();
    if (!parsed) return;
    setIsImporting(true);
    try {
      const res = await authFetch(`/api/article-import/articles?kind=${kind}&dryRun=false`, {
        method: 'POST',
        body: JSON.stringify({ manifest: parsed, kind, dryRun: false }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data?.committed) {
        const result = json.data as ArticleImportResult;
        setPreview(result);
        onDataRefresh();
        showBanner(
          'success',
          lang === 'ar'
            ? `تم الاستيراد بنجاح: ${result.createCount} إضافة جديدة، ${result.updateCount} تحديث.`
            : `Import complete: ${result.createCount} created, ${result.updateCount} updated.`
        );
      } else {
        setParseError(json?.message || (lang === 'ar' ? 'فشل تنفيذ الاستيراد' : 'Import failed'));
        showBanner('error', json?.message || (lang === 'ar' ? 'فشل تنفيذ الاستيراد' : 'Import failed'));
      }
    } catch {
      showBanner('error', lang === 'ar' ? 'تعذر الاتصال بالخادم أثناء الحفظ' : 'Network error during import');
    } finally {
      setIsImporting(false);
    }
  };

  const maxChars = isShort ? 1500 : 20000;

  return (
    <div className="space-y-5 font-readex">
      {/* Kind Switcher */}
      <div className="bg-white rounded-2xl border border-[#EADFCB] p-4 sm:p-5 shadow-xs space-y-4 dark:bg-[#0D211B] dark:border-[#204236]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F382C]/10 text-[#0F382C] flex items-center justify-center shrink-0 dark:bg-[#195442]/40 dark:text-[#DFC7A5]">
              {isShort ? <Sparkles className="w-5 h-5" /> : <FileJson className="w-5 h-5" />}
            </div>
            <div>
              <h4 className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">
                {lang === 'ar'
                  ? isShort
                    ? 'استيراد الخواطر القصيرة والحِكم (JSON)'
                    : 'استيراد الخواطر المطوّلة والمقالات (JSON)'
                  : isShort
                  ? 'Bulk Import Short Wisdom & Athar (JSON)'
                  : 'Bulk Import Long Reflections & Papers (JSON)'}
              </h4>
              <p className="text-xs text-[#6B5A3E] dark:text-[#C9B697]">
                {lang === 'ar'
                  ? isShort
                    ? `مطابقة بالمعرّف (id) • العنوان اختياري • حد النص ${maxChars.toLocaleString('en-US')} حرف • نص صِرف مع حفظ الأسطر`
                    : `مطابقة بالمعرّف (id) • العنوان مطلوب • حد النص ${maxChars.toLocaleString('en-US')} حرف • نص صِرف مع حفظ الأسطر`
                  : isShort
                  ? `Match by id • title optional • max ${maxChars.toLocaleString('en-US')} chars • plain text with line breaks`
                  : `Match by id • title required • max ${maxChars.toLocaleString('en-US')} chars • plain text with line breaks`}
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-[#F4EFE6] p-1 border border-[#E0D4C1] text-xs dark:bg-[#122B23] dark:border-[#264D40]">
            <button
              type="button"
              onClick={() => handleSwitchKind('long')}
              className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition ${
                !isShort
                  ? 'bg-[#0F382C] text-white shadow-2xs dark:bg-[#195442]'
                  : 'text-[#0F382C] hover:bg-white/60 dark:text-[#F3ECE0] dark:hover:bg-[#173A2F]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? `مطوّلة (${longCount})` : `Long (${longCount})`}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchKind('short')}
              className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition ${
                isShort
                  ? 'bg-[#0F382C] text-white shadow-2xs dark:bg-[#195442]'
                  : 'text-[#0F382C] hover:bg-white/60 dark:text-[#F3ECE0] dark:hover:bg-[#173A2F]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? `قصيرة (${shortCount})` : `Short (${shortCount})`}</span>
            </button>
          </div>
        </div>

        {/* Sample & Export Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#EADFCB]/80 text-xs dark:border-[#204236]/80">
          <button
            type="button"
            onClick={() => handleDownloadSample(kind)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF6EE] border border-[#C5A880]/60 text-[#0F382C] font-bold hover:bg-[#F2E9DA] transition dark:bg-[#122B23] dark:border-[#C5A880]/40 dark:text-[#F3ECE0] dark:hover:bg-[#173A2F]"
          >
            <Download className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
            <span>
              {lang === 'ar'
                ? isShort
                  ? 'تنزيل نموذج القصيرة (JSON)'
                  : 'تنزيل نموذج المطوّلة (JSON)'
                : isShort
                ? 'Short Sample JSON'
                : 'Long Sample JSON'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleExportCurrent(kind)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E0D4C1] text-[#0F382C] font-semibold hover:bg-[#F4EFE6] transition dark:bg-[#081511] dark:border-[#264D40] dark:text-[#F3ECE0] dark:hover:bg-[#173A2F]"
          >
            <Database className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
            <span>
              {lang === 'ar'
                ? isShort
                  ? 'تصدير القصيرة الحالية'
                  : 'تصدير المطوّلة الحالية'
                : isShort
                ? 'Export Current Short'
                : 'Export Current Long'}
            </span>
          </button>
        </div>
      </div>

      {/* Upload & Paste Area */}
      <div className="bg-white rounded-2xl border border-[#EADFCB] p-5 shadow-xs space-y-4 dark:bg-[#0D211B] dark:border-[#204236]">
        <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#C5A880]/60 rounded-2xl p-6 cursor-pointer bg-[#FDFBF7] hover:bg-[#FAF4E8] transition dark:bg-[#081511] dark:border-[#2B5748] dark:hover:bg-[#10261F]">
          <Upload className="w-6 h-6 text-[#A58455] dark:text-[#DFC7A5]" />
          <span className="text-xs font-bold text-[#0F382C] dark:text-[#F3ECE0]">
            {fileName
              ? fileName
              : lang === 'ar'
              ? isShort
                ? 'اختر ملف JSON للخواطر القصيرة'
                : 'اختر ملف JSON للخواطر المطوّلة'
              : isShort
              ? 'Choose short reflects JSON file'
              : 'Choose long reflects JSON file'}
          </span>
          <span className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
            {lang === 'ar' ? 'أو الصق نص JSON مباشرةً أدناه' : 'or paste JSON directly below'}
          </span>
          <input type="file" accept=".json,application/json" onChange={handleFileChange} className="sr-only" />
        </label>

        <textarea
          dir="ltr"
          rows={9}
          value={rawJson}
          onChange={e => {
            setRawJson(e.target.value);
            setPreview(null);
            setParseError('');
          }}
          placeholder={
            isShort
              ? '{\n  "version": 1,\n  "kind": "short",\n  "reflects": [\n    { "id": "wisdom-1", "content": "..." }\n  ]\n}'
              : '{\n  "version": 1,\n  "kind": "long",\n  "reflects": [\n    { "id": "reflection-1", "title": "...", "content": "..." }\n  ]\n}'
          }
          className="w-full p-3.5 rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] font-mono text-xs text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 dark:bg-[#081511] dark:border-[#264D40] dark:text-[#F3ECE0]"
        />

        {parseError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2 dark:bg-red-950/40 dark:border-red-800/60 dark:text-red-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="break-words">{parseError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isValidating || !rawJson.trim()}
            onClick={handleValidate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F382C] text-white text-xs font-bold hover:bg-[#164E3D] disabled:opacity-50 transition dark:bg-[#195442] dark:hover:bg-[#216B54]"
          >
            {isValidating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4 text-[#DFC7A5]" />}
            <span>{lang === 'ar' ? 'فحص ومعاينة قبل الحفظ' : 'Validate & Preview'}</span>
          </button>

          {preview && !preview.committed && preview.errorCount === 0 && (
            <button
              type="button"
              disabled={isImporting}
              onClick={handleCommit}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 transition shadow-sm"
            >
              {isImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>
                {lang === 'ar'
                  ? `تأكيد الاستيراد (${preview.createCount + preview.updateCount})`
                  : `Confirm Import (${preview.createCount + preview.updateCount})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Preview Results */}
      {preview && (
        <div className="bg-white rounded-2xl border border-[#EADFCB] p-5 shadow-xs space-y-4 dark:bg-[#0D211B] dark:border-[#204236]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h5 className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">
              {preview.committed
                ? lang === 'ar'
                  ? 'تم الحفظ في قاعدة البيانات'
                  : 'Committed to Database'
                : lang === 'ar'
                ? 'معاينة الاستيراد'
                : 'Import Preview'}
            </h5>

            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-700/60">
                {lang === 'ar' ? `جديد: ${preview.createCount}` : `Create: ${preview.createCount}`}
              </span>
              <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700/60">
                {lang === 'ar' ? `تحديث: ${preview.updateCount}` : `Update: ${preview.updateCount}`}
              </span>
              <span
                className={`px-3 py-1 rounded-full border ${
                  preview.errorCount > 0
                    ? 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/50 dark:text-red-200 dark:border-red-700/60'
                    : 'bg-gray-50 text-gray-600 border-gray-200 dark:bg-[#122B23] dark:text-[#A4B3AC] dark:border-[#264D40]'
                }`}
              >
                {lang === 'ar' ? `أخطاء: ${preview.errorCount}` : `Errors: ${preview.errorCount}`}
              </span>
            </div>
          </div>

          {preview.errors.length > 0 && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-1.5 text-xs text-red-800 dark:bg-red-950/40 dark:border-red-800/60 dark:text-red-200">
              <div className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                <span>{lang === 'ar' ? 'يجب إصلاح الأخطاء التالية قبل الحفظ:' : 'Fix these errors before importing:'}</span>
              </div>
              <ul className="list-disc ps-5 space-y-1">
                {preview.errors.map((err, idx) => (
                  <li key={idx}>
                    <span className="font-mono font-semibold">
                      #{err.articleIndex + 1}
                      {err.articleId ? ` (${err.articleId})` : ''}:
                    </span>{' '}
                    {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {preview.warnings.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5 text-xs text-amber-900 dark:bg-amber-950/40 dark:border-amber-800/60 dark:text-amber-200">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>{lang === 'ar' ? 'تنبيهات:' : 'Warnings:'}</span>
              </div>
              <ul className="list-disc ps-5 space-y-1">
                {preview.warnings.map((w, idx) => (
                  <li key={idx}>
                    <span className="font-mono font-semibold">
                      #{w.articleIndex + 1}
                      {w.articleId ? ` (${w.articleId})` : ''}:
                    </span>{' '}
                    {w.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-[#EADFCB] dark:border-[#204236]">
            <table className="w-full text-xs">
              <thead className="bg-[#F6F1E7] text-[#0F382C] border-b border-[#EADFCB] dark:bg-[#122B23] dark:text-[#F3ECE0] dark:border-[#204236]">
                <tr>
                  <th className="p-3 text-start">{lang === 'ar' ? 'الإجراء' : 'Action'}</th>
                  <th className="p-3 text-start">{lang === 'ar' ? 'المعرّف' : 'ID'}</th>
                  <th className="p-3 text-start">{lang === 'ar' ? 'العنوان / المقتطف' : 'Title / Excerpt'}</th>
                  <th className="p-3 text-start hidden md:table-cell">{lang === 'ar' ? 'النوع والفن' : 'Type / Category'}</th>
                  <th className="p-3 text-center">{lang === 'ar' ? 'الأحرف' : 'Chars'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EADFCB]/60 dark:divide-[#204236]/60">
                {preview.articles.map((item, idx) => (
                  <tr
                    key={`${item.id}-${idx}`}
                    className={
                      item.hasError
                        ? 'bg-red-50/70 dark:bg-red-950/25'
                        : 'hover:bg-[#FDFBF7] dark:hover:bg-[#132C24]'
                    }
                  >
                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          item.action === 'create'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                            : item.action === 'update'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200'
                            : 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-200'
                        }`}
                      >
                        {item.action === 'create'
                          ? lang === 'ar'
                            ? 'إضافة'
                            : 'Create'
                          : item.action === 'update'
                          ? lang === 'ar'
                            ? 'تحديث'
                            : 'Update'
                          : lang === 'ar'
                          ? 'خطأ'
                          : 'Error'}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-[11px] text-[#0F382C] dark:text-[#DFC7A5]">
                      {item.id}
                    </td>
                    <td className="p-3 max-w-md">
                      {item.title && (
                        <div className="font-amiri font-bold text-base text-[#0F382C] dark:text-[#F3ECE0]">
                          {item.title}
                        </div>
                      )}
                      <div className="font-naskh text-[11px] text-[#4B554E] line-clamp-2 dark:text-[#C9D3CE]">
                        {item.contentExcerpt || '—'}
                      </div>
                    </td>
                    <td className="p-3 hidden md:table-cell text-[11px]">
                      <div className="font-semibold text-[#0F382C] dark:text-[#F3ECE0]">
                        {translateArticleType(item.type)}
                      </div>
                      <div className="text-[#8C6D3B] dark:text-[#DFC7A5]">
                        {item.category ? translateCategory(item.category) : '—'}
                      </div>
                    </td>
                    <td
                      className={`p-3 text-center font-mono tabular-nums ${
                        item.contentTooLong
                          ? 'text-red-700 font-bold dark:text-red-300'
                          : 'text-[#6B5A3E] dark:text-[#C9B697]'
                      }`}
                    >
                      {item.contentLength.toLocaleString('en-US')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
