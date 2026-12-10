'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title?: string;
  itemName: string;
  loading?: boolean;
}

export default function DeleteConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Delete Product',
  itemName,
  loading = false,
}: DeleteConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="delete-modal-overlay">
        {/* Dark High-Contrast Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={loading ? undefined : onClose}
          className="delete-modal-backdrop"
        />

        {/* Solid High-Contrast Modal Box */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 15 }}
          transition={{ type: 'spring', stiffness: 350, damping: 25 }}
          className="delete-modal-card"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="delete-modal-close"
            aria-label="Close"
          >
            <X size={18} />
          </button>

          {/* Warning Icon & Header */}
          <div className="delete-modal-header">
            <div className="delete-modal-icon">
              <AlertTriangle size={26} />
            </div>
            <div>
              <h3 className="delete-modal-title">{title}</h3>
              <p className="delete-modal-warning">
                This action is permanent and cannot be undone.
              </p>
            </div>
          </div>

          {/* Target Item Badge */}
          <div className="delete-modal-item">
            <span className="delete-modal-item-label">Selected Item To Delete</span>
            <span className="delete-modal-item-name">{itemName}</span>
          </div>

          <p className="delete-modal-text">
            Are you sure you want to delete this product? All variants, pricing
            information, and stock details will be removed from your catalog.
          </p>

          {/* Action Buttons */}
          <div className="delete-modal-actions">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="delete-modal-btn delete-modal-btn-cancel"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              className="delete-modal-btn delete-modal-btn-confirm"
            >
              {loading ? (
                <span className="delete-modal-spinner" aria-label="Deleting" />
              ) : (
                <>
                  <Trash2 size={15} /> Delete Product
                </>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
