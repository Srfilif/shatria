/**
 * FeedbackProvider.jsx — Toasts and modal dialogs over HeroUI.
 *
 * Features use `useFeedback()`:
 *   toast(message, type)            — info | success | warn | error
 *   await confirm({ title, message, confirmLabel, danger })
 *   await prompt({ title, label, value, placeholder, confirmLabel, rows, singleLine })
 *
 * Toasts go through HeroUI's global queue (rendered once by <ToastProvider>
 * in the app shell); dialogs are promise-based AlertDialog/Modal instances.
 */

import { AlertDialog, Description, Input, Label, Modal, TextArea, TextField, toast as heroToast } from '@heroui/react';
import { createContext, useCallback, useContext, useState } from 'react';
import { Btn, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';

const FeedbackContext = createContext(null);

const TOAST_BY_TYPE = {
  info: 'info',
  success: 'success',
  warn: 'warning',
  warning: 'warning',
  error: 'danger',
  danger: 'danger',
};

export function FeedbackProvider({ children }) {
  const [dialog, setDialog] = useState(null);

  const toast = useCallback((message, type = 'info', timeout = 4000) => {
    const method = TOAST_BY_TYPE[type] || 'info';
    heroToast[method](String(message), { timeout });
  }, []);

  const confirm = useCallback(
    options =>
      new Promise(resolve => {
        setDialog({
          kind: 'confirm',
          options: typeof options === 'string' ? { message: options } : options,
          resolve,
        });
      }),
    [],
  );

  const prompt = useCallback(
    options =>
      new Promise(resolve => {
        setDialog({ kind: 'prompt', options, resolve });
      }),
    [],
  );

  const settle = value => {
    dialog?.resolve(value);
    setDialog(null);
  };

  return (
    <FeedbackContext.Provider value={{ toast, confirm, prompt }}>
      {children}
      {dialog?.kind === 'confirm' ? (
        <ConfirmDialog options={dialog.options} onCancel={() => settle(false)} onConfirm={() => settle(true)} />
      ) : null}
      {dialog?.kind === 'prompt' ? (
        <PromptDialog options={dialog.options} onCancel={() => settle(null)} onConfirm={value => settle(value)} />
      ) : null}
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const value = useContext(FeedbackContext);
  if (!value) throw new Error('useFeedback must be used inside <FeedbackProvider>');
  return value;
}

function ConfirmDialog({ options, onCancel, onConfirm }) {
  const { t } = useI18n();
  const { title = t('feedback.confirmTitle'), message = '', confirmLabel = t('feedback.confirmButton'), danger = false } = options;
  return (
    <AlertDialog isOpen onOpenChange={open => (open ? null : onCancel())}>
      <AlertDialog.Backdrop isKeyboardDismissDisabled={false}>
        <AlertDialog.Container size="sm">
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>{title}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>{message ? <p className="text-sm text-muted">{message}</p> : null}</AlertDialog.Body>
            <AlertDialog.Footer>
              <SecondaryButton onClick={onCancel}>{t('common.cancel')}</SecondaryButton>
              {danger ? (
                <Btn variant="danger" onClick={onConfirm}>
                  {confirmLabel}
                </Btn>
              ) : (
                <Btn onClick={onConfirm}>{confirmLabel}</Btn>
              )}
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  );
}

function PromptDialog({ options, onCancel, onConfirm }) {
  const { t } = useI18n();
  const {
    title = t('feedback.promptTitle'),
    label = '',
    value = '',
    placeholder = '',
    confirmLabel = t('feedback.promptConfirm'),
    rows = 10,
    singleLine = false,
  } = options;
  const [text, setText] = useState(value || '');

  return (
    <Modal isOpen onOpenChange={open => (open ? null : onCancel())}>
      <Modal.Backdrop>
        <Modal.Container size={singleLine ? 'sm' : 'lg'}>
          <Modal.Dialog>
            <Modal.Header>
              <Modal.Heading>{title}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <TextField value={text} onChange={setText} aria-label={label || title}>
                {label ? <Label>{label}</Label> : null}
                {singleLine ? (
                  <Input
                    placeholder={placeholder}
                    autoFocus
                    onKeyDown={event => {
                      if (event.key === 'Enter') onConfirm(text);
                    }}
                  />
                ) : (
                  <TextArea
                    rows={rows}
                    placeholder={placeholder}
                    spellCheck="false"
                    autoFocus
                    className="font-mono"
                  />
                )}
                {label ? null : <Description className="sr-only">{title}</Description>}
              </TextField>
            </Modal.Body>
            <Modal.Footer>
              <SecondaryButton onClick={onCancel}>{t('common.cancel')}</SecondaryButton>
              <Btn onClick={() => onConfirm(text)}>{confirmLabel}</Btn>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
