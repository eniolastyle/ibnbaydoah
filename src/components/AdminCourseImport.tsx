import React, { useState } from 'react';
import { AudioCourse } from '../types';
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
  Globe,
  ListMusic,
} from 'lucide-react';
import { DEFAULT_AUDIO_BASE_URL, normalizeAudioBaseUrl } from '../utils/audioUrl';

interface PreviewCourse {
  id: string;
  title: string;
  series: string;
  category: string;
  levelId: string;
  status: string;
  trackCount: number;
  hasMatnPdf: boolean;
  action: 'create' | 'update';
  sampleUrl: string;
}

interface ImportIssue {
  courseIndex: number;
  courseId?: string;
  message: string;
}

interface ImportResult {
  dryRun: boolean;
  baseUrl: string;
  totalCourses: number;
  totalTracks: number;
  createCount: number;
  updateCount: number;
  errorCount: number;
  errors: ImportIssue[];
  warnings: ImportIssue[];
  courses: PreviewCourse[];
  committed: boolean;
}

interface AdminCourseImportProps {
  audios: AudioCourse[];
  audioBaseUrl?: string;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onDataRefresh: () => void;
  showBanner: (type: 'success' | 'error', text: string) => void;
}

export const AdminCourseImport: React.FC<AdminCourseImportProps> = ({
  audios,
  audioBaseUrl,
  authFetch,
  onDataRefresh,
  showBanner,
}) => {
  const { lang } = useLanguage();
  const resolvedBaseUrl = normalizeAudioBaseUrl(audioBaseUrl || DEFAULT_AUDIO_BASE_URL);
  const [rawJson, setRawJson] = useState('');
  const [fileName, setFileName] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [preview, setPreview] = useState<ImportResult | null>(null);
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
      const res = await authFetch('/api/audio-import/sample');
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        triggerDownload('courses-sample.json', json.data);
        showBanner(
          'success',
          lang === 'ar' ? 'تم تحميل ملف النموذج courses-sample.json' : 'Downloaded courses-sample.json'
        );
      } else {
        showBanner('error', json.message || 'Failed downloading sample JSON');
      }
    } catch {
      showBanner('error', lang === 'ar' ? 'تعذر تحميل النموذج' : 'Network error downloading sample');
    }
  };

  const handleExportCurrent = async () => {
    try {
      const res = await authFetch('/api/audio-import/export');
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        triggerDownload('courses-export.json', json.data);
        showBanner(
          'success',
          lang === 'ar' ? 'تم تصدير الدورات الحالية بصيغة JSON' : 'Exported current courses to JSON'
        );
      } else {
        showBanner('error', json.message || 'Failed exporting courses');
      }
    } catch {
      showBanner('error', lang === 'ar' ? 'تعذر تصدير الدورات' : 'Network error exporting courses');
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
      const res = await authFetch('/api/audio-import/courses?dryRun=true', {
        method: 'POST',
        body: JSON.stringify({ manifest: parsed }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setPreview(json.data as ImportResult);
      } else {
        setParseError(json.message || 'Validation failed');
      }
    } catch {
      setParseError(
        lang === 'ar' ? 'تعذر الاتصال بالخادم للتحقق من الملف' : 'Network error validating JSON'
      );
    } finally {
      setIsValidating(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setParseError(lang === 'ar' ? 'حجم الملف يتجاوز 5 ميجابايت' : 'File exceeds 5 MB limit');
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
      const res = await authFetch('/api/audio-import/courses?dryRun=false', {
        method: 'POST',
        body: JSON.stringify({ manifest: parsed }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const result = json.data as ImportResult;
        setPreview(result);
        if (result.committed) {
          onDataRefresh();
          showBanner(
            'success',
            lang === 'ar'
              ? `تم الاستيراد بنجاح: ${result.createCount} جديدة، ${result.updateCount} محدثة (${result.totalTracks} درساً)`
              : `Import complete: ${result.createCount} created, ${result.updateCount} updated (${result.totalTracks} tracks)`
          );
        } else {
          showBanner(
            'error',
            lang === 'ar' ? 'يرجى إصلاح الأخطاء الظاهرة قبل الاستيراد' : 'Fix the listed errors before importing'
          );
        }
      } else {
        showBanner('error', json.message || 'Import failed');
      }
    } catch {
      showBanner('error', lang === 'ar' ? 'تعذر تنفيذ الاستيراد' : 'Network error during import');
    } finally {
      setIsImporting(false);
    }
  };

  const totalCurrentLessons = audios.reduce((sum, a) => sum + (a.lessons?.length || 0), 0);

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
              {lang === 'ar' ? 'الدورات الحالية' : 'Current Courses'}
            </div>
            <div className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">{audios.length}</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#EADFCB] p-4 flex items-center gap-3 shadow-xs dark:bg-[#0D211B] dark:border-[#204236]">
          <div className="w-10 h-10 rounded-xl bg-[#F4EFE6] flex items-center justify-center text-[#0F382C] dark:bg-[#122B23] dark:text-[#F3ECE0]">
            <ListMusic className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
              {lang === 'ar' ? 'إجمالي الدروس المسجلة' : 'Total Tracks'}
            </div>
            <div className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">{totalCurrentLessons}</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#EADFCB] p-4 flex items-center gap-3 shadow-xs dark:bg-[#0D211B] dark:border-[#204236]">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-700 dark:bg-emerald-950/55 dark:text-emerald-300">
            <Globe className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
              {lang === 'ar' ? 'استضافة الصوتيات' : 'Audio Hosting'}
            </div>
            <div className="font-latin text-xs font-bold text-[#0F382C] truncate dark:text-[#F3ECE0]" dir="ltr">
              {(preview?.baseUrl || resolvedBaseUrl).replace(/^https?:\/\//i, '')}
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
                {lang === 'ar' ? 'استيراد الدورات الصوتية من ملف JSON' : 'Bulk Import Courses (JSON)'}
              </h3>
              <p className="text-xs text-[#8C6D3B] mt-0.5 dark:text-[#DFC7A5]">
                {lang === 'ar'
                  ? 'ارفع ملف JSON الخاص بك لمراجعة الدورات وتحديثها حسب معرّف الدورة (id) دون تكرار. تُحفظ المدد من الحقل durationSeconds في الملف.'
                  : 'Upload your private JSON file to preview and upsert courses strictly by id without duplicates. Track durations are stored from durationSeconds in the file.'}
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
              <span>{lang === 'ar' ? 'تصدير الدورات الحالية' : 'Export Current'}</span>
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
              ? 'اضغط لاختيار ملف JSON (courses.json)'
              : 'Click to select a JSON file (courses.json)'}
          </div>
          <div className="text-[11px] text-[#8C6D3B] dark:text-[#DFC7A5]">
            {lang === 'ar'
              ? 'الحد الأقصى 5 ميجابايت · حتى 500 دورة'
              : 'Max 5 MB · Up to 500 courses · Relative paths use baseUrl'}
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
            placeholder={`{\n  "baseUrl": "${resolvedBaseUrl}",\n  "courses": [ ... ]\n}`}
            className="w-full p-3.5 rounded-2xl border border-[#E0D4C1] bg-[#FDFBF7] font-mono text-xs text-[#0F382C] focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={!rawJson.trim() || isValidating}
              onClick={() => runValidation(rawJson)}
              className="px-4 py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#EFE7D8] text-[#0F382C] border border-[#E0D4C1] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 dark:bg-[#10261F] dark:hover:bg-[#1A4235] dark:border-[#264D40] dark:text-[#F3ECE0]"
            >
              {isValidating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{lang === 'ar' ? 'معاينة وتحقق' : 'Validate & Preview'}</span>
            </button>
            <button
              type="button"
              disabled={!preview || preview.errorCount > 0 || preview.totalCourses === 0 || isImporting || preview.committed}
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
                {lang === 'ar' ? `الدروس: ${preview.totalTracks}` : `Tracks: ${preview.totalTracks}`}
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
                      {err.courseId ? `[${err.courseId}] ` : ''}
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
                    {lang === 'ar' ? `تنبيهات (${preview.warnings.length})` : `Warnings (${preview.warnings.length})`}
                  </span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                  {preview.warnings.map((w, i) => (
                    <li key={i}>
                      {w.courseId ? `[${w.courseId}] ` : ''}
                      {w.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.courses.length > 0 && (
              <div className="overflow-x-auto rounded-2xl border border-[#EADFCB] dark:border-[#204236]">
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF6EE] text-[#8C6D3B] dark:bg-[#10261F] dark:text-[#DFC7A5]">
                    <tr>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'المعرّف' : 'ID'}</th>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'العنوان' : 'Title'}</th>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'الفن' : 'Category'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'الدروس' : 'Tracks'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'الإجراء' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EADFCB] bg-white dark:bg-[#0D211B] dark:divide-[#204236]">
                    {preview.courses.map((c) => (
                      <tr key={c.id} className="hover:bg-[#FDFBF7] dark:hover:bg-[#132C24]">
                        <td className="p-2.5 font-latin text-[11px] text-[#0F382C] dark:text-[#F3ECE0]" dir="ltr">
                          {c.id}
                        </td>
                        <td className="p-2.5">
                          <div className="font-amiri font-bold text-sm text-[#0F382C] dark:text-[#F3ECE0]">{c.title}</div>
                          {c.sampleUrl && (
                            <div className="font-latin text-[10px] text-[#8C6D3B] truncate max-w-xs dark:text-[#DFC7A5]" dir="ltr">
                              {c.sampleUrl}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 text-[11px]">{c.category}</td>
                        <td className="p-2.5 text-center font-bold text-[#0F382C] dark:text-[#F3ECE0]">{c.trackCount}</td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              c.action === 'create'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/65 dark:text-amber-200'
                            }`}
                          >
                            {c.action === 'create'
                              ? lang === 'ar'
                                ? 'جديد'
                                : 'Create'
                              : lang === 'ar'
                              ? 'تحديث'
                              : 'Update'}
                          </span>
                        </td>
                      </tr>
                    ))}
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
