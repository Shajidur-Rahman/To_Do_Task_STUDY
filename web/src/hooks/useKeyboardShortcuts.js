import { useEffect } from 'react';

export function isTypingInInput(target) {
  if (!target) return false;
  const tag = target.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

/**
 * Global keyboard shortcut hook for Chronos HSC PC Studio.
 * Ignores bare single-key shortcuts while typing in inputs, while always allowing
 * Ctrl/Cmd+K, Escape, and Ctrl/Cmd+Enter.
 */
export function useKeyboardShortcuts(handlers, enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      const typing = isTypingInInput(e.target);

      // Ctrl/Cmd + K -> Command Palette
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handlers.onCommandPalette?.();
        return;
      }

      // Escape -> close modal / blur input / clear search
      if (e.key === 'Escape') {
        if (handlers.hasOpenModal) {
          e.preventDefault();
          handlers.onCloseModal?.();
          return;
        }
        if (typing) {
          e.target.blur();
          handlers.onClearSearchIfEmpty?.();
          return;
        }
        handlers.onEscape?.();
        return;
      }

      // Don't fire global single-key shortcuts if a modal is open or user is typing
      if (handlers.hasOpenModal || typing || mod || e.altKey) return;

      const key = e.key;
      if (key === '?') {
        e.preventDefault();
        handlers.onHelp?.();
      } else if (key === '/') {
        e.preventDefault();
        handlers.onFocusSearch?.();
      } else if (key >= '1' && key <= '5') {
        e.preventDefault();
        handlers.onSelectTab?.(Number(key) - 1);
      } else if (key === 'n' || key === 'N') {
        e.preventDefault();
        handlers.onNewTopic?.();
      } else if (key === 'S' && e.shiftKey) {
        e.preventDefault();
        handlers.onNewCustomSubject?.();
      } else if (key === 'B' && e.shiftKey) {
        e.preventDefault();
        handlers.onNewBatchExam?.();
      } else if (key === 'E' && e.shiftKey) {
        e.preventDefault();
        handlers.onNewCountdown?.();
      } else if (key === 'j' || key === 'ArrowDown') {
        e.preventDefault();
        handlers.onMoveSelection?.(1);
      } else if (key === 'k' || key === 'ArrowUp') {
        e.preventDefault();
        handlers.onMoveSelection?.(-1);
      } else if (key === ' ' || key === 'Enter') {
        if (handlers.onPrimaryAction) {
          e.preventDefault();
          handlers.onPrimaryAction();
        }
      } else if (key === 'e') {
        e.preventDefault();
        handlers.onEditSelected?.();
      } else if (key === '+' || key === '=') {
        e.preventDefault();
        handlers.onIncrementProblem?.();
      } else if (key === '-') {
        e.preventDefault();
        handlers.onDecrementProblem?.();
      } else if (key === 'p') {
        e.preventDefault();
        handlers.onPushPlusOneDay?.();
      } else if (key === 'Delete' || key === 'Backspace') {
        e.preventDefault();
        handlers.onDeleteSelected?.();
      } else if (key === '[') {
        e.preventDefault();
        handlers.onStepDate?.(-1);
      } else if (key === ']') {
        e.preventDefault();
        handlers.onStepDate?.(1);
      } else if (key === 't') {
        e.preventDefault();
        handlers.onJumpToday?.();
      } else if (key === 'd') {
        e.preventDefault();
        handlers.onDominoShift?.();
      } else if (key === 'u') {
        e.preventDefault();
        handlers.onCatchUpAll?.();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlers, enabled]);
}
