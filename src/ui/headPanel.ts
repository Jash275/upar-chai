import { HeadCamera, type HeadProblem } from '../input/headCamera';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const HEAD_PROBLEM: Record<HeadProblem, string> = {
  denied: 'Camera ki permission nahi mili. Browser ke setting mein allow karke phir try karo.',
  'no-camera': 'Camera nahi mila.',
  slow: 'Yeh device iske liye dheema hai.',
  broken: 'Head control load nahi hua.',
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
    say('Pehle camera allow karo, phir download hoga.');
    const problem = await camera.start((part) => {
      el<HTMLProgressElement>('head-progress').value = part;
      say(part < 1 ? `Load ho raha hai, ${Math.round(part * 100)}%` : 'Taiyar ho raha hai');
    });
    if (!dialog.open) return camera.stop();
    if (problem) {
      show('ask');
      return say(`${HEAD_PROBLEM[problem]} Tab tak keys ya touch se khelo.`);
    }
    show('try');
    timer = window.setInterval(() => {
      const { steer } = camera;
      if (!camera.running) {
        show('ask');
        clearInterval(timer);
      } else if (steer.lost) say('Chehra nahi dikh raha. Camera ke saamne aao.');
      else if (steer.calibrated < 1) say('Seedha dekho, sar seedha rakho...');
      else if (steer.shoot) say('Bhauhein upar: chai ki boond!');
      else say(steer.move > 0 ? 'Right ja rahe ho' : steer.move < 0 ? 'Left ja rahe ho' : 'Ho gaya. Sar left-right jhukao, bhauhein uthao.');
    }, 120);
  };
  el('head-again').onclick = () => camera.steer.calibrate();

  show('ask');
  say('Sar jhukao toh chai chalegi, bhauhein uthao toh boond niklegi. Pehli baar 8 se 18 MB download hoga.');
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
