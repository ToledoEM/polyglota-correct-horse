import { useEffect, useRef } from 'react'

/** Web demo only: a notice that opens on every page load and from the header. */
export function DemoNotice() {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const open = () => {
    if (!dialog.current?.open) dialog.current?.showModal()
    close.current?.focus()
  }
  useEffect(open, [])

  return (
    <>
      <button type="button" className="chip active demo-button" onClick={open}>
        Demo version
      </button>
      <dialog ref={dialog} className="demo" aria-labelledby="demo-title">
        <h2 id="demo-title">Just a demo</h2>
        <p>
          Try it, but don't use what it makes. For real passphrases,{' '}
          <a
            href="https://toledoem.github.io/polyglota-correct-horse/#run-it"
            target="_blank"
            rel="noopener noreferrer"
          >
            run the app yourself
          </a>
          .
        </p>
        <button type="button" ref={close} className="primary" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </dialog>
    </>
  )
}
