import { useEffect, useRef, type RefObject } from "react";

const DIAGRAM_FILE = "AI Sales Coach Application Diagram.jpeg";
const DIAGRAM_SRC = `/${encodeURI(DIAGRAM_FILE)}`;
const DIAGRAM_ALT =
  "Diagram of how the AI Sales Coach works: the learner is presented with a scenario and selects " +
  "one of three responses. The app server receives the learner's answer and builds an AI prompt, " +
  "which it sends to the Gemini API. Gemini returns coaching feedback to the app server, which " +
  "sends it back for the learner to read.";

/** A phone between two curved arrows (from rotate_phone_2.svg, drawn in Inkscape). Filled with
    currentColor, so it takes the hint text's colour in light and dark mode. */
const ROTATE_ICON_PATH =
  "M 26.903431,4.7255895 V 70.725589 c 0,5.238301 4.2617,9.500001 9.5,9.500001 h 34 c 5.2383,0 9.5,-4.2617 9.5,-9.500001 V 4.7255895 c 0,-5.23829994 -4.2617,-9.5 -9.5,-9.5 h -34 c -5.2383,0 -9.5,4.26170006 -9.5,9.5 z m 43.5,-6.5 c 3.582,0 6.5,2.918 6.5,6.5 V 70.725589 c 0,3.582001 -2.918,6.500001 -6.5,6.500001 h -34 c -3.582,0 -6.5,-2.918 -6.5,-6.500001 V 4.7255895 c 0,-3.582 2.918,-6.5 6.5,-6.5 z m -58.219,63.5619995 -10.9259999,-1.6211 c -0.82030997,-0.12109 -1.37889997,-0.88672 -1.26559997,-1.7031 0.12109,-0.82031 0.88672,-1.3867 1.70309997,-1.2656 l 6.4141,0.95312 c -4.9336,-5.6172 -7.70699997,-12.84 -7.70699997,-20.426 0,-9.1562 4.01949997,-17.797 11.03499987,-23.707 0.63281,-0.53125 1.5781,-0.45312 2.1133,0.17969 0.53516,0.63672 0.45312,1.582 -0.17969,2.1133 -6.3319999,5.3359 -9.9647999,13.141 -9.9647999,21.41 0,7.3359 2.8711,14.297 7.9413999,19.504 l 1.1992,-8.0742 c 0.12109,-0.82031 0.88672,-1.3867 1.7031,-1.2656 0.74609,0.10938 1.2812,0.75 1.2812,1.4805 0,0.07422 -0.0039,0.14844 -0.01563,0.22266 l -1.6211,10.926 c -0.12109,0.82031 -0.88672,1.3867 -1.7031,1.2656 z m 81.544059,-48.496464 11.82294,1.996564 c 0.74609,0.10938 1.2812,0.75 1.2812,1.4805 0,0.07422 -0.004,0.14844 -0.0156,0.22266 -0.12109,0.82031 -0.88672,1.3867 -1.7031,1.2656 l -6.417999,-0.95312 c 4.937499,5.6172 7.710899,12.836 7.710899,20.426 0,9.1562 -4.0195,17.797 -11.030999,23.707 -0.63281,0.53516 -1.5781,0.45312 -2.1133,-0.17969 -0.53516,-0.63672 -0.45312,-1.5781 0.17969,-2.1133 6.332,-5.3398 9.968799,-13.141 9.968799,-21.414 0,-7.3398 -2.8711,-14.301 -7.937499,-19.504 l -1.1992,8.0742 c -0.12109,0.82031 -0.88672,1.3867 -1.7031,1.2656 -0.82031,-0.12109 -1.3789,-0.89453 -1.2656,-1.7031 l 1.120482,-12.198404 c 0.454835,-0.152819 -0.865443,-1.407559 1.953409,-0.201787 z";

function RotateIcon() {
  return (
    <svg viewBox="-5 -10 117.14 95.78" aria-hidden="true" focusable="false">
      <path d={ROTATE_ICON_PATH} fill="currentColor" stroke="currentColor" strokeWidth="2.1" />
    </svg>
  );
}

/** Only shown on phones held upright (by CSS); turning the phone sideways shows the diagram bigger. */
function RotateHint() {
  return (
    <p className="rotate-hint">
      <RotateIcon />
      Rotate your phone to enlarge
    </p>
  );
}

/** Opens or closes a <dialog> as a modal to match `open`. */
function useModal(ref: RefObject<HTMLDialogElement | null>, open: boolean) {
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [ref, open]);
}

/**
 * "How this works": the app diagram, in one dialog that the CSS lays out three ways.
 * - Desktop and tablets: 80% of the window, Close at the top left, the diagram filling the rest.
 * - Phones held upright: a pop-up with a heading, the diagram, a rotate hint and Got it.
 * - Phones turned sideways: like desktop, but full screen.
 */
export function HowItWorks({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  useModal(ref, open);

  return (
    <dialog
      ref={ref}
      className="how"
      onClose={onClose}
      onClick={(e) => {
        // A click on the dimmed app behind closes it; so does one beside the diagram, in the
        // layouts with a Close bar (not the upright-phone pop-up, where that's just padding).
        const target = e.target as Element;
        const besideDiagram = target.classList.contains("how-body") && barRef.current?.offsetParent != null;
        if (target === e.currentTarget || besideDiagram) onClose();
      }}
      aria-labelledby="how-title"
    >
      <div className="how-bar" ref={barRef}>
        <button className="btn btn-primary" onClick={onClose}>
          Close ✕
        </button>
      </div>
      {/* Scrolls inside the rounded box, so a scrollbar never squares off the dialog's corners. */}
      <div className="how-body">
        {/* Hidden except in the upright-phone pop-up, but still names the dialog for screen readers. */}
        <h2 id="how-title">How this works</h2>
        <img className="how-diagram" src={DIAGRAM_SRC} alt={DIAGRAM_ALT} width={2082} height={902} />
        <RotateHint />
        <button className="btn btn-primary how-done" onClick={onClose}>
          Got it
        </button>
      </div>
    </dialog>
  );
}
