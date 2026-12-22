import { useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  variant?: 'modal' | 'sheet';
  size?: 'sm' | 'md' | 'lg';
  dismissible?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

const panelWidths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' };
const focusableSelector = 'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable]:not([contenteditable="false"])';
interface DialogEntry {
  panel: HTMLDivElement;
  restoreFocus: HTMLElement | null;
}

const dialogStack: DialogEntry[] = [];
let previousOverflow = '';

function removeDialogEntry(entry: DialogEntry): boolean {
  const wasTop = dialogStack.at(-1) === entry;
  const index = dialogStack.indexOf(entry);
  const childDialog = dialogStack[index + 1];
  if (childDialog && entry.panel.contains(childDialog.restoreFocus)) {
    childDialog.restoreFocus = entry.restoreFocus;
  }
  dialogStack.splice(index, 1);
  return wasTop;
}

function focusableElements(panel: HTMLElement) {
  return Array.from(panel.querySelectorAll<HTMLElement>(focusableSelector))
    .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') &&
      !element.closest('[inert]') && element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility === 'visible')
    .sort((a, b) => (a.tabIndex || Infinity) - (b.tabIndex || Infinity));
}

export function Dialog({
  open, onClose, title, description, variant = 'modal', size = 'md', dismissible = true,
  initialFocusRef, returnFocusRef, footer, children, className = '',
}: DialogProps) {
  const { effectiveMotion } = useApp();
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const options = useRef({ onClose, dismissible, initialFocusRef, returnFocusRef });
  const sheet = variant === 'sheet';
  const reducedMotion = effectiveMotion === 'reduced';
  const hasFooter = footer != null && footer !== false;

  useLayoutEffect(() => {
    options.current = { onClose, dismissible, initialFocusRef, returnFocusRef };
  }, [onClose, dismissible, initialFocusRef, returnFocusRef]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;

    const body = document.body;
    const entry = {
      panel,
      restoreFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    };
    if (dialogStack.length === 0) {
      previousOverflow = body.style.overflow;
      body.style.overflow = 'hidden';
    }
    dialogStack.push(entry);

    const isTop = () => dialogStack.at(-1) === entry;
    const focusFirst = () => (focusableElements(panel)[0] ?? panel).focus();
    const preferred = options.current.initialFocusRef?.current;
    if (preferred && panel.contains(preferred)) preferred.focus();
    if (!panel.contains(document.activeElement)) focusFirst();

    const keepFocus = (event: FocusEvent) => {
      if (isTop() && event.target instanceof Node && !panel.contains(event.target)) focusFirst();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTop() || event.defaultPrevented) return;
      if (event.key === 'Escape' && options.current.dismissible) {
        event.preventDefault();
        options.current.onClose();
      }
      if (event.key !== 'Tab') return;

      const elements = focusableElements(panel);
      const active = document.activeElement;
      if (!elements.length || !elements.some(element => element === active) ||
        active === (event.shiftKey ? elements.at(0) : elements.at(-1))) {
        event.preventDefault();
        (event.shiftKey ? elements.at(-1) ?? panel : elements.at(0) ?? panel).focus();
      }
    };
    document.addEventListener('focusin', keepFocus);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('focusin', keepFocus);
      document.removeEventListener('keydown', onKeyDown);
      const wasTop = removeDialogEntry(entry);
      if (dialogStack.length === 0) body.style.overflow = previousOverflow;
      if (wasTop) {
        const previous = entry.restoreFocus;
        const fallback = options.current.returnFocusRef?.current;
        const target =
          previous && previous.isConnected
            ? previous
            : fallback && fallback.isConnected
              ? fallback
              : null;
        target?.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className={`fixed inset-0 z-40 flex justify-center ${sheet ? 'items-end' : 'items-center p-4'}`}>
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-black/65"
        initial={reducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.16 }}
        onClick={dismissible ? onClose : undefined}
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        initial={reducedMotion ? false : sheet ? { opacity: 0, y: 28 } : { opacity: 0, y: -34, rotate: -1.6, scale: 1.03 }}
        animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        className={`paper sheet relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden text-[var(--facet-text)] focus:outline-none ${panelWidths[size]} ${sheet ? 'rounded-t-2xl rounded-b-none' : ''} ${className}`}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
          <div className="min-w-0 flex-1 self-center border-b-[3px] border-[var(--facet-text)] pb-3">
            <h2 id={titleId} className="text-xl leading-tight font-extrabold tracking-[-0.02em]">{title}</h2>
            {description && <p id={descriptionId} className="mt-1 text-sm text-[var(--facet-text-muted)]">{description}</p>}
          </div>
          {dismissible && (
            <button type="button" className="app-btn-ghost grid size-10 shrink-0 place-items-center" aria-label="Close" onClick={onClose}>
              <X aria-hidden="true" size={18} />
            </button>
          )}
        </header>
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 ${sheet && !hasFooter ? 'safe-pb' : ''}`}>
          {children}
        </div>
        {hasFooter && (
          <footer className={`shrink-0 border-t border-[var(--app-edge)] px-4 py-4 sm:px-6 ${sheet ? 'safe-pb' : ''}`}>
            {footer}
          </footer>
        )}
      </motion.div>
    </div>,
    document.body,
  );
}
