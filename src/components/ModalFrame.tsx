import { useLayoutEffect, useRef, type ReactNode } from 'react';

interface ModalFrameProps {
  label: string;
  onClose: () => void;
  canClose?: boolean;
  className: string;
  children: ReactNode;
}

export function ModalFrame({ label, onClose, canClose = true, className, children }: ModalFrameProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className="m-0 h-dvh max-h-none w-full max-w-none border-0 bg-transparent p-0 text-inherit backdrop:bg-transparent"
      onCancel={event => {
        event.preventDefault();
        if (canClose) onClose();
      }}
    >
      <div className={'dialog-ui ' + className}>{children}</div>
    </dialog>
  );
}
