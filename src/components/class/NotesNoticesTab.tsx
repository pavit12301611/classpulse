import { FileText, Flag, Image as ImageIcon, Plus, Sparkles, Trash2, Upload, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import {
  createNotice,
  createTextNote,
  deleteNoteFile,
  deleteNotice,
  flagContentRpc,
  getSignedNoteUrl,
  uploadNoteBinary,
} from '../../lib/api';
import { sanitizeExternalUrl } from '../../lib/code';
import { compressAndEnhanceImage, formatBytes, validateUploadFile } from '../../lib/compress';
import { useI18n } from '../../lib/i18n';
import type { ClassSnapshot } from '../../types';
import { ModalSheet } from '../Sheets';

const STORAGE_SOFT_LIMIT_BYTES = 50 * 1024 * 1024; // 50 MB visual meter per class

export function NotesNoticesTab({
  snapshot,
  userId,
  canEdit,
  readOnly,
  onRefresh,
  onToast,
  onOfferUndo,
  onOpenAiScan,
}: {
  snapshot: ClassSnapshot;
  userId: string | null;
  canEdit: boolean;
  readOnly: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onOfferUndo?: (label: string, undo: () => Promise<void>) => void;
  onOpenAiScan?: (task: 'parse_syllabus' | 'parse_notices') => void;
}) {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<'notices' | 'notes'>('notices');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [showAddNotice, setShowAddNotice] = useState(false);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteMode, setNoteMode] = useState<'text' | 'file'>('text');

  // Notice form
  const [nTitle, setNTitle] = useState('');
  const [nBody, setNBody] = useState('');
  const [nPinned, setNPinned] = useState(false);
  const [nLink, setNLink] = useState('');

  // Note form
  const [ntTitle, setNtTitle] = useState('');
  const [ntBody, setNtBody] = useState('');
  const [enhance, setEnhance] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const totalUsedBytes = snapshot.notes.reduce((sum, n) => sum + (n.size_bytes || 0), 0);
  const usagePct = Math.min(100, Math.round((totalUsedBytes / STORAGE_SOFT_LIMIT_BYTES) * 100));

  const speak = (id: string, text: string) => {
    if (!('speechSynthesis' in window)) {
      onToast('Read aloud unavailable in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    if (speakingId === id) {
      setSpeakingId(null);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    u.onend = () => setSpeakingId(null);
    u.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(u);
  };

  const handleAddNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !nTitle.trim() || !nBody.trim()) return;
    if (nLink.trim() && !sanitizeExternalUrl(nLink)) {
      onToast('Only http:// or https:// links are allowed.');
      return;
    }
    setBusy(true);
    try {
      await createNotice({
        classId: snapshot.classRecord.id,
        userId,
        title: nTitle,
        body: nBody,
        pinned: canEdit ? nPinned : false,
        linkUrl: nLink,
      });
      setNTitle('');
      setNBody('');
      setNPinned(false);
      setNLink('');
      setShowAddNotice(false);
      await onRefresh();
      onToast('Notice posted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not post notice.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !ntTitle.trim()) return;
    setFileError(null);
    setBusy(true);
    try {
      if (noteMode === 'text') {
        if (!ntBody.trim()) {
          setFileError('Write your note text first.');
          return;
        }
        await createTextNote({ classId: snapshot.classRecord.id, userId, title: ntTitle, bodyText: ntBody });
      } else {
        if (!selectedFile) {
          setFileError('Choose an image, PDF, or text file.');
          return;
        }
        const check = await validateUploadFile(selectedFile);
        if (!check.ok) {
          setFileError(check.error);
          return;
        }
        let uploadBlob: Blob = selectedFile;
        let mime: string = check.mime;
        let ext = check.mime === 'application/pdf' ? 'pdf' : check.mime === 'text/plain' ? 'txt' : 'jpg';
        if (check.mime.startsWith('image/')) {
          uploadBlob = await compressAndEnhanceImage(selectedFile, { enhance });
          mime = 'image/jpeg';
          ext = 'jpg';
        }
        await uploadNoteBinary({
          classId: snapshot.classRecord.id,
          userId,
          title: ntTitle,
          blob: uploadBlob,
          mime,
          ext,
        });
      }
      setNtTitle('');
      setNtBody('');
      setSelectedFile(null);
      setShowAddNote(false);
      await onRefresh();
      onToast('Note saved to class shelf.');
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Could not upload note.');
    } finally {
      setBusy(false);
    }
  };

  const openStoredNote = async (storagePath: string) => {
    const url = await getSignedNoteUrl(storagePath);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
    else onToast('Could not open file link.');
  };

  return (
    <div className="cp-screen-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg p-1" style={{ background: 'var(--cp-surface-alt)' }} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'notices'}
            onClick={() => setSubTab('notices')}
            className="min-h-[38px] rounded-md px-4 text-sm font-semibold"
            style={{
              background: subTab === 'notices' ? 'var(--cp-surface)' : 'transparent',
              color: subTab === 'notices' ? 'var(--cp-ink)' : 'var(--cp-muted)',
            }}
          >
            Notices ({snapshot.notices.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'notes'}
            onClick={() => setSubTab('notes')}
            className="min-h-[38px] rounded-md px-4 text-sm font-semibold"
            style={{
              background: subTab === 'notes' ? 'var(--cp-surface)' : 'transparent',
              color: subTab === 'notes' ? 'var(--cp-ink)' : 'var(--cp-muted)',
            }}
          >
            Notes ({snapshot.notes.length})
          </button>
        </div>

        {!readOnly && userId && (
          <div className="flex flex-wrap gap-2">
            {onOpenAiScan && (
              <button
                type="button"
                onClick={() => onOpenAiScan(subTab === 'notes' ? 'parse_syllabus' : 'parse_notices')}
                className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {subTab === 'notes' ? 'AI Syllabus' : 'AI Scan'}
              </button>
            )}
            <button
              type="button"
              onClick={() => (subTab === 'notices' ? setShowAddNotice(true) : setShowAddNote(true))}
              className="cp-btn cp-btn-primary min-h-[40px] px-3 text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {subTab === 'notices' ? t('addNotice') : t('addNote')}
            </button>
          </div>
        )}
      </div>

      {subTab === 'notices' ? (
        snapshot.notices.length === 0 ? (
          <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>{t('noNotices')}</div>
        ) : (
          <div className="space-y-3">
            {snapshot.notices.map((n) => {
              const safeUrl = sanitizeExternalUrl(n.link_url);
              const canDel = !readOnly && (n.created_by === userId || canEdit);
              return (
                <article key={n.id} className="cp-card p-4">
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <h3 className="font-bold">
                      {n.pinned ? '📌 ' : ''}
                      {n.title}
                      {n.flagged && (
                        <span className="ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }}>
                          Flagged
                        </span>
                      )}
                    </h3>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => speak(n.id, `${n.title}. ${n.body}`)}
                        className="rounded-lg p-2"
                        style={{ color: 'var(--cp-copper-strong)' }}
                        aria-label={speakingId === n.id ? t('stopReading') : t('readAloud')}
                      >
                        {speakingId === n.id ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      </button>
                      {!readOnly && userId && (
                        <button
                          type="button"
                          onClick={async () => {
                            await flagContentRpc('notices', n.id, 'Reported for review');
                            await onRefresh();
                            onToast('Flagged for review.');
                          }}
                          className="rounded-lg p-2"
                          style={{ color: 'var(--cp-muted)' }}
                          aria-label="Flag notice"
                        >
                          <Flag className="h-4 w-4" />
                        </button>
                      )}
                      {canDel && (
                        <button
                          type="button"
                          onClick={async () => {
                            const backup = { ...n };
                            await deleteNotice(n.id);
                            await onRefresh();
                            if (onOfferUndo && userId) {
                              onOfferUndo(`Deleted notice "${backup.title}"`, async () => {
                                await createNotice({
                                  classId: snapshot.classRecord.id,
                                  userId,
                                  title: backup.title,
                                  body: backup.body,
                                  pinned: backup.pinned,
                                  linkUrl: backup.link_url ?? '',
                                });
                                await onRefresh();
                              });
                            } else {
                              onToast('Notice deleted.');
                            }
                          }}
                          className="rounded-lg p-2"
                          style={{ color: 'var(--cp-danger)' }}
                          aria-label="Delete notice"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-sm" style={{ color: 'var(--cp-muted)' }}>{n.body}</p>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-block text-xs font-semibold underline"
                      style={{ color: 'var(--cp-copper-strong)' }}
                    >
                      Open link
                    </a>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-3">
          {/* Storage meter */}
          <div className="cp-card p-3.5">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-semibold">Class Notes Storage</span>
              <span className="tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                {formatBytes(totalUsedBytes)} / 50 MB
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--cp-surface-alt)' }}>
              <div className="h-full rounded-full" style={{ width: `${usagePct}%`, background: 'var(--cp-copper-strong)' }} />
            </div>
          </div>

          {snapshot.notes.length === 0 ? (
            <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>{t('noNotes')}</div>
          ) : (
            snapshot.notes.map((nt) => {
              const canDel = !readOnly && (nt.uploaded_by === userId || canEdit);
              return (
                <article key={nt.id} className="cp-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {nt.kind === 'image' ? (
                        <ImageIcon className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} />
                      ) : (
                        <FileText className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} />
                      )}
                      <div>
                        <h3 className="font-bold">{nt.title}</h3>
                        <p className="text-xs tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                          {nt.kind.toUpperCase()} · {formatBytes(nt.size_bytes)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {!nt.storage_path.startsWith('inline/') && (
                        <button
                          type="button"
                          onClick={() => openStoredNote(nt.storage_path)}
                          className="cp-btn cp-btn-secondary min-h-[36px] px-2.5 text-xs"
                        >
                          Open
                        </button>
                      )}
                      {canDel && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteNoteFile(nt.id, nt.storage_path);
                            await onRefresh();
                            onToast('Note deleted.');
                          }}
                          className="rounded-lg p-2"
                          style={{ color: 'var(--cp-danger)' }}
                          aria-label="Delete note"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  {nt.body_text && (
                    <pre
                      className="mt-3 whitespace-pre-wrap rounded-lg p-3 font-sans text-sm"
                      style={{ background: 'var(--cp-surface-alt)', color: 'var(--cp-ink)' }}
                    >
                      {nt.body_text}
                    </pre>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Add Notice Sheet */}
      <ModalSheet open={showAddNotice} title="Post a notice" onClose={() => setShowAddNotice(false)}>
        <form onSubmit={handleAddNotice} className="space-y-3">
          <input className="cp-input" value={nTitle} onChange={(e) => setNTitle(e.target.value)} placeholder="Notice headline" maxLength={160} required />
          <textarea className="cp-input min-h-[96px]" value={nBody} onChange={(e) => setNBody(e.target.value)} placeholder="Details for the class..." maxLength={4000} required />
          <input className="cp-input" type="url" value={nLink} onChange={(e) => setNLink(e.target.value)} placeholder="https://... (optional link)" />
          {canEdit && (
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={nPinned} onChange={(e) => setNPinned(e.target.checked)} className="h-4 w-4 accent-[var(--cp-copper-strong)]" />
              Pin to top of class home
            </label>
          )}
          <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
            {busy ? 'Posting...' : 'Post notice'}
          </button>
        </form>
      </ModalSheet>

      {/* Add Note Sheet */}
      <ModalSheet open={showAddNote} title="Add note or blackboard photo" onClose={() => setShowAddNote(false)}>
        <div className="mb-3 grid grid-cols-2 gap-2 rounded-lg p-1" style={{ background: 'var(--cp-surface-alt)' }}>
          <button
            type="button"
            onClick={() => setNoteMode('text')}
            className="min-h-[38px] rounded-md text-sm font-semibold"
            style={{ background: noteMode === 'text' ? 'var(--cp-surface)' : 'transparent' }}
          >
            Plain-text note
          </button>
          <button
            type="button"
            onClick={() => setNoteMode('file')}
            className="min-h-[38px] rounded-md text-sm font-semibold"
            style={{ background: noteMode === 'file' ? 'var(--cp-surface)' : 'transparent' }}
          >
            Photo / PDF (≤5 MB)
          </button>
        </div>

        <form onSubmit={handleAddNote} className="space-y-3">
          <input className="cp-input" value={ntTitle} onChange={(e) => setNtTitle(e.target.value)} placeholder="Note title (e.g. Ohm's Law Summary)" maxLength={160} required />

          {noteMode === 'text' ? (
            <textarea
              className="cp-input min-h-[120px]"
              value={ntBody}
              onChange={(e) => setNtBody(e.target.value)}
              placeholder="Write formulas, key points, or summary..."
              maxLength={20000}
              required
            />
          ) : (
            <div className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-5 text-center text-sm" style={{ borderColor: 'var(--cp-border)' }}>
                <Upload className="mb-2 h-5 w-5" style={{ color: 'var(--cp-copper-strong)' }} />
                <span>{selectedFile ? selectedFile.name : 'Choose JPG, PNG, WebP, PDF, or TXT (no SVG)'}</span>
                <input
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,image/webp,application/pdf,text/plain"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input type="checkbox" checked={enhance} onChange={(e) => setEnhance(e.target.checked)} className="h-4 w-4 accent-[var(--cp-copper-strong)]" />
                <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--cp-gold)' }} />
                <span>One-tap Enhance blackboard photo (high-contrast grayscale + compress ≤300 KB)</span>
              </label>
            </div>
          )}

          {fileError && (
            <p className="rounded-lg p-2.5 text-xs" style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }} role="alert">
              {fileError}
            </p>
          )}

          <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
            {busy ? 'Saving...' : 'Save note'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}
