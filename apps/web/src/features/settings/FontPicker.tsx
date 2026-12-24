import { useId, useRef, useState } from 'react';
import { Block } from '../../components/Block';
import { FONTS, chooseFont, readFont, type FontChoice } from './fonts';

export function FontPicker({ onError }: { onError: (message: string) => void }) {
  const name = useId();
  const [font, setFont] = useState(readFont);
  const latest = useRef(font);
  const choose = async (next: FontChoice) => {
    const previous = font;
    latest.current = next;
    setFont(next);
    try {
      await chooseFont(next);
      // A slower earlier download must not win over the last choice.
      if (latest.current !== next) await chooseFont(latest.current);
    } catch {
      if (latest.current !== next) return;
      latest.current = previous;
      setFont(previous);
      onError('字体没有下载成功，请联网后再试。');
    }
  };
  return <Block title="字体" note="马上生效，只影响这台设备。"><div className="card">
    <fieldset className="segments segments--four"><legend className="sr-only">界面字体</legend><div>
      {FONTS.map(([key, label]) => <label key={key} className={font === key ? 'segment segment--on' : 'segment'}>
        <input type="radio" name={name} value={key} checked={font === key} onChange={() => void choose(key)} />{label}
      </label>)}
    </div></fieldset>
    <p className="muted">第一次使用某种字体需要联网下载。</p>
  </div></Block>;
}
