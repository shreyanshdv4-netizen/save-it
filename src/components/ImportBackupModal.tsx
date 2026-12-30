import { AlertTriangle, GitMerge, RefreshCw, X } from 'lucide-react';
import React from 'react';
import type { BackupImportMode } from '../types/shared';

interface ImportBackupModalProps {
  isOpen: boolean;
  existingCount: number;
  onClose: () => void;
  onChooseMode: (mode: BackupImportMode) => void;
}

export const ImportBackupModal: React.FC<ImportBackupModalProps> = ({
  isOpen,
  existingCount,
  onClose,
  onChooseMode,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-win-darkPane border border-win-lightBorder dark:border-win-darkBorder shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-win-lightBorder dark:border-win-darkBorder flex items-center justify-between">
          <h2
            id="import-modal-title"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Import Backup (.json)
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Close Import Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Choose how imported items should be applied to your current library ({existingCount}{' '}
            {existingCount === 1 ? 'item' : 'items'}):
          </p>

          <button
            type="button"
            onClick={() => onChooseMode('merge')}
            className="w-full text-left p-3.5 rounded-lg border border-win-lightBorder dark:border-win-darkBorder bg-slate-50/70 dark:bg-win-darkCard hover:border-sky-500 dark:hover:border-sky-400 transition-colors flex items-start gap-3"
          >
            <GitMerge className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Merge with Existing Library (Recommended)
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Keeps all current entries, adds new ones, and updates matching IDs if the backup has
                a newer timestamp.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChooseMode('replace')}
            className="w-full text-left p-3.5 rounded-lg border border-win-lightBorder dark:border-win-darkBorder bg-slate-50/70 dark:bg-win-darkCard hover:border-amber-500 dark:hover:border-amber-400 transition-colors flex items-start gap-3"
          >
            <RefreshCw className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Replace Entire Library
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                Replaces your current {existingCount} entries with the contents of the backup file.
              </p>
            </div>
          </button>
        </div>

        <div className="px-5 py-3 border-t border-win-lightBorder dark:border-win-darkBorder flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
