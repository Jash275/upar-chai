import { HeadCamera, type HeadProblem } from '../input/headCamera';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const HEAD_PROBLEM: Record<HeadProblem, string> = {
  denied: 'The camera is not allowed. Allow it in the browser settings, then try again.',
  'no-camera': 'No camera found.',
  slow: 'This device is too slow for it.',
  broken: 'Head control did not load.',
};

/** Size to download, loading, calibration and a chance to try it. Resolves to true once it works. */
export function openHeadPanel(camera: HeadCamera): Promise<boolean> {
  const dialog = el<HTMLDialogElement>('head');
  const say = (words: string) => (el('head-say').textContent = words);
  const show = (step: 'ask' | 'load' | 'try') => {
    el('head-start').hidden = step !== 'ask';
    el('head-progress').hidden = step !== 'load';
    el('head-preview').hidden = step !== 'try';
    el('head-again').hidden = el('head-done').hidden = step !== 'try';
  };
  let timer = 0;

  el('head-start').onclick = async () => {
    show('load');
    say('Allow the camera first. Then the download starts.');
    const problem = await camera.start((part) => {
      el<HTMLProgressElement>('head-progress').value = part;
      say(part < 1 ? `Loading, ${Math.round(part * 100)}%` : 'Getting ready');
    });
    if (!dialog.open) return camera.stop();
    if (problem) {
      show('ask');
      return say(`${HEAD_PROBLEM[problem]} You can play with keys or touch.`);
    }
    show('try');
    timer = window.setInterval(() => {
      const { steer } = camera;
      if (!camera.running) {
        show('ask');
        clearInterval(timer);
      } else if (steer.lost) say('I cannot see your face. Move in front of the camera.');
      else if (steer.calibrated < 1) say('Look straight ahead and hold still...');
      else if (steer.shoot) say('Eyebrows up: spark!');
      else say(steer.move > 0 ? 'Going right' : steer.move < 0 ? 'Going left' : 'Ready. Tilt your head to move, raise your eyebrows to shoot.');
    }, 120);
  };
  el('head-again').onclick = () => camera.steer.calibrate();

  show('ask');
  say('Tilt your head to move, raise your eyebrows to shoot. The first time it downloads 8 to 18 MB.');
  dialog.showModal();
  return new Promise((done) => {
    dialog.addEventListener('close', () => {
      clearInterval(timer);
      const works = camera.running && camera.steer.calibrated === 1;
      if (!works) camera.stop();
      done(works);
    }, { once: true });
  });
}
